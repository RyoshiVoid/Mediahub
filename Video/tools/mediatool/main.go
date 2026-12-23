// mediatool: converts, resizes and enhances videos for the media hub. Needs ffmpeg and ffprobe, nothing else.
//
//	mediatool run <job.json>                       do one job; progress goes to <job>.progress.json; <job>.cancel stops it
//	mediatool probe <file>                         what is in a video (JSON)
//	mediatool plan <job.json>                      show the ffmpeg command and the size estimate, do nothing
//	mediatool hw                                   which graphics-card encoder works here (nvenc, vaapi, qsv, amf or none)
//	mediatool scan --root <videos> [--json]        list videos that are starved of bitrate for their size
//	mediatool batch --kind enhance|convert ...     do all of them one after another into the web folder (like convert.php)
package main

import (
	"encoding/json"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

const version = "1.0.0"

func orDef(s, d string) string {
	if s == "" {
		return d
	}
	return s
}
func atoi(s string, d int) int {
	if n, err := strconv.Atoi(s); err == nil {
		return n
	}
	return d
}
func atof(s string, d float64) float64 {
	if n, err := strconv.ParseFloat(s, 64); err == nil {
		return n
	}
	return d
}
func sleepMs(n int) { time.Sleep(time.Duration(n) * time.Millisecond) }

// flags: --name value, or --name for a switch
func parseFlags(args []string) (map[string]string, []string) {
	m, rest := map[string]string{}, []string{}
	for i := 0; i < len(args); i++ {
		if strings.HasPrefix(args[i], "--") {
			k := strings.TrimPrefix(args[i], "--")
			if k2, v, ok := strings.Cut(k, "="); ok {
				m[k2] = v
			} else if i+1 < len(args) && !strings.HasPrefix(args[i+1], "--") {
				m[k] = args[i+1]
				i++
			} else {
				m[k] = "1"
			}
		} else {
			rest = append(rest, args[i])
		}
	}
	return m, rest
}

func quote(args []string) string {
	var b strings.Builder
	for _, a := range args {
		if strings.ContainsAny(a, " \t\"'&|;()") {
			a = "'" + strings.ReplaceAll(a, "'", `'\''`) + "'"
		}
		b.WriteString(a + " ")
	}
	return strings.TrimSpace(b.String())
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "mediatool "+version+": run | probe | plan | hw | scan | batch | version (see the comment at the top of main.go)")
		os.Exit(2)
	}
	flags, rest := parseFlags(os.Args[2:])
	switch os.Args[1] {
	case "version":
		fmt.Println(version)
	case "run":
		if len(rest) < 1 {
			fmt.Fprintln(os.Stderr, "usage: mediatool run <job.json>")
			os.Exit(2)
		}
		os.Exit(RunJob(rest[0]))
	case "probe":
		if len(rest) < 1 {
			fmt.Fprintln(os.Stderr, "usage: mediatool probe <file> [--ffprobe path]")
			os.Exit(2)
		}
		in, err := Probe(orDef(flags["ffprobe"], "ffprobe"), rest[0])
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		in.Faststart = IsFaststart(rest[0])
		b, _ := json.MarshalIndent(in, "", " ")
		fmt.Println(string(b))
	case "plan":
		if len(rest) < 1 {
			fmt.Fprintln(os.Stderr, "usage: mediatool plan <job.json>")
			os.Exit(2)
		}
		j, err := loadJob(rest[0])
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		in, err := Probe(j.Ffprobe, j.Src)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		args, err := BuildArgs(j, in, j.Out+".part")
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		lo, hi := Estimate(j, in)
		b, _ := json.Marshal(map[string]any{"command": j.Ffmpeg + " " + quote(args), "estimate_low": lo, "estimate_high": hi, "source_bytes": in.Size, "nbpp": in.NBPP})
		fmt.Println(string(b))
	case "hw":
		fmt.Println(orDef(DetectHW(orDef(flags["ffmpeg"], "ffmpeg")), "none"))
	case "scan":
		os.Exit(cmdScan(flags))
	case "batch":
		os.Exit(cmdBatch(flags))
	default:
		fmt.Fprintln(os.Stderr, "unknown command: "+os.Args[1])
		os.Exit(2)
	}
}
