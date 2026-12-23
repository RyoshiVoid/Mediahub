package main

import (
	"strings"
	"testing"
)

func TestVariantName(t *testing.T) {
	cases := []struct {
		base string
		h    int
		want string
	}{
		{"Show S01E01 1080p x265", 720, "Show S01E01 720p x265"},
		{"Show.S01E01.1080p.WEB-DL", 480, "Show.S01E01.480p.WEB-DL"},
		{"Movie", 720, "Movie [720p]"},
		{"Movie (2020)", 2160, "Movie (2020) [4K]"},
		{"Clip 720p", 1440, "Clip 2K"},
		{"Anime - 04 [BD 1080p]", 2160, "Anime - 04 [BD 4K]"},
		{"Take 1080p and later 1080p", 720, "Take 720p and later 1080p"}, // only the first label changes
		{"x2160pro", 720, "x2160pro [720p]"},                             // not a standalone token
	}
	for _, c := range cases {
		if got := VariantName(c.base, c.h); got != c.want {
			t.Errorf("VariantName(%q,%d) = %q, want %q", c.base, c.h, got, c.want)
		}
	}
}

func TestWebRelAndLabels(t *testing.T) {
	if got := WebRel(`Show/Season 1/ep1.mkv`, ""); got != "Show/Season 1/ep1.mp4" {
		t.Error(got)
	}
	if got := WebRel("a/b.c/ep.final.mkv", " [enhanced]"); got != "a/b.c/ep.final [enhanced].mp4" {
		t.Error(got)
	}
	for h, w := range map[int]string{2160: "4K", 1440: "2K", 1080: "1080p", 720: "720p", 480: "480p"} {
		if ResLabel(h) != w {
			t.Errorf("label %d", h)
		}
	}
}

func info(vc string, w, h int, kbit int64) *Info {
	in := &Info{VCodec: vc, W: w, H: h, FPS: 24, PixFmt: "yuv420p", Duration: 600, ACodec: "aac", AChannels: 2, VBitRate: kbit * 1000, Size: kbit * 1000 / 8 * 600}
	in.BPP = float64(in.VBitRate) / (float64(w) * float64(h) * in.FPS)
	in.NBPP = in.BPP * codecEfficiency(vc)
	return in
}

func TestLowBitrate(t *testing.T) {
	if !LowBitrate(info("h264", 1920, 1080, 1200), 0.06) { // 1080p at 1.2 Mbit/s: looks like 480p
		t.Error("1080p at 1.2 Mbit/s should be flagged")
	}
	if LowBitrate(info("h264", 1920, 1080, 6000), 0.06) {
		t.Error("1080p at 6 Mbit/s is fine")
	}
	if LowBitrate(info("hevc", 1920, 1080, 2500), 0.06) { // HEVC does the same picture with fewer bits
		t.Error("HEVC 1080p at 2.5 Mbit/s is fine")
	}
	if !LowBitrate(info("h264", 1280, 720, 500), 0.06) {
		t.Error("720p at 0.5 Mbit/s should be flagged")
	}
}

func has(args []string, want ...string) bool {
	s := " " + strings.Join(args, " ") + " "
	for _, w := range want {
		if !strings.Contains(s, " "+w+" ") && !strings.Contains(s, w) {
			return false
		}
	}
	return true
}

func TestConvertCopiesWhenAlreadyCompatible(t *testing.T) {
	in := info("h264", 1920, 1080, 4000)
	in.Profile = "High"
	a, err := BuildArgs(&Job{Kind: "convert", Src: "in.mkv", Out: "o.mp4"}, in, "o.mp4.part")
	if err != nil || !has(a, "-c:v", "copy") || !has(a, "-c:a", "copy") || !has(a, "+faststart") {
		t.Fatal(a, err)
	}
	if has(a, "libx264") {
		t.Error("must not re-encode a compatible stream")
	}
}

func TestConvertEncodesHEVC10bitAndDownmixes(t *testing.T) {
	in := info("hevc", 1920, 1080, 3000)
	in.PixFmt, in.ACodec, in.AChannels = "yuv420p10le", "ac3", 6
	a, _ := BuildArgs(&Job{Kind: "convert", Src: "in.mkv", Out: "o.mp4"}, in, "p")
	if !has(a, "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ac", "2", "format=yuv420p", "-crf", "20") {
		t.Fatal(strings.Join(a, " "))
	}
}

func TestHDRGetsToneMapped(t *testing.T) {
	in := info("hevc", 3840, 2160, 20000)
	in.PixFmt, in.Transfer, in.HDR = "yuv420p10le", "smpte2084", true
	a, _ := BuildArgs(&Job{Kind: "convert", Src: "in.mkv", Out: "o.mp4"}, in, "p")
	if !has(a, "tonemap=tonemap=hable") {
		t.Fatal(strings.Join(a, " "))
	}
}

func TestResizeRules(t *testing.T) {
	in := info("h264", 1920, 1080, 6000)
	if _, err := BuildArgs(&Job{Kind: "resize", Height: 1080, Src: "i", Out: "o"}, in, "p"); err == nil {
		t.Error("same height must be refused")
	}
	down, _ := BuildArgs(&Job{Kind: "resize", Height: 720, Src: "i", Out: "o"}, in, "p")
	if !has(down, "scale=1280:720:flags=lanczos", "-preset", "medium", "-crf", "20") || has(down, "cas=") || has(down, "hqdn3d") {
		t.Error("downscale should be a clean Lanczos resize:", strings.Join(down, " "))
	}
	low := info("h264", 854, 480, 400)
	up, _ := BuildArgs(&Job{Kind: "resize", Height: 2160, Src: "i", Out: "o"}, low, "p")
	if !has(up, "hqdn3d", "scale=3840:2160", "deband", "cas=strength=0.30", "-preset", "medium", "-crf", "19", "-level:v", "5.1", "aq-mode=3") {
		t.Fatal("upscale of a starved source should clean, scale, deband, sharpen:", strings.Join(up, " "))
	}
	good := info("h264", 1280, 720, 9000)
	up2, _ := BuildArgs(&Job{Kind: "resize", Height: 1080, Src: "i", Out: "o"}, good, "p")
	if has(up2, "hqdn3d") || has(up2, "deband") || !has(up2, "cas=strength=0.25") {
		t.Error("a healthy source is only scaled and lightly sharpened:", strings.Join(up2, " "))
	}
}

func TestEnhanceChain(t *testing.T) {
	in := info("h264", 1280, 720, 600)
	for s, want := range map[string]string{"light": "hqdn3d=0.8:0.8:2.5:2.5", "medium": "deblock=filter=weak", "strong": "deblock=filter=strong"} {
		a, _ := BuildArgs(&Job{Kind: "enhance", Strength: s, Src: "i", Out: "o"}, in, "p")
		if !has(a, want, "deband", "cas=strength=", "-crf", "19") {
			t.Errorf("%s: %s", s, strings.Join(a, " "))
		}
	}
	a, _ := BuildArgs(&Job{Kind: "enhance", Strength: "light", Src: "i", Out: "o"}, in, "p")
	if has(a, "deblock=filter") {
		t.Error("light must not deblock")
	}
}

func TestEstimateSane(t *testing.T) {
	in := info("h264", 854, 480, 600)
	lo, hi := Estimate(&Job{Kind: "resize", Height: 2160, Level: "balanced"}, in)
	if lo <= 0 || hi <= lo {
		t.Fatal(lo, hi)
	}
	lo2, hi2 := Estimate(&Job{Kind: "resize", Height: 2160, Level: "max"}, in)
	if hi2 < hi || lo2 < lo {
		t.Error("max quality must not be estimated smaller")
	}
	src := info("h264", 1920, 1080, 4000)
	src.Profile = "High"
	l3, h3 := Estimate(&Job{Kind: "convert"}, src)
	if l3 < src.Size*9/10 || h3 > src.Size*11/10 {
		t.Error("a pure copy is about the size of the original", l3, h3, src.Size)
	}
}

func TestParseProbe(t *testing.T) {
	js := `{"streams":[{"codec_type":"video","codec_name":"hevc","profile":"Main 10","pix_fmt":"yuv420p10le","width":3840,"height":2160,"r_frame_rate":"24000/1001","avg_frame_rate":"24000/1001","color_transfer":"smpte2084","disposition":{"attached_pic":0}},
	{"codec_type":"audio","codec_name":"eac3","channels":6}],"format":{"format_name":"matroska,webm","duration":"3600.5","size":"9000000000","bit_rate":"20000000"}}`
	in, err := parseProbe([]byte(js), "x.mkv")
	if err != nil || in.W != 3840 || !in.HDR || in.AChannels != 6 || in.FPS < 23.9 || in.FPS > 24 {
		t.Fatalf("%+v %v", in, err)
	}
	if in.VBitRate < 19000000 || in.VBitRate > 20000000 {
		t.Error("mkv without a per-stream rate: estimate from the file", in.VBitRate)
	}
}

func TestHardwareEncoders(t *testing.T) {
	in := info("h264", 1280, 720, 600)
	for hw, want := range map[string]string{"nvenc": "h264_nvenc", "amf": "h264_amf", "qsv": "h264_qsv", "vaapi": "h264_vaapi", "": "libx264"} {
		j := &Job{Kind: "enhance", Src: "i", Out: "o", hwUse: hw, vaDev: "/dev/dri/renderD128"}
		a, _ := BuildArgs(j, in, "p")
		if !has(a, want) {
			t.Errorf("%q: %s", hw, strings.Join(a, " "))
		}
		if hw != "" && has(a, "libx264") {
			t.Error("card encoder must not also name x264")
		}
	}
}

func TestPresetsStayPractical(t *testing.T) {
	if e := encoderFor(&Job{Kind: "resize", Level: "balanced"}, true); e.preset == "slow" || e.preset == "slower" {
		t.Error("the default level must not use a slow preset: a 4K upscale would take days")
	}
}

func TestVaapiArgs(t *testing.T) {
	in := info("h264", 1920, 1080, 4000)
	j := &Job{Kind: "enhance", Src: "i", Out: "o", hwUse: "vaapi", vaDev: "/dev/dri/renderD129"}
	a, _ := BuildArgs(j, in, "p")
	s := strings.Join(a, " ")
	di, ii := strings.Index(s, "-vaapi_device /dev/dri/renderD129"), strings.Index(s, "-i i")
	if di < 0 || ii < 0 || di > ii {
		t.Error("the device must be given before the input:", s)
	}
	if !strings.Contains(s, "format=nv12,hwupload") || !strings.HasSuffix(strings.Split(s, " -vf ")[1][:strings.Index(strings.Split(s, " -vf ")[1], " ")], "hwupload") {
		t.Error("the filter chain must end by uploading to the card:", s)
	}
	if strings.Contains(s, "-pix_fmt") || strings.Contains(s, "-level:v 4.1") {
		t.Error("vaapi takes no -pix_fmt and a numeric level:", s)
	}
	// plain convert of an HEVC file: everything stays on the card (see TestVaapiFullGPU)
	c, _ := BuildArgs(&Job{Kind: "convert", Src: "i", Out: "o", hwUse: "vaapi", vaDev: "/dev/dri/renderD128"}, info("hevc", 1280, 720, 2000), "p")
	if !strings.Contains(strings.Join(c, " "), "-vf scale_vaapi=format=nv12") {
		t.Error(strings.Join(c, " "))
	}
	// a plain copy never touches the card
	d, _ := BuildArgs(&Job{Kind: "convert", Src: "i", Out: "o", hwUse: "vaapi", vaDev: "/dev/dri/renderD128"}, info("h264", 1280, 720, 2000), "p")
	if strings.Contains(strings.Join(d, " "), "vaapi") {
		t.Error(strings.Join(d, " "))
	}
}

func TestVaapiFullGPU(t *testing.T) {
	dev := "/dev/dri/renderD128"
	// resize down: decode + scale + encode on the card
	r, _ := BuildArgs(&Job{Kind: "resize", Height: 720, Src: "i", Out: "o", hwUse: "vaapi", vaDev: dev}, info("h264", 1920, 1080, 4000), "p")
	s := strings.Join(r, " ")
	if !strings.Contains(s, "-hwaccel_output_format vaapi") || !strings.Contains(s, "scale_vaapi=w=1280:h=720") || strings.Contains(s, "hwupload") {
		t.Error(s)
	}
	// convert (hevc -> h264): same, no scaling
	c, _ := BuildArgs(&Job{Kind: "convert", Src: "i", Out: "o", hwUse: "vaapi", vaDev: dev}, info("hevc", 1920, 1080, 4000), "p")
	if cs := strings.Join(c, " "); !strings.Contains(cs, "-vf scale_vaapi=format=nv12") || !strings.Contains(cs, "-hwaccel_output_format vaapi") {
		t.Error(cs)
	}
	// enhance and upscale need the CPU filters: card decodes, frames come back to memory, are filtered, then uploaded
	for _, j := range []*Job{{Kind: "enhance", Src: "i", Out: "o"}, {Kind: "resize", Height: 2160, Src: "i", Out: "o"}} {
		j.hwUse, j.vaDev = "vaapi", dev
		a, _ := BuildArgs(j, info("h264", 1920, 1080, 2000), "p")
		es := strings.Join(a, " ")
		if strings.Contains(es, "-hwaccel_output_format") || !strings.Contains(es, "-hwaccel vaapi") || !strings.Contains(es, "hwupload") {
			t.Error(es)
		}
	}
}
