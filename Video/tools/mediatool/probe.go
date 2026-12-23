package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"strconv"
	"strings"
)

// Info is what we need to know about a video to decide how to treat it.
type Info struct {
	Path      string  `json:"path"`
	Container string  `json:"container"`
	Duration  float64 `json:"duration"`
	Size      int64   `json:"size"`
	BitRate   int64   `json:"bitrate"` // whole file, bits per second
	VCodec    string  `json:"vcodec"`
	Profile   string  `json:"profile"`
	PixFmt    string  `json:"pix_fmt"`
	W         int     `json:"w"`
	H         int     `json:"h"`
	FPS       float64 `json:"fps"`
	VBitRate  int64   `json:"vbitrate"` // video stream only (estimated from the file when the stream does not say)
	Transfer  string  `json:"transfer"`
	ACodec    string  `json:"acodec"`
	AChannels int     `json:"achannels"`
	HDR       bool    `json:"hdr"`
	Faststart bool    `json:"faststart"`
	BPP       float64 `json:"bpp"`  // bits per pixel per frame, as stored
	NBPP      float64 `json:"nbpp"` // the same corrected for how efficient the codec is: comparable between codecs
}

type ffprobeOut struct {
	Streams []struct {
		CodecType    string `json:"codec_type"`
		CodecName    string `json:"codec_name"`
		Profile      string `json:"profile"`
		PixFmt       string `json:"pix_fmt"`
		Width        int    `json:"width"`
		Height       int    `json:"height"`
		RFrameRate   string `json:"r_frame_rate"`
		AvgFrameRate string `json:"avg_frame_rate"`
		BitRate      string `json:"bit_rate"`
		Channels     int    `json:"channels"`
		ColorTrc     string `json:"color_transfer"`
		Disposition  struct {
			AttachedPic int `json:"attached_pic"`
		} `json:"disposition"`
	} `json:"streams"`
	Format struct {
		FormatName string `json:"format_name"`
		Duration   string `json:"duration"`
		Size       string `json:"size"`
		BitRate    string `json:"bit_rate"`
	} `json:"format"`
}

func parseRate(s string) float64 {
	p := strings.SplitN(s, "/", 2)
	n, _ := strconv.ParseFloat(p[0], 64)
	if len(p) == 2 {
		d, _ := strconv.ParseFloat(p[1], 64)
		if d > 0 {
			return n / d
		}
		return 0
	}
	return n
}

// Probe runs ffprobe and fills Info.
func Probe(ffprobe, path string) (*Info, error) {
	cmd := exec.Command(ffprobe, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", path)
	var out, errb bytes.Buffer
	cmd.Stdout, cmd.Stderr = &out, &errb
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("ffprobe could not read the file: %s", firstLine(errb.String(), err.Error()))
	}
	return parseProbe(out.Bytes(), path)
}

func firstLine(s, def string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return def
	}
	if i := strings.IndexByte(s, '\n'); i > 0 {
		s = s[:i]
	}
	return s
}

func parseProbe(b []byte, path string) (*Info, error) {
	var p ffprobeOut
	if err := json.Unmarshal(b, &p); err != nil {
		return nil, err
	}
	in := &Info{Path: path, Container: p.Format.FormatName}
	in.Duration, _ = strconv.ParseFloat(p.Format.Duration, 64)
	in.Size, _ = strconv.ParseInt(p.Format.Size, 10, 64)
	in.BitRate, _ = strconv.ParseInt(p.Format.BitRate, 10, 64)
	haveV, haveA := false, false
	for _, s := range p.Streams {
		switch {
		case s.CodecType == "video" && !haveV && s.Disposition.AttachedPic == 0:
			haveV = true
			in.VCodec, in.Profile, in.PixFmt, in.W, in.H, in.Transfer = s.CodecName, s.Profile, s.PixFmt, s.Width, s.Height, s.ColorTrc
			in.FPS = parseRate(s.AvgFrameRate)
			if in.FPS <= 0 || in.FPS > 240 {
				in.FPS = parseRate(s.RFrameRate)
			}
			in.VBitRate, _ = strconv.ParseInt(s.BitRate, 10, 64)
		case s.CodecType == "audio" && !haveA:
			haveA = true
			in.ACodec, in.AChannels = s.CodecName, s.Channels
		}
	}
	if !haveV {
		return nil, fmt.Errorf("no video stream")
	}
	in.HDR = in.Transfer == "smpte2084" || in.Transfer == "arib-std-b67"
	if in.VBitRate <= 0 && in.BitRate > 0 { // mkv does not store it per stream: file rate minus a typical audio share
		in.VBitRate = in.BitRate
		if haveA {
			in.VBitRate = in.BitRate - 160000
			if in.VBitRate < in.BitRate/2 {
				in.VBitRate = in.BitRate / 2
			}
		}
	}
	if in.W > 0 && in.H > 0 && in.FPS > 0 && in.VBitRate > 0 {
		in.BPP = float64(in.VBitRate) / (float64(in.W) * float64(in.H) * in.FPS)
		in.NBPP = in.BPP * codecEfficiency(in.VCodec)
	}
	return in, nil
}

// codecEfficiency: how many H.264-bits one bit of this codec is worth (HEVC does the same picture in about 60 %).
func codecEfficiency(c string) float64 {
	switch c {
	case "hevc", "h265":
		return 1.6
	case "vp9":
		return 1.4
	case "av1":
		return 2.0
	case "mpeg4", "msmpeg4v3", "mpeg2video", "mpeg1video", "wmv3", "vc1":
		return 0.7
	}
	return 1.0
}

// IsFaststart reports whether an MP4/MOV has its index (moov) before the media data, so playback starts at once.
func IsFaststart(path string) bool {
	f, err := os.Open(path)
	if err != nil {
		return false
	}
	defer f.Close()
	var pos int64
	for i := 0; i < 12; i++ {
		var h [16]byte
		if _, err := f.ReadAt(h[:8], pos); err != nil {
			return false
		}
		size := int64(binary.BigEndian.Uint32(h[:4]))
		typ := string(h[4:8])
		hdr := int64(8)
		if size == 1 {
			if _, err := f.ReadAt(h[8:16], pos+8); err != nil {
				return false
			}
			size = int64(binary.BigEndian.Uint64(h[8:16]))
			hdr = 16
		}
		if typ == "moov" {
			return true
		}
		if typ == "mdat" {
			return false
		}
		if size < hdr {
			return false
		}
		pos += size
	}
	return false
}
