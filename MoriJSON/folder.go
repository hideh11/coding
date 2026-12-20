package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

type Options struct {
	Recursive bool
	Kanji     bool
	SkipKeys  []string
	Engine    string
}
type Sample struct {
	Path, Source, Target string
	Failed               bool
}
type Progress struct {
	Untranslated, PartialFiles, RetryTotal, RetryDone               int
	Retrying                                                        bool
	FailureSample                                                   []Sample
	Folders, Checked, Other, Similar, Omitted, Blocked              int
	Single, Listing                                                 bool
	Files, Done, Failed, Values, Unique, Chars, Translated, Skipped int
	Output, Current                                                 string
	Samples                                                         []Sample
	Issues                                                          []string
}

func (p Progress) clone() Progress {
	p.Samples = slices.Clone(p.Samples)
	p.FailureSample = slices.Clone(p.FailureSample)
	p.Issues = slices.Clone(p.Issues)
	return p
}
func (p *Progress) fail(path string, err error) {
	p.Failed++
	if len(p.Issues) < 100 {
		p.Issues = append(p.Issues, path+" · "+err.Error())
	}
}

type fileItem struct {
	path string
	sum  [sha256.Size]byte
}
type plan struct {
	root   string
	source string
	rows   []scanEntry
	opts   Options
	items  []fileItem
	scan   Progress
	cache  map[string]string
	retry  map[string]string // nil during the initial pass, otherwise an explicit allowlist
}
type translateFunc func(context.Context, []string) ([]string, error)

func outputRoot(path string) (*os.Root, error) {
	base := path + "_ko_" + time.Now().Format("20060102_150405")
	for i := 1; ; i++ {
		target := base
		if i > 1 {
			target = fmt.Sprintf("%s_%d", base, i)
		}
		e := os.Mkdir(target, 0700)
		if errors.Is(e, fs.ErrExist) {
			continue
		}
		if e != nil {
			return nil, errors.New("새 결과 폴더를 만들 수 없습니다. 원본 상위 폴더의 쓰기 권한과 경로 길이를 확인하세요.")
		}
		dir, e := os.OpenRoot(target)
		if e != nil {
			return nil, errors.New("결과 폴더를 열 수 없습니다.")
		}
		return dir, nil
	}
}

// Construct a fresh file under a confined root and publish only a valid JSON result.
func writeResult(out *os.Root, path string, data []byte) error {
	if !json.Valid(bytes.TrimPrefix(data, []byte{0xef, 0xbb, 0xbf})) {
		return errors.New("결과 JSON 검증 실패")
	}
	dir := filepath.Dir(path)
	if dir != "." {
		if err := out.MkdirAll(dir, 0700); err != nil {
			return errors.New("결과 하위 폴더 생성 실패")
		}
	}
	if _, e := out.Lstat(path); !errors.Is(e, fs.ErrNotExist) {
		return errors.New("이미 있는 결과 파일은 덮어쓰지 않았습니다.")
	}
	tmp := filepath.Join(dir, ".mori-"+rand.Text()+".tmp")
	f, err := out.OpenFile(tmp, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return errors.New("임시 파일 생성 실패")
	}
	defer out.Remove(tmp)
	_, err = f.Write(data)
	closeErr := f.Close()
	if err != nil || closeErr != nil || out.Rename(tmp, path) != nil {
		return errors.New("결과 저장 실패. 쓰기 권한과 남은 공간을 확인하세요.")
	}
	return nil
}

func (work *plan) apply(ctx context.Context, translate translateFunc, report func(Progress)) (Progress, error) {
	p := work.startProgress()
	if err := ctx.Err(); err != nil {
		return p, err
	}
	if len(work.items) == 0 {
		return p, nil
	}
	if _, e := folderName(work.root); e != nil {
		return p, e
	}
	srcDir, err := os.OpenRoot(work.root)
	if err != nil {
		return p, errors.New("원본 폴더를 열지 못했습니다. 다시 검사하세요.")
	}
	defer srcDir.Close()
	base := work.root
	if p.Single {
		base = strings.TrimSuffix(work.source, filepath.Ext(work.source))
	}
	out, err := outputRoot(base)
	if err != nil {
		return p, err
	}
	defer out.Close()
	p.Output = out.Name()
	cache := work.cache
	failed := make(map[string]string)
	var last time.Time
	update := func(force bool) {
		if !force && time.Since(last) < 100*time.Millisecond {
			return
		}
		p.Translated = len(cache)
		for i := range p.Samples {
			p.Samples[i].Target = cache[p.Samples[i].Source]
			p.Samples[i].Failed = failed[p.Samples[i].Source] != ""
		}
		report(p.clone())
		last = time.Now()
	}
	pass := translationPass{work: work, progress: &p, failed: failed, translate: translate, update: update}
	update(true)
	for _, item := range work.items {
		if err := ctx.Err(); err != nil {
			return p, err
		}
		p.Current = item.path
		update(false)
		src, e := srcDir.ReadFile(item.path)
		if e != nil || sha256.Sum256(src) != item.sum {
			p.fail(item.path, errors.New("검사 후 원본이 바뀌었거나 읽을 수 없습니다. 다시 검사하세요."))
			continue
		}
		var pending []string
		added := map[string]bool{}
		_, _, e = transform(src, work.opts, func(s string) (string, error) {
			if err := ctx.Err(); err != nil {
				return "", err
			}
			if _, ok := cache[s]; !ok && !added[s] && failed[s] == "" {
				// A previously unreadable file may have reappeared. A
				// phrase-only retry must not submit new, unrequested text.
				if p.Retrying && work.retry[s] == "" {
					return "", errors.New("이전 작업에서 처리하지 못한 파일입니다. 새로 검사하세요.")
				}
				added[s] = true
				pending = append(pending, s)
			}
			return s, nil
		})
		if e != nil {
			if ctx.Err() != nil {
				return p, ctx.Err()
			}
			p.fail(item.path, e)
			continue
		}
		for len(pending) > 0 {
			count := batchSize(work.opts.Engine, pending)
			if err := pass.request(ctx, pending[:count]); err != nil {
				update(true)
				return p, err
			}
			pending = pending[count:]
		}
		partial := false
		data, _, e := transform(src, work.opts, func(s string) (string, error) {
			if failed[s] != "" {
				partial = true
				return s, ctx.Err()
			}
			return cache[s], ctx.Err()
		})
		if err := ctx.Err(); err != nil {
			return p, err
		}
		if e == nil {
			e = writeResult(out, item.path, data)
		}
		if e != nil {
			p.fail(item.path, e)
		} else {
			p.Done++
			if partial {
				p.PartialFiles++
			}
		}
	}
	if ctx.Err() == nil {
		// A missing or modified original cannot be translated safely. Keep
		// its outstanding phrases available in case the source is restored.
		for source, path := range work.retry {
			if _, ok := cache[source]; !ok && failed[source] == "" {
				pass.keepOriginal(source, path)
			}
		}
		work.retry = failed
	}
	p.Current = ""
	update(true)
	return p, ctx.Err()
}

func runFolder(ctx context.Context, root string, opts Options, dry bool, translate translateFunc, report func(Progress)) (Progress, error) {
	work, err := scanFolder(ctx, root, opts, report)
	if err != nil || dry {
		return work.scan, err
	}
	return work.apply(ctx, translate, report)
}
