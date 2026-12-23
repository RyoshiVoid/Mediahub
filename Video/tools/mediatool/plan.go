package main

import (
	"fmt"
	"math"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

// Job is the contract with the web server: PHP writes this as JSON, mediatool does the work and keeps <job>.progress.json up to date.
type Job struct {
	ID          string `json:"id"`
	Kind        string `json:"kind"`               // convert | resize | enhance
	Src         string `json:"src"`                // the original file
	Out         string `json:"out"`                // where the result goes (a "<out>.part" file is used until it is complete)
	Height      int    `json:"height,omitempty"`   // resize: target height (2160 4K, 1440 2K, 1080, 720, 480)
	Level       string `json:"level,omitempty"`    // balanced | high | max: how much time/space to spend on quality
	Strength    string `json:"strength,omitempty"` // light | medium | strong: how much cleaning (denoise / deblock / sharpen)
	Ffmpeg      string `json:"ffmpeg,omitempty"`
	Ffprobe     string `json:"ffprobe,omitempty"`
	Threads     int    `json:"threads,omitempty"`
	LowPriority *bool  `json:"lowpriority,omitempty"`
	Progress    string `json:"progress,omitempty"`
	Registry    string `json:"registry,omitempty"` // a marker file that is deleted again if the job fails or is cancelled
	HW          string `json:"hw,omitempty"`       // "" = the CPU (best quality) | auto | vaapi | nvenc | amf | qsv: the graphics card encodes (much faster, a bit bigger). Falls back to the CPU by itself.

	hwUse string // what is really used on this attempt
	vaDev string // the render node used when hwUse is "vaapi"
	hwErr string // why the last card attempt failed (shown when the CPU takes over)
}

var Heights = []int{2160, 1440, 1080, 720, 480}

func normLevel(s string) string {
	switch s {
	case "high", "max":
		return s
	}
	return "balanced"
}
func normStrength(s string) string {
	switch s {
	case "light", "strong":
		return s
	}
	return "medium"
}

// ResLabel is the short name of a resolution: 4K, 2K, 1080p, 720p, 480p.
func ResLabel(h int) string {
	switch {
	case h >= 2160:
		return "4K"
	case h >= 1440:
		return "2K"
	}
	return strconv.Itoa(h) + "p"
}

var resTok = regexp.MustCompile(`(?i)(^|[^A-Za-z0-9])(2160p|1440p|1080p|1080i|720p|576p|540p|480p|360p|4k|2k|uhd)([^A-Za-z0-9]|$)`)

// VariantName names a resized copy after what it became: "Show 1080p x265" -> "Show 720p x265", "Movie" -> "Movie [720p]".
func VariantName(base string, h int) string {
	label := ResLabel(h)
	if resTok.MatchString(base) {
		done := false
		return resTok.ReplaceAllStringFunc(base, func(m string) string {
			if done {
				return m
			}
			done = true
			g := resTok.FindStringSubmatch(m)
			return g[1] + label + g[3]
		})
	}
	return base + " [" + label + "]"
}

// WebRel is the real-name path of a converted copy inside storage/web: the same folders and name as the original, as .mp4.
func WebRel(rel, suffix string) string {
	rel = filepath.ToSlash(rel)
	ext := filepath.Ext(rel)
	return strings.TrimSuffix(rel, ext) + suffix + ".mp4"
}

type strengthSet struct {
	hq, deblock string
	cas, deband float64
}

func strengthFor(s string) strengthSet {
	switch normStrength(s) {
	case "light":
		return strengthSet{"hqdn3d=0.8:0.8:2.5:2.5", "", 0.20, 0.02}
	case "strong":
		return strengthSet{"hqdn3d=2.4:2:7:6", "deblock=filter=strong:block=8", 0.45, 0.045}
	}
	return strengthSet{"hqdn3d=1.4:1.2:4:3.5", "deblock=filter=weak:block=8", 0.30, 0.03}
}

const tonemap = "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p"

func even(n int) int { return n &^ 1 }

// snapAspect: 854x480 is really 16:9. Without this an upscale to 2160 would come out 3842 pixels wide instead of 3840.
func snapAspect(a float64) float64 {
	for _, s := range []float64{4.0 / 3, 1.5, 1.6, 16.0 / 9, 1.85, 2.0, 2.2, 21.0 / 9, 2.35, 2.39, 2.4} {
		if math.Abs(a-s)/s < 0.008 {
			return s
		}
	}
	return a
}

// OutSize is the size the result will have (width follows the aspect ratio, always even).
func OutSize(j *Job, in *Info) (w, h int) {
	if j.Kind != "resize" || j.Height <= 0 {
		return even(in.W), even(in.H)
	}
	h = even(j.Height)
	w = even(int(math.Round(snapAspect(float64(in.W)/float64(in.H)) * float64(h))))
	return
}

func isUp(j *Job, in *Info) bool { return j.Kind == "resize" && j.Height > in.H+8 }

// Plan returns the video filter chain (empty = none) and whether the video can simply be copied.
func Plan(j *Job, in *Info) (vf []string, copyVideo bool) {
	st := strengthFor(j.Strength)
	lowBits := in.NBPP > 0 && in.NBPP < 0.09 // a starved source: cleaning pays off
	veryLow := in.NBPP > 0 && in.NBPP < 0.07
	if in.HDR {
		vf = append(vf, tonemap) // HDR looks grey and washed out on a normal screen without this
	}
	switch j.Kind {
	case "convert":
		copyVideo = in.VCodec == "h264" && in.PixFmt == "yuv420p" && !in.HDR && in.H <= 2160 && !strings.Contains(in.Profile, "10") && !strings.Contains(in.Profile, "4:")
		if !copyVideo && !in.HDR && in.PixFmt != "yuv420p" {
			vf = append(vf, "format=yuv420p")
		}
	case "resize":
		w, h := OutSize(j, in)
		scale := fmt.Sprintf("scale=%d:%d:flags=lanczos+accurate_rnd+full_chroma_int", w, h)
		if isUp(j, in) {
			if lowBits {
				vf = append(vf, st.hq) // blocks and mosquito noise get magnified by the upscale: soften them first
			}
			vf = append(vf, scale)
			if veryLow {
				vf = append(vf, fmt.Sprintf("deband=1thr=%.3f:2thr=%.3f:3thr=%.3f:range=12:blur=1", st.deband, st.deband, st.deband))
			}
			cas := st.cas
			if !lowBits {
				cas = math.Min(cas, 0.25)
			}
			vf = append(vf, fmt.Sprintf("cas=strength=%.2f", cas)) // contrast adaptive sharpening: crisp edges without the halos of a plain sharpen
		} else {
			vf = append(vf, scale)
		}
		if !in.HDR {
			vf = append(vf, "format=yuv420p")
		}
	case "enhance":
		if st.deblock != "" {
			vf = append(vf, st.deblock)
		}
		vf = append(vf, st.hq, fmt.Sprintf("deband=1thr=%.3f:2thr=%.3f:3thr=%.3f:range=12:blur=1", st.deband, st.deband, st.deband), fmt.Sprintf("cas=strength=%.2f", st.cas))
		if !in.HDR {
			vf = append(vf, "format=yuv420p")
		}
	}
	return
}

type encSet struct {
	preset string
	crf    int
}

func encoderFor(j *Job, up bool) encSet {
	lv := normLevel(j.Level)
	if j.Kind == "convert" {
		return map[string]encSet{"balanced": {"fast", 20}, "high": {"medium", 18}, "max": {"slow", 16}}[lv]
	}
	if up || j.Kind == "enhance" { // fine detail is thin and easy to smear: spend more bits on it (but "slow" for everything would take hours: only "high" and "max" go that far)
		return map[string]encSet{"balanced": {"medium", 19}, "high": {"slow", 17}, "max": {"slower", 15}}[lv]
	}
	return map[string]encSet{"balanced": {"medium", 20}, "high": {"medium", 18}, "max": {"slow", 16}}[lv]
}

func audioArgs(in *Info) []string {
	if in.ACodec == "aac" && in.AChannels <= 2 {
		return []string{"-c:a", "copy"}
	}
	a := []string{"-c:a", "aac", "-b:a", "192k"}
	if in.AChannels > 2 {
		a = append(a, "-ac", "2")
	}
	return a
}

// videoEnc: the CPU encoder (x264) or a graphics-card encoder. The card ones use a constant-quality mode; their numbers are a little higher for the same look.
func videoEnc(hw string, e encSet, lvl string, detail bool) []string {
	q := strconv.Itoa(e.crf + 3)
	switch hw {
	case "nvenc":
		return []string{"-c:v", "h264_nvenc", "-preset", "p5", "-tune", "hq", "-rc", "vbr", "-cq", q, "-b:v", "0", "-profile:v", "high", "-level:v", lvl, "-pix_fmt", "yuv420p"}
	case "vaapi": // AMD / Intel on Linux. The frames are uploaded to the card by a filter (see BuildArgs), so there is no -pix_fmt here. The level is a plain number (41, 50 ...).
		return []string{"-c:v", "h264_vaapi", "-rc_mode", "CQP", "-qp", q, "-profile:v", "high", "-level:v", strings.ReplaceAll(lvl, ".", "")}
	case "amf":
		return []string{"-c:v", "h264_amf", "-quality", "quality", "-rc", "cqp", "-qp_i", q, "-qp_p", strconv.Itoa(e.crf + 4), "-profile:v", "high", "-level:v", lvl, "-pix_fmt", "yuv420p"}
	case "qsv":
		return []string{"-c:v", "h264_qsv", "-preset", "slow", "-global_quality", q, "-profile:v", "high", "-level:v", lvl, "-pix_fmt", "nv12"}
	}
	a := []string{"-c:v", "libx264", "-preset", e.preset, "-crf", strconv.Itoa(e.crf), "-profile:v", "high", "-level:v", lvl, "-pix_fmt", "yuv420p"}
	if detail {
		a = append(a, "-x264-params", "aq-mode=3:deblock=-1,-1")
	}
	return a
}

// vaapiFull: can the whole job stay on the card? Not with HDR (the tone mapping runs on the CPU) and not when the CPU cleaning filters are needed
// (enhance, or a resize upwards, which denoises / sharpens). Then only the decoding and the encoding use the card.
func vaapiFull(j *Job, in *Info) bool {
	if in.HDR {
		return false
	}
	switch j.Kind {
	case "convert":
		return true
	case "resize":
		return !isUp(j, in)
	}
	return false
}

// BuildArgs is everything after the ffmpeg program name.
func BuildArgs(j *Job, in *Info, part string) ([]string, error) {
	if j.Kind == "resize" {
		if j.Height <= 0 {
			return nil, fmt.Errorf("no target height")
		}
		if abs(j.Height-in.H) <= 8 {
			return nil, fmt.Errorf("the video already is %s", ResLabel(in.H))
		}
	}
	vf, copyV := Plan(j, in)
	a := []string{"-hide_banner", "-v", "error", "-nostdin", "-y"}
	if j.Threads > 0 {
		a = append(a, "-threads", strconv.Itoa(j.Threads))
	}
	gpuFull := false // decode, resize and encode all on the card (nothing to do on the CPU in between)
	if j.hwUse == "vaapi" && j.vaDev != "" && !(copyV && j.Kind == "convert") {
		a = append(a, "-vaapi_device", j.vaDev, "-hwaccel", "vaapi", "-hwaccel_device", j.vaDev) // the card also decodes (if it cannot, ffmpeg decodes on the CPU by itself)
		gpuFull = vaapiFull(j, in)
		if gpuFull {
			a = append(a, "-hwaccel_output_format", "vaapi") // frames stay in the card's memory
		}
	}
	a = append(a, "-i", j.Src, "-map", "0:v:0", "-map", "0:a:0?", "-sn", "-dn")
	if copyV && j.Kind == "convert" {
		a = append(a, "-c:v", "copy")
	} else {
		e := encoderFor(j, isUp(j, in))
		_, oh := OutSize(j, in)
		lvl := "4.1"
		if oh > 1440 {
			lvl = "5.1"
		} else if oh > 1080 {
			lvl = "5.0"
		}
		if gpuFull {
			w, h := OutSize(j, in)
			if j.Kind == "resize" {
				vf = []string{fmt.Sprintf("scale_vaapi=w=%d:h=%d:mode=hq:format=nv12", w, h)}
			} else {
				vf = []string{"scale_vaapi=format=nv12"} // 10-bit or odd pixel formats become plain 8-bit on the card
			}
		} else if j.hwUse == "vaapi" {
			vf = append(vf, "format=nv12", "hwupload") // the filters above run on the CPU; the finished frames go to the card for encoding
		}

		if len(vf) > 0 {
			a = append(a, "-vf", strings.Join(vf, ","))
		}
		a = append(a, videoEnc(j.hwUse, e, lvl, isUp(j, in) || j.Kind == "enhance")...)
	}
	a = append(a, audioArgs(in)...)
	a = append(a, "-movflags", "+faststart", "-progress", "pipe:1", "-nostats", "-f", "mp4", part)
	return a, nil
}

func abs(n int) int {
	if n < 0 {
		return -n
	}
	return n
}

// Estimate gives a rough range for the size of the result in bytes (the real size depends on how busy the picture is).
func Estimate(j *Job, in *Info) (lo, hi int64) {
	w, h := OutSize(j, in)
	fps := in.FPS
	if fps <= 0 {
		fps = 24
	}
	audio := float64(192000) * in.Duration / 8
	_, copyV := Plan(j, in)
	if j.Kind == "convert" && copyV {
		return int64(float64(in.Size) * 0.98), int64(float64(in.Size) * 1.02)
	}
	bpp := map[string]float64{"balanced": 0.05, "high": 0.07, "max": 0.10}[normLevel(j.Level)]
	if isUp(j, in) || j.Kind == "enhance" {
		bpp *= 1.15
	}
	typical := float64(w) * float64(h) * fps * bpp * in.Duration / 8
	hiV, loV := typical*1.35, typical*0.55
	if in.VBitRate > 0 { // a smooth, starved source never turns into a monster
		capV := float64(in.VBitRate) * in.Duration / 8 * 4
		hiV = math.Min(hiV, math.Max(capV, loV*1.2))
	}
	return int64(loV + audio), int64(hiV + audio)
}
