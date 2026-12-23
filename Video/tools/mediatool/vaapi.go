package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// VAAPI is how ffmpeg uses an AMD (or Intel) graphics card on Linux. An RX 580 has no NVENC (NVIDIA) and its "AMF" encoder only exists in AMD's
// proprietary driver, so on Linux with the normal open drivers (Mesa) VAAPI is the one that works.
// It talks to a "render node" (/dev/dri/renderD128, renderD129 ...). The user that runs ffmpeg (the web server's user!) must be allowed to open it:
// on Arch / CachyOS that means being in the group "render" (and "video").

// vaapiCandidates lists the render nodes worth trying: MEDIATOOL_VAAPI_DEVICE first if it is set, then AMD cards, then everything else
// (a computer with an Intel processor graphics AND a Radeon has two nodes and the order of their numbers is not fixed).
func vaapiCandidates() []string {
	if d := strings.TrimSpace(os.Getenv("MEDIATOOL_VAAPI_DEVICE")); d != "" {
		return []string{d}
	}
	nodes, _ := filepath.Glob("/dev/dri/renderD*")
	sort.Strings(nodes)
	var amd, rest []string
	for _, n := range nodes {
		v, _ := os.ReadFile("/sys/class/drm/" + filepath.Base(n) + "/device/vendor")
		if strings.TrimSpace(string(v)) == "0x1002" { // AMD / ATI
			amd = append(amd, n)
		} else {
			rest = append(rest, n)
		}
	}
	return append(amd, rest...)
}

// vaapiWhy keeps the reason the last test failed, so the page can say more than "not available".
var vaapiWhy string

func shortLine(s string) string {
	s = strings.TrimSpace(s)
	if i := strings.IndexAny(s, "\r\n"); i >= 0 {
		s = s[:i]
	}
	if len(s) > 200 {
		s = s[:200]
	}
	return s
}

// pickVaapi returns the first render node that really encodes one tiny frame with h264_vaapi ("" = none does).
func pickVaapi(ffmpeg string) string {
	cands := vaapiCandidates()
	if len(cands) == 0 {
		vaapiWhy = "no /dev/dri/renderD* device (graphics driver not loaded?)"
		return ""
	}
	for _, dev := range cands {
		if _, err := os.Stat(dev); err != nil {
			vaapiWhy = dev + " does not exist"
			continue
		}
		f, err := os.OpenFile(dev, os.O_RDWR, 0)
		if err != nil {
			vaapiWhy = "no permission to open " + dev + " - add the user that runs the web server to the group \"render\" (" + shortLine(err.Error()) + ")"
			continue
		}
		f.Close()
		cmd := exec.Command(ffmpeg, "-v", "error", "-vaapi_device", dev, "-f", "lavfi", "-i", "color=c=black:s=256x256:d=0.2",
			"-vf", "format=nv12,hwupload", "-frames:v", "2", "-c:v", "h264_vaapi", "-f", "null", "-")
		var eb tail
		cmd.Stderr = &eb
		if cmd.Start() != nil {
			vaapiWhy = "could not start ffmpeg"
			return ""
		}
		done := make(chan error, 1)
		go func() { done <- cmd.Wait() }()
		select {
		case err := <-done:
			if err == nil {
				return dev
			}
			vaapiWhy = dev + ": " + shortLine(eb.String())
		case <-time.After(8 * time.Second):
			_ = cmd.Process.Kill()
			vaapiWhy = dev + ": timed out"
		}
	}
	return ""
}
