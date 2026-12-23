package main

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
)

var videoExts = map[string]bool{".mp4": true, ".mkv": true, ".ts": true, ".265": true, ".hevc": true, ".h265": true, ".webm": true, ".ogg": true, ".mov": true, ".m4v": true}

// loadSkip reads the marker files PHP keeps for resized copies (so they are not treated as originals): each is {"path":"relative/path.mp4"}.
func loadSkip(dir string) map[string]bool {
	set := map[string]bool{}
	if dir == "" {
		return set
	}
	ents, _ := os.ReadDir(dir)
	for _, e := range ents {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		b, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			continue
		}
		var m struct {
			Path string `json:"path"`
		}
		if json.Unmarshal(b, &m) == nil && m.Path != "" {
			set[filepath.ToSlash(m.Path)] = true
		}
	}
	return set
}

func walkVideos(root string, skip map[string]bool) []string {
	var out []string
	_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return nil
		}
		if !videoExts[strings.ToLower(filepath.Ext(p))] {
			return nil
		}
		rel, _ := filepath.Rel(root, p)
		rel = filepath.ToSlash(rel)
		if skip[rel] {
			return nil
		}
		out = append(out, rel)
		return nil
	})
	sort.Strings(out)
	return out
}

type cacheEnt struct {
	Size  int64 `json:"size"`
	Mtime int64 `json:"mtime"`
	Info  *Info `json:"info"`
}

// probeAll probes many files at once (and remembers the answers in a cache file so the next scan is fast).
func probeAll(root, ffprobe string, rels []string, cachePath string, workers int) map[string]*Info {
	cache := map[string]cacheEnt{}
	if cachePath != "" {
		if b, err := os.ReadFile(cachePath); err == nil {
			_ = json.Unmarshal(b, &cache)
		}
	}
	res := map[string]*Info{}
	var mu sync.Mutex
	jobs := make(chan string)
	var wg sync.WaitGroup
	if workers < 1 {
		workers = 2
	}
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for rel := range jobs {
				full := filepath.Join(root, filepath.FromSlash(rel))
				st, err := os.Stat(full)
				if err != nil {
					continue
				}
				mu.Lock()
				c, ok := cache[rel]
				mu.Unlock()
				if ok && c.Size == st.Size() && c.Mtime == st.ModTime().Unix() && c.Info != nil {
					mu.Lock()
					res[rel] = c.Info
					mu.Unlock()
					continue
				}
				in, err := Probe(ffprobe, full)
				if err != nil {
					continue
				}
				in.Faststart = IsFaststart(full)
				mu.Lock()
				res[rel] = in
				cache[rel] = cacheEnt{st.Size(), st.ModTime().Unix(), in}
				mu.Unlock()
			}
		}()
	}
	for _, r := range rels {
		jobs <- r
	}
	close(jobs)
	wg.Wait()
	if cachePath != "" {
		if b, err := json.Marshal(cache); err == nil {
			_ = os.WriteFile(cachePath, b, 0o644)
		}
	}
	return res
}

// Candidate is a video that looks starved of bitrate for its size.
type Candidate struct {
	Rel    string  `json:"rel"`
	W      int     `json:"w"`
	H      int     `json:"h"`
	VCodec string  `json:"vcodec"`
	KBit   int64   `json:"kbit"`
	NBPP   float64 `json:"nbpp"`
	Size   int64   `json:"size"`
}

// LowBitrate: the picture is stored with too few bits for its size, so it looks like a smaller video stretched out.
func LowBitrate(in *Info, minNBPP float64) bool {
	return in.NBPP > 0 && in.NBPP < minNBPP && in.H >= 360 && in.Duration > 20
}

func cmdScan(a map[string]string) int {
	root := a["root"]
	if root == "" {
		fmt.Fprintln(os.Stderr, "usage: mediatool scan --root <videos folder> [--min-nbpp 0.06] [--json] [--cache file] [--variants dir]")
		return 2
	}
	min := atof(a["min-nbpp"], 0.06)
	rels := walkVideos(root, loadSkip(a["variants"]))
	infos := probeAll(root, orDef(a["ffprobe"], "ffprobe"), rels, a["cache"], atoi(a["workers"], 4))
	var cs []Candidate
	for rel, in := range infos {
		if LowBitrate(in, min) {
			cs = append(cs, Candidate{rel, in.W, in.H, in.VCodec, in.VBitRate / 1000, in.NBPP, in.Size})
		}
	}
	sort.Slice(cs, func(i, j int) bool { return cs[i].NBPP < cs[j].NBPP })
	if a["json"] != "" {
		b, _ := json.MarshalIndent(map[string]any{"scanned": len(infos), "files": len(rels), "threshold": min, "lowbitrate": cs}, "", " ")
		fmt.Println(string(b))
		return 0
	}
	fmt.Printf("%d videos checked, %d look starved of bitrate (below %.3f bits per pixel):\n", len(infos), len(cs), min)
	for _, c := range cs {
		fmt.Printf("  %-60s %dx%d %-5s %5d kbit/s  quality %.3f\n", trunc(c.Rel, 60), c.W, c.H, c.VCodec, c.KBit, c.NBPP)
	}
	return 0
}

// cmdBatch: the "run it and it converts them" tool. Originals are never touched; results go to the web folder with their real names.
func cmdBatch(a map[string]string) int {
	root, web, kind := a["root"], a["web"], orDef(a["kind"], "enhance")
	if root == "" || web == "" || (kind != "enhance" && kind != "convert") {
		fmt.Fprintln(os.Stderr, "usage: mediatool batch --kind enhance|convert --root <videos folder> --web <storage/web folder> [--level balanced|high|max] [--strength light|medium|strong] [--hw auto|vaapi|nvenc|amf|qsv] [--limit N] [--min-nbpp 0.06] [--variants dir] [--dry-run]")
		return 2
	}
	suffix := ""
	if kind == "enhance" {
		suffix = " [enhanced]"
	}
	ff, fp := orDef(a["ffmpeg"], "ffmpeg"), orDef(a["ffprobe"], "ffprobe")
	rels := walkVideos(root, loadSkip(a["variants"]))
	infos := probeAll(root, fp, rels, a["cache"], atoi(a["workers"], 4))
	min := atof(a["min-nbpp"], 0.06)
	var todo []string
	for _, rel := range rels {
		in := infos[rel]
		if in == nil {
			continue
		}
		out := filepath.Join(web, filepath.FromSlash(WebRel(rel, suffix)))
		if st, err := os.Stat(out); err == nil && st.Size() > 0 {
			continue // done before
		}
		if kind == "enhance" && !LowBitrate(in, min) {
			continue
		}
		if kind == "convert" {
			ext := strings.ToLower(filepath.Ext(rel))
			fine := in.VCodec == "h264" && in.PixFmt == "yuv420p" && !in.HDR && (in.ACodec == "" || in.ACodec == "aac") && (ext == ".mp4" || ext == ".m4v" || ext == ".mov") && in.Faststart
			if fine {
				fmt.Printf("%s [already fine: plays directly, no copy needed]\n", rel)
				continue
			}
		}
		todo = append(todo, rel)
	}
	if n := atoi(a["limit"], 0); n > 0 && len(todo) > n {
		todo = todo[:n]
	}
	fmt.Printf("%d to do (%s)\n", len(todo), kind)
	if a["dry-run"] != "" {
		for _, r := range todo {
			fmt.Println("  ", r)
		}
		return 0
	}
	code := 0
	for i, rel := range todo {
		j := &Job{ID: fmt.Sprint(i), Kind: kind, Src: filepath.Join(root, filepath.FromSlash(rel)), Out: filepath.Join(web, filepath.FromSlash(WebRel(rel, suffix))),
			Level: a["level"], Strength: a["strength"], Ffmpeg: ff, Ffprobe: fp, Threads: atoi(a["threads"], 0), HW: a["hw"]}
		pw := &progWriter{path: filepath.Join(os.TempDir(), "mediatool-batch.progress.json")}
		pw.p = Progress{State: "starting", Kind: kind}
		fmt.Printf("[%d/%d] %s\n", i+1, len(todo), rel)
		stopPrint := make(chan struct{})
		go func() {
			for {
				select {
				case <-stopPrint:
					return
				default:
				}
				pw.mu.Lock()
				p := pw.p
				pw.mu.Unlock()
				fmt.Printf("\r        %3.0f%%  %s  ", p.Pct*100, p.Speed)
				sleepMs(1000)
			}
		}()
		rc := execute(j, pw, filepath.Join(os.TempDir(), "mediatool-batch.cancel"))
		close(stopPrint)
		if rc == 0 {
			fmt.Printf("\r        done: %s\n", j.Out)
		} else {
			fmt.Printf("\r        FAILED (see the message above)\n")
			code = 1
		}
	}
	return code
}

func trunc(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return "…" + s[len(s)-n+1:]
}
