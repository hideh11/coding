package main

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"sync"
	"testing"
)

// Exercise the real file traversal and rewriting with a deterministic translator.
// No test in this file contacts an external service or reads a user's directory.
func fixtureFolder(t *testing.T, files map[string]string) string {
	t.Helper()
	root := filepath.Join(t.TempDir(), "원본 JSON 日本語")
	for rel, data := range files {
		name := filepath.Join(root, rel)
		if err := os.MkdirAll(filepath.Dir(name), 0755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(name, []byte(data), 0644); err != nil {
			t.Fatal(err)
		}
	}
	return root
}

func expectFiles(t *testing.T, root string, files map[string]string) {
	t.Helper()
	for rel, expected := range files {
		got, err := os.ReadFile(filepath.Join(root, rel))
		if err != nil {
			t.Error(err)
		} else if string(got) != expected {
			t.Errorf("%s: got %q, want %q", rel, got, expected)
		}
	}
}

func expectAbsent(t *testing.T, name string) {
	t.Helper()
	if _, err := os.Lstat(name); !os.IsNotExist(err) {
		t.Errorf("expected absent file %q, stat error %v", name, err)
	}
}

func TestFolderWorkflow(t *testing.T) {
	src := map[string]string{
		"1.json":     "\uFEFF{\r\n  \"日本語\": \"こんにちは\", \"n\": 1.2300e+10, \"n\": 9007199254740993\r\n}\r\n",
		"2.json":     `{"id":{"name":"除外する"},"ko":"그대로","en":"hello","a":[null,true,42]}`,
		"장면/마을.JSON": `["こんにちは","こんにちは","設定","\u3055\u3088\u3046\u306a\u3089"]`,
		"이름.txt":     "対象外の文書",
	}
	root := fixtureFolder(t, src)
	opts := Options{Recursive: true, Kanji: true, SkipKeys: []string{"ID"}, Engine: "web"}
	var mu sync.Mutex
	var received []string
	mock := func(ctx context.Context, in []string) ([]string, error) {
		mu.Lock()
		defer mu.Unlock()
		received = append(received, in...)
		out := make([]string, len(in))
		for i, phrase := range in {
			out[i] = map[string]string{"こんにちは": "안녕하세요", "設定": "설정", "さようなら": "잘 가요"}[phrase]
			if out[i] == "" {
				t.Errorf("unexpected text sent for translation: %q", phrase)
				return nil, errors.New("unexpected phrase")
			}
		}
		return out, ctx.Err()
	}
	run := func(dry bool) Progress {
		t.Helper()
		p, err := runFolder(context.Background(), root, opts, dry, mock, func(Progress) {})
		if err != nil {
			t.Fatal(err)
		}
		if p.Files != 3 || p.Failed != 0 || p.Values != 5 || p.Unique != 3 {
			t.Errorf("wrong counts: files=%d, failed=%d, values=%d, unique=%d", p.Files, p.Failed, p.Values, p.Unique)
		}
		expectFiles(t, root, src)
		return p
	}

	run(true)
	if len(received) != 0 {
		t.Fatal("scan contacted translation service")
	}
	entries, err := os.ReadDir(filepath.Dir(root))
	if err != nil || len(entries) != 1 {
		t.Fatalf("scan wrote to disk: entries=%v err=%v", entries, err)
	}

	p := run(false)
	if p.Output == root || filepath.Dir(p.Output) != filepath.Dir(root) {
		t.Fatalf("expected separate sibling folder, got %q", p.Output)
	}
	sort.Strings(received)
	if !reflect.DeepEqual(received, []string{"こんにちは", "さようなら", "設定"}) {
		t.Errorf("expected only three unique requests, got %q", received)
	}
	expectFiles(t, p.Output, map[string]string{
		"1.json":     "\uFEFF{\r\n  \"日本語\": \"안녕하세요\", \"n\": 1.2300e+10, \"n\": 9007199254740993\r\n}\r\n",
		"2.json":     src["2.json"],
		"장면/마을.JSON": `["안녕하세요","안녕하세요","설정","잘 가요"]`,
	})
	expectAbsent(t, filepath.Join(p.Output, "이름.txt"))

	// A second run must not replace a corrected translation in the first result.
	if err := os.WriteFile(filepath.Join(p.Output, "1.json"), []byte(`"사용자 수정본"`), 0644); err != nil {
		t.Fatal(err)
	}
	next := run(false)
	if next.Output == p.Output {
		t.Fatal("second run reused the previous result")
	}
	expectFiles(t, p.Output, map[string]string{"1.json": `"사용자 수정본"`})
}

func TestFolderFiltersAndMalformedInput(t *testing.T) {
	src := map[string]string{
		"broken.json":   `{"value": "送信しない",}`,
		"good.json":     `{"line":"ありがとう","name":"物語"}`,
		"sub/skip.json": `"下位フォルダ"`,
	}
	root := fixtureFolder(t, src)
	mock := func(ctx context.Context, in []string) ([]string, error) {
		if !reflect.DeepEqual(in, []string{"ありがとう"}) {
			t.Errorf("unwanted input sent to provider: %q", in)
			return nil, errors.New("unexpected input")
		}
		return []string{"감사합니다"}, nil
	}
	opts := Options{Recursive: false, Kanji: false, Engine: "web"}
	p, err := runFolder(context.Background(), root, opts, false, mock, func(Progress) {})
	if err != nil || p.Failed != 1 || p.Files != 2 {
		t.Fatalf("files=%d failed=%d err=%v", p.Files, p.Failed, err)
	}
	expectFiles(t, root, src)
	expectFiles(t, p.Output, map[string]string{"good.json": `{"line":"감사합니다","name":"物語"}`})
	expectAbsent(t, filepath.Join(p.Output, "broken.json"))
	expectAbsent(t, filepath.Join(p.Output, "sub", "skip.json"))
}

func TestFolderStopAndFailure(t *testing.T) {
	for _, mode := range []string{"cancel-before", "cancel-during", "service-error"} {
		t.Run(mode, func(t *testing.T) {
			src := map[string]string{"data.json": `{"sentence":"テスト"}`}
			root := fixtureFolder(t, src)
			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			if mode == "cancel-before" {
				cancel()
			}
			mock := func(ctx context.Context, in []string) ([]string, error) {
				switch mode {
				case "cancel-before":
					t.Error("provider called despite cancellation")
				case "service-error":
					return nil, errors.New("simulated translation failure")
				default:
					cancel()
				}
				return nil, ctx.Err()
			}
			p, err := runFolder(ctx, root, Options{Engine: "web"}, false, mock, func(Progress) {})
			if err == nil && p.Failed == 0 {
				t.Error("failed job was reported as successful")
			}
			if p.Output != "" {
				expectAbsent(t, filepath.Join(p.Output, "data.json"))
			}
			expectFiles(t, root, src)
		})
	}
}

func TestFolderIgnoresSymlinks(t *testing.T) {
	root := fixtureFolder(t, map[string]string{"plain.json": `{"num":1}`})
	outside := fixtureFolder(t, map[string]string{"other.json": `"隠しファイル"`})
	if err := os.Symlink(outside, filepath.Join(root, "external")); err != nil {
		t.Skip(err)
	}
	if err := os.Symlink(filepath.Join(outside, "other.json"), filepath.Join(root, "link.json")); err != nil {
		t.Skip(err)
	}
	mock := func(context.Context, []string) ([]string, error) {
		t.Error("followed a symlink outside the selected folder")
		return nil, errors.New("outside input")
	}
	p, err := runFolder(context.Background(), root, Options{Engine: "web", Recursive: true}, true, mock, func(Progress) {})
	if err != nil || p.Files != 1 || p.Values != 0 {
		t.Fatalf("files=%d values=%d err=%v", p.Files, p.Values, err)
	}
}

// Once a scan is approved, never translate new or modified input without a rescan.
func TestFolderSourceChangedAfterScan(t *testing.T) {
	src := map[string]string{
		"changed.json": `"こんにちは"`,
		"removed.json": `"おはよう"`,
		"valid.json":   `"こんばんは"`,
	}
	root := fixtureFolder(t, src)
	ctx := context.Background()
	report := func(Progress) {}
	work, err := scanFolder(ctx, root, Options{Engine: "web"}, report)
	if err != nil {
		t.Fatal(err)
	}
	src["changed.json"] = `"ひさしぶり"` // Same byte length as original.
	src["new.json"] = `"ありがとう"`
	delete(src, "removed.json")
	if err := os.Remove(filepath.Join(root, "removed.json")); err != nil {
		t.Fatal(err)
	}
	for _, rel := range []string{"changed.json", "new.json"} {
		if err := os.WriteFile(filepath.Join(root, rel), []byte(src[rel]), 0644); err != nil {
			t.Fatal(err)
		}
	}
	var sent []string
	mock := func(_ context.Context, in []string) ([]string, error) {
		sent = append(sent, in...)
		return []string{"좋은 저녁입니다"}, nil
	}
	p, err := work.apply(ctx, mock, report)
	if err != nil || p.Failed != 2 || p.Done != 1 || len(p.Issues) != 2 {
		t.Fatalf("changed files: %+v, err=%v", p, err)
	}
	if !reflect.DeepEqual(sent, []string{"こんばんは"}) {
		t.Errorf("unexpected text sent: %q", sent)
	}
	expectFiles(t, root, src)
	expectFiles(t, p.Output, map[string]string{"valid.json": `"좋은 저녁입니다"`})
	for _, rel := range []string{"changed.json", "removed.json", "new.json"} {
		expectAbsent(t, filepath.Join(p.Output, rel))
	}
}

// A stopped job may be restarted in the same session. Completed phrases should
// be reused even if their containing file had not been written before the stop.
func TestFolderRetryAfterCancel(t *testing.T) {
	src := map[string]string{
		"1.json": `"こんにちは"`,
		"2.json": `["ありがとう","おやすみ","こんにちは"]`,
	}
	root := fixtureFolder(t, src)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	report := func(Progress) {}
	work, err := scanFolder(ctx, root, Options{Engine: "web"}, report)
	if err != nil {
		t.Fatal(err)
	}
	first := func(_ context.Context, in []string) ([]string, error) {
		switch in[0] {
		case "こんにちは":
			return []string{"안녕하세요"}, nil
		case "ありがとう":
			return []string{"감사합니다"}, nil
		default:
			cancel()
			return nil, context.Canceled
		}
	}
	p, err := work.apply(ctx, first, report)
	if !errors.Is(err, context.Canceled) || p.Done != 1 || p.Translated != 2 {
		t.Fatalf("cancellation: %+v, err=%v", p, err)
	}
	expectAbsent(t, filepath.Join(p.Output, "2.json"))
	var sent []string
	retry := func(_ context.Context, in []string) ([]string, error) {
		sent = append(sent, in...)
		return []string{"잘 자요"}, nil
	}
	q, err := work.apply(context.Background(), retry, report)
	if err != nil || q.Output == p.Output || q.Done != 2 || q.Failed != 0 || q.Translated != 3 {
		t.Fatalf("retry: %+v, err=%v", q, err)
	}
	if !reflect.DeepEqual(sent, []string{"おやすみ"}) {
		t.Errorf("unexpected retry text: %q", sent)
	}
	expectFiles(t, root, src)
	expectFiles(t, p.Output, map[string]string{"1.json": `"안녕하세요"`})
	expectAbsent(t, filepath.Join(p.Output, "2.json"))
	expectFiles(t, q.Output, map[string]string{"1.json": `"안녕하세요"`, "2.json": `["감사합니다","잘 자요","안녕하세요"]`})
}
