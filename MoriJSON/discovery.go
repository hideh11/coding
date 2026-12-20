package main

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"
)

// Rows are saved once per scan. They contain relative paths and statuses only,
// and the client fetches them separately from its regular progress updates.
type scanEntry struct {
	Path   string
	Kind   string
	Values int
	Detail string
}

func allowedItem(path string, mode os.FileMode) bool {
	if mode&os.ModeSymlink != 0 {
		return false
	}
	if mode&os.ModeIrregular != 0 {
		return isCloudItem(path)
	}
	return mode.IsRegular() || mode.IsDir()
}
func normalPath(raw string) (string, error) {
	path := strings.TrimSpace(raw)
	if len(path) > 1 && (path[0] == '"' || path[0] == '\'') && path[0] == path[len(path)-1] {
		path = path[1 : len(path)-1]
	}
	if !filepath.IsAbs(path) {
		return "", errors.New("폴더나 JSON 파일의 전체 경로를 입력하세요.")
	}
	path = filepath.Clean(path)
	if filepath.Dir(path) == path || strings.HasPrefix(path, `\\`) {
		return "", errors.New("이 PC의 드라이브 안에서 작업할 폴더를 선택하세요. 드라이브 전체와 네트워크 경로는 지원하지 않습니다.")
	}
	return path, nil
}

// Only call after normalPath has validated the selected file or folder.
func folderName(path string) (string, error) {
	info, err := os.Lstat(path)
	if err != nil || !info.IsDir() || !allowedItem(path, info.Mode()) {
		return "", errors.New("폴더를 열 수 없습니다. 바로 가기 대신 원본 폴더를 선택하고 읽기 권한을 확인하세요.")
	}
	return path, nil
}
func (w *plan) exclude(rel, kind, why string) {
	w.rows = append(w.rows, scanEntry{Path: rel, Kind: kind, Detail: why})
	switch kind {
	case "similar":
		w.scan.Similar++
	case "omitted":
		w.scan.Omitted++
	default:
		w.scan.Skipped++
		if kind == "blocked" {
			w.scan.Blocked++
		}
		if len(w.scan.Issues) < 100 {
			w.scan.Issues = append(w.scan.Issues, rel+" · "+why)
		}
	}
}

func readProblem(err error, folder bool) string {
	noun := "파일"
	if folder {
		noun = "폴더"
	}
	switch {
	case errors.Is(err, fs.ErrPermission):
		return noun + " 읽기 권한이 없습니다."
	case errors.Is(err, fs.ErrNotExist):
		return "경로를 찾을 수 없습니다. 이동 또는 삭제 여부를 확인하세요."
	}
	return noun + " 읽기 실패. 동기화 폴더라면 이 PC에 저장한 뒤 다시 검사하세요."
}

// Discover first and parse second. An unreadable child must never hide
// remaining siblings. WalkDir alone enumerates names; all reads use os.Root.
func (w *plan) discover(ctx context.Context, notify func()) error {
	p := &w.scan
	p.Listing = true
	defer func() { p.Listing = false }()
	return filepath.WalkDir(w.source, func(path string, d fs.DirEntry, walkErr error) error {
		if err := ctx.Err(); err != nil {
			return err
		}
		rel, err := filepath.Rel(w.root, path)
		if err != nil || !filepath.IsLocal(rel) {
			return errors.New("선택한 폴더의 경로를 확인하세요.")
		}
		p.Current = rel
		notify()
		if walkErr != nil {
			if path == w.source {
				return fmt.Errorf("선택한 경로를 검사할 수 없습니다. %s", readProblem(walkErr, !p.Single))
			}
			w.exclude(rel, "blocked", readProblem(walkErr, d == nil || d.IsDir()))
			return nil
		}
		if path == w.source && (p.Single == d.IsDir() || !allowedItem(path, d.Type())) {
			return errors.New("선택한 경로가 변경되었습니다. 다시 검사하세요.")
		}
		if !allowedItem(path, d.Type()) {
			w.exclude(rel, "link", "링크·정션 또는 특수 항목은 따라가지 않습니다.")
			if d.IsDir() {
				return fs.SkipDir
			}
			return nil
		}
		if d.IsDir() {
			if rel != "." && !w.opts.Recursive {
				w.exclude(rel, "omitted", "하위 폴더 포함이 꺼져 있습니다.")
				return fs.SkipDir
			}
			p.Folders++
			return nil
		}
		if !strings.EqualFold(filepath.Ext(d.Name()), ".json") {
			p.Other++
			if strings.Contains(strings.ToLower(d.Name()), ".json") {
				w.exclude(rel, "similar", "실제 확장자가 .json이 아닙니다. 탐색기에서 파일 확장명을 확인하세요.")
			}
			return nil
		}
		p.Files++
		w.rows = append(w.rows, scanEntry{Path: rel, Kind: "pending"})
		return nil
	})
}

func scanFolder(ctx context.Context, raw string, opts Options, report func(Progress)) (*plan, error) {
	w := &plan{opts: opts, cache: map[string]string{}}
	if err := ctx.Err(); err != nil {
		return w, err
	}
	source, err := normalPath(raw)
	if err != nil {
		return w, err
	}
	info, err := os.Lstat(source)
	if err != nil {
		return w, errors.New("경로를 열 수 없습니다. 폴더나 JSON 파일의 전체 경로를 확인하세요.")
	}
	if !allowedItem(source, info.Mode()) {
		return w, errors.New("바로 가기나 특수 항목 대신 원본 경로를 선택하세요.")
	}
	w.source = source
	root := source
	p := &w.scan
	if !info.IsDir() {
		if !strings.EqualFold(filepath.Ext(source), ".json") {
			return w, errors.New("폴더 또는 확장자가 .json인 파일을 선택하세요.")
		}
		p.Single = true
		root = filepath.Dir(source)
	}
	w.root, err = folderName(root)
	if err != nil {
		return w, err
	}
	dir, err := os.OpenRoot(w.root)
	if err != nil {
		return w, errors.New(readProblem(err, true))
	}
	defer dir.Close()
	var last time.Time
	notify := func() {
		if time.Since(last) >= 120*time.Millisecond {
			report(p.clone())
			last = time.Now()
		}
	}
	if err = w.discover(ctx, notify); err != nil {
		return w, err
	}
	p.Current = ""
	report(p.clone())
	seen := map[string]bool{}
	for i := range w.rows {
		if err := ctx.Err(); err != nil {
			return w, err
		}
		row := &w.rows[i]
		if row.Kind != "pending" {
			continue
		}
		p.Current = row.Path
		notify()
		src, e := dir.ReadFile(row.Path)
		if e != nil {
			row.Kind = "error"
			row.Detail = readProblem(e, false)
			p.fail(row.Path, errors.New(row.Detail))
			p.Checked++
			continue
		}
		var phrases []string
		_, n, e := transform(src, opts, func(part string) (string, error) {
			if err := ctx.Err(); err != nil {
				return "", err
			}
			if !seen[part] {
				phrases = append(phrases, part)
			}
			return part, nil
		})
		if e != nil {
			if ctx.Err() != nil {
				return w, ctx.Err()
			}
			row.Kind = "error"
			row.Detail = e.Error()
			p.fail(row.Path, e)
			p.Checked++
			continue
		}
		for _, part := range phrases {
			if seen[part] {
				continue
			}
			seen[part] = true
			p.Chars += utf8.RuneCountInString(part)
			p.Unique++
			if len(p.Samples) < 10 {
				p.Samples = append(p.Samples, Sample{Path: row.Path, Source: part})
			}
		}
		p.Checked++
		p.Values += n
		row.Kind = "match"
		row.Values = n
		if n == 0 {
			row.Kind = "empty"
			row.Detail = "현재 설정에서 번역할 일본어 값이 없습니다."
		}
		w.items = append(w.items, fileItem{row.Path, sha256.Sum256(src)})
	}
	p.Current = ""
	report(p.clone())
	return w, ctx.Err()
}
