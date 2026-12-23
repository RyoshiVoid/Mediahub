package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Progress is what the web server reads (<job>.progress.json) to show "Converting 37%".
type Progress struct {
	State   string  `json:"state"` // starting | running | done | error | cancelled
	Pct     float64 `json:"pct"`
	Fps     float64 `json:"fps,omitempty"`
	Speed   string  `json:"speed,omitempty"`
	ETA     int     `json:"eta,omitempty"` // seconds left (a guess)
	Message string  `json:"message,omitempty"`
	Kind    string  `json:"kind,omitempty"`
	Out     string  `json:"out,omitempty"`
	Bytes   int64   `json:"bytes,omitempty"`
	Updated int64   `json:"updated"`
}

type progWriter struct {
	mu   sync.Mutex
	path string
	last time.Time
	p    Progress
}

func (w *progWriter) write(force bool) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if !force && time.Since(w.last) < 500*time.Millisecond {
		return
	}
	w.last = time.Now()
	w.p.Updated = time.Now().Unix()
	b, _ := json.Marshal(w.p)
	tmp := w.path + ".tmp"
	if os.WriteFile(tmp, b, 0o644) == nil {
		if os.Rename(tmp, w.path) != nil {
			_ = os.WriteFile(w.path, b, 0o644)
			_ = os.Remove(tmp)
		}
	}
}

func (w *progWriter) set(f func(p *Progress), force bool) {
	w.mu.Lock()
	f(&w.p)
	w.mu.Unlock()
	w.write(force)
}

func loadJob(path string) (*Job, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var j Job
	if err := json.Unmarshal(b, &j); err != nil {
		return nil, fmt.Errorf("bad job file: %w", err)
	}
	if j.Ffmpeg == "" {
		j.Ffmpeg = "ffmpeg"
	}
	if j.Ffprobe == "" {
		j.Ffprobe = "ffprobe"
	}
	if j.Progress == "" {
		j.Progress = strings.TrimSuffix(path, ".json") + ".progress.json"
	}
	return &j, nil
}

func cancelPathFor(jobPath string) string { return strings.TrimSuffix(jobPath, ".json") + ".cancel" }

// RunJob does one job. Exit code: 0 done, 1 error, 3 cancelled.
func RunJob(jobPath string) int {
	j, err := loadJob(jobPath)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	pw := &progWriter{path: j.Progress}
	pw.p = Progress{State: "starting", Kind: j.Kind}
	pw.write(true)
	return execute(j, pw, cancelPathFor(jobPath))
}

func fail(j *Job, pw *progWriter, msg string) int {
	if j.Registry != "" {
		_ = os.Remove(j.Registry)
	}
	pw.set(func(p *Progress) { p.State, p.Message = "error", msg }, true)
	fmt.Fprintln(os.Stderr, msg)
	return 1
}

func execute(j *Job, pw *progWriter, cancelPath string) int {
	switch j.Kind {
	case "convert", "resize", "enhance":
	default:
		return fail(j, pw, "unknown job kind: "+j.Kind)
	}
	if j.Src == "" || j.Out == "" {
		return fail(j, pw, "the job needs a source and an output")
	}
	if _, err := os.Stat(j.Src); err != nil {
		return fail(j, pw, "the original file is not there: "+j.Src)
	}
	in, err := Probe(j.Ffprobe, j.Src)
	if err != nil {
		return fail(j, pw, err.Error())
	}
	if st, err := os.Stat(j.Out); err == nil && st.Size() > 0 { // already made: nothing to do
		pw.set(func(p *Progress) { p.State, p.Pct, p.Out, p.Bytes = "done", 1, j.Out, st.Size() }, true)
		return 0
	}
	part := j.Out + ".part"
	if err := os.MkdirAll(filepath.Dir(j.Out), 0o755); err != nil {
		return fail(j, pw, "cannot create the folder: "+err.Error())
	}
	hw := resolveHW(j)
	if hw == "" && j.HW != "" && j.HW != "off" {
		why := "no graphics-card encoder works here, using the CPU"
		if vaapiWhy != "" {
			why += " (" + vaapiWhy + ")"
		}
		pw.set(func(p *Progress) { p.Message = why }, true)
	}
	for attempt := 0; ; attempt++ {
		j.hwUse = hw
		rc, retry := attemptJob(j, in, pw, cancelPath, part)
		if !retry || hw == "" || attempt > 0 {
			return rc
		}
		hw = "" // the graphics card could not do it: do it on the CPU instead
		why := "graphics-card encoder failed, using the CPU"
		if j.hwErr != "" {
			why += " (" + j.hwErr + ")"
		}
		pw.set(func(p *Progress) { p.Pct, p.Message = 0, why }, true)
	}
}

// attemptJob runs ffmpeg once. retry=true means "it failed in a way that the CPU might manage".
func attemptJob(j *Job, in *Info, pw *progWriter, cancelPath, part string) (int, bool) {
	_ = os.Remove(part)
	args, err := BuildArgs(j, in, part)
	if err != nil {
		return fail(j, pw, err.Error()), false
	}
	low := j.LowPriority == nil || *j.LowPriority
	cmd := exec.Command(j.Ffmpeg, args...)
	prep(cmd, low)
	stdout, _ := cmd.StdoutPipe()
	var errb tail
	cmd.Stderr = &errb
	if err := cmd.Start(); err != nil {
		return fail(j, pw, "could not start ffmpeg ("+j.Ffmpeg+"): "+err.Error()), false
	}
	afterStart(cmd, low)
	pw.set(func(p *Progress) { p.State = "running" }, true)

	cancelled := make(chan struct{})
	stop := make(chan struct{})
	go func() { // the web page asks to stop by creating <job>.cancel
		t := time.NewTicker(400 * time.Millisecond)
		defer t.Stop()
		for {
			select {
			case <-stop:
				return
			case <-t.C:
				if _, err := os.Stat(cancelPath); err == nil {
					close(cancelled)
					killTree(cmd)
					return
				}
			}
		}
	}()

	started := time.Now()
	sc := bufio.NewScanner(stdout)
	for sc.Scan() {
		k, v, ok := strings.Cut(sc.Text(), "=")
		if !ok {
			continue
		}
		switch k {
		case "out_time_us", "out_time_ms": // (ffmpeg's out_time_ms is microseconds as well)
			us, _ := strconv.ParseFloat(v, 64)
			if in.Duration > 0 {
				pct := us / 1e6 / in.Duration
				if pct > 0.995 {
					pct = 0.995
				}
				if pct < 0 {
					pct = 0
				}
				pw.set(func(p *Progress) {
					p.Pct = pct
					if pct > 0.02 {
						p.ETA = int(time.Since(started).Seconds() / pct * (1 - pct))
					}
				}, false)
			}
		case "fps":
			f, _ := strconv.ParseFloat(v, 64)
			pw.set(func(p *Progress) { p.Fps = f }, false)
		case "speed":
			pw.set(func(p *Progress) { p.Speed = strings.TrimSpace(v) }, false)
		}
	}
	werr := cmd.Wait()
	close(stop)
	select {
	case <-cancelled:
		_ = os.Remove(part)
		_ = os.Remove(cancelPath)
		if j.Registry != "" {
			_ = os.Remove(j.Registry)
		}
		pw.set(func(p *Progress) { p.State, p.Message = "cancelled", "stopped" }, true)
		return 3, false
	default:
	}
	if werr != nil {
		_ = os.Remove(part)
		msg := strings.TrimSpace(errb.String())
		if msg == "" {
			msg = werr.Error()
		}
		if j.hwUse != "" { // maybe only the graphics card is the problem
			j.hwErr = shortLine(msg)
			return 1, true
		}
		return fail(j, pw, "ffmpeg could not make it: "+msg), false
	}
	st, err := os.Stat(part)
	if err != nil || st.Size() == 0 {
		_ = os.Remove(part)
		return fail(j, pw, "ffmpeg finished but wrote nothing"), false
	}
	_ = os.Remove(j.Out)
	if err := os.Rename(part, j.Out); err != nil {
		return fail(j, pw, "could not put the finished file in place: "+err.Error()), false
	}
	pw.set(func(p *Progress) {
		p.State, p.Pct, p.ETA, p.Out, p.Bytes, p.Message = "done", 1, 0, j.Out, st.Size(), ""
	}, true)
	return 0, false
}

// tail keeps the last few KB of ffmpeg's error output.
type tail struct{ b bytes.Buffer }

func (t *tail) Write(p []byte) (int, error) {
	t.b.Write(p)
	if t.b.Len() > 8192 {
		s := t.b.Bytes()
		t.b = *bytes.NewBuffer(append([]byte(nil), s[len(s)-4096:]...))
	}
	return len(p), nil
}
func (t *tail) String() string { return t.b.String() }

// resolveHW turns "auto" into the first graphics-card encoder that really works on this computer ("" = none).
func resolveHW(j *Job) string {
	switch j.HW {
	case "nvenc", "amf", "qsv":
		return j.HW
	case "vaapi":
		if j.vaDev = pickVaapi(j.Ffmpeg); j.vaDev != "" {
			return "vaapi"
		}
	case "auto":
		hw := DetectHW(j.Ffmpeg)
		if hw == "vaapi" {
			j.vaDev = pickVaapi(j.Ffmpeg)
		}
		return hw
	}
	return ""
}

// DetectHW tries to encode one tiny frame with each card encoder. Order: NVIDIA, then VAAPI (AMD / Intel on Linux), then Intel QSV, then AMF
// (AMF only exists with AMD's own driver on Linux and on Windows, so it comes last).
func DetectHW(ffmpeg string) string {
	for _, c := range [][2]string{{"nvenc", "h264_nvenc"}, {"vaapi", ""}, {"qsv", "h264_qsv"}, {"amf", "h264_amf"}} {
		if c[0] == "vaapi" {
			if pickVaapi(ffmpeg) != "" {
				return "vaapi"
			}
			continue
		}
		cmd := exec.Command(ffmpeg, "-v", "error", "-f", "lavfi", "-i", "color=c=black:s=256x256:d=0.2", "-frames:v", "2", "-c:v", c[1], "-f", "null", "-")
		done := make(chan error, 1)
		if cmd.Start() != nil {
			continue
		}
		go func() { done <- cmd.Wait() }()
		select {
		case err := <-done:
			if err == nil {
				return c[0]
			}
		case <-time.After(6 * time.Second):
			_ = cmd.Process.Kill()
		}
	}
	return ""
}
