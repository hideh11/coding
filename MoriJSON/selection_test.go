package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"
)

// A single file must be isolated even with subfolders enabled. Check the
// provider's exact input as well as the source, scan report, and result tree.
func TestSingleFileIsolation(t *testing.T) {
	const chosen = "대화.01 物語.JsOn"
	src := map[string]string{
		chosen:                 `["おはよう","おはよう"]`,
		"sibling.json":         `{"private":"秘密です"}`,
		"invalid.json":         `{`,
		"subfolder/story.json": `"こんばんは"`,
	}
	root := fixtureFolder(t, src)
	full := filepath.Join(root, chosen)
	work, err := scanFolder(context.Background(), "  \""+full+"\"  ",
		Options{Engine: "web", Recursive: true, Kanji: true}, func(Progress) {})
	if err != nil {
		t.Fatal(err)
	}
	p := work.scan
	if work.source != full || !p.Single || p.Files != 1 || p.Checked != 1 || p.Values != 2 || p.Unique != 1 || p.Failed != 0 ||
		len(work.rows) != 1 || work.rows[0].Path != chosen || work.rows[0].Kind != "match" {
		t.Fatalf("unexpected scan scope: %+v rows=%+v", p, work.rows)
	}
	var received []string
	done, err := work.apply(context.Background(), func(_ context.Context, in []string) ([]string, error) {
		received = append(received, in...)
		return []string{"좋은 아침"}, nil
	}, func(Progress) {})
	if err != nil || done.Done != 1 || done.Failed != 0 || !reflect.DeepEqual(received, []string{"おはよう"}) {
		t.Fatalf("unexpected translations: %+v, sent=%v, err=%v", done, received, err)
	}
	if filepath.Dir(done.Output) != root || !strings.HasPrefix(filepath.Base(done.Output), "대화.01 物語_ko_") {
		t.Fatalf("expected a new result directory next to the chosen file, got %q", done.Output)
	}
	entries, err := os.ReadDir(done.Output)
	if err != nil || len(entries) != 1 || entries[0].Name() != chosen {
		t.Fatalf("unexpected result tree: %v, %v", entries, err)
	}
	expectFiles(t, done.Output, map[string]string{chosen: `["좋은 아침","좋은 아침"]`})
	expectFiles(t, root, src)
}

func TestFileReportInvalidation(t *testing.T) {
	const host = "127.0.0.1:58200"
	h := newApp().handler(host, "session")
	request := func(c command, out any, status int) string {
		t.Helper()
		input, err := json.Marshal(c)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest("POST", "http://"+host+"/api", bytes.NewReader(input))
		req.Header.Set("Authorization", "Bearer session")
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Origin", "http://"+host)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != status || (out != nil && json.Unmarshal(w.Body.Bytes(), out) != nil) {
			t.Fatalf("action %s: %d %q", c.Action, w.Code, w.Body.String())
		}
		return w.Body.String()
	}
	wait := func() view {
		t.Helper()
		for deadline := time.Now().Add(5 * time.Second); time.Now().Before(deadline); {
			var s view
			request(command{Action: "status"}, &s, 200)
			if s.Phase != "scan" {
				return s
			}
			time.Sleep(time.Millisecond)
		}
		t.Fatal("scan did not finish")
		return view{}
	}
	const previous = "old-private.json"
	first := fixtureFolder(t, map[string]string{previous: `"前の文です"`})
	second := fixtureFolder(t, map[string]string{"other.JSON": `"한국어"`, "other.json.bak": `"別人"`})
	start := func(path string) {
		t.Helper()
		var s view
		request(command{Action: "scan", Root: path, Options: Options{Engine: "local", Kanji: true}}, &s, 200)
		if s.Phase != "scan" || s.Report != "" || s.ID != "" || len(s.Samples) != 0 || s.Files != 0 {
			t.Fatalf("new scan returned previous state: %+v", s)
		}
	}
	reject := func(id string) {
		t.Helper()
		msg := request(command{Action: "files", ID: id}, nil, 400)
		if strings.Contains(msg, previous) || strings.Contains(msg, "other.JSON") {
			t.Fatalf("obsolete or invalid report exposed paths: %q", msg)
		}
	}
	start(first)
	a := wait()
	if a.Phase != "ready" || a.Report == "" || a.ID == "" {
		t.Fatalf("first scan: %+v", a)
	}
	var old []scanEntry
	data := request(command{Action: "files", ID: a.Report}, &old, 200)
	if len(old) != 1 || old[0].Path != previous || strings.Contains(data, "前の文です") || strings.Contains(data, first) {
		t.Fatalf("unexpected rows or non-metadata in report: %s", data)
	}
	reject("")
	reject(a.ID)
	start(second)
	reject(a.Report)
	b := wait()
	if b.Phase != "ready" || b.Report == "" || b.Report == a.Report || b.ID != "" || b.Files != 1 || b.Similar != 1 {
		t.Fatalf("second scan: %+v", b)
	}
	reject(a.Report)
	var fresh []scanEntry
	data = request(command{Action: "files", ID: b.Report}, &fresh, 200)
	if len(fresh) != 2 || strings.Contains(data, previous) || !strings.Contains(data, "other.JSON") || !strings.Contains(data, "other.json.bak") {
		t.Fatalf("unexpected new report: %s", data)
	}
	request(command{Action: "start", ID: a.ID}, nil, 400)
	start(filepath.Join(second, "missing.json"))
	reject(b.Report)
	if bad := wait(); bad.Phase != "error" || bad.Report != "" || bad.ID != "" || bad.Files != 0 {
		t.Fatalf("failed scan retained state: %+v", bad)
	}
	reject(a.Report)
	reject(b.Report)
}

// Validate a drive-root file path without creating anything at the drive root.
// Selecting a drive as a whole must remain forbidden.
func TestDriveRootSinglePath(t *testing.T) {
	drive := filepath.VolumeName(t.TempDir()) + string(filepath.Separator)
	if strings.HasPrefix(drive, `\\`) {
		t.Skip("test temp folder is on a network share")
	}
	if _, err := normalPath(drive); err == nil {
		t.Fatal("accepted an entire drive")
	}
	full := filepath.Join(drive, "test.json")
	if path, err := normalPath(full); err != nil || path != full {
		t.Fatalf("rejected single file path %q: %v", path, err)
	}
	if _, err := folderName(filepath.Dir(full)); err != nil {
		t.Fatalf("cannot open the parent of a drive-root JSON file: %v", err)
	}
}

func TestSingleFileRejectsNonJSONAndLinks(t *testing.T) {
	root := fixtureFolder(t, map[string]string{
		"actual.json":   `"あいさつ"`,
		"fake.json.txt": `"無視して"`,
	})
	reject := func(t *testing.T, name string) {
		t.Helper()
		p, err := scanFolder(context.Background(), filepath.Join(root, name), Options{Recursive: true}, func(Progress) {})
		if err == nil || p.scan.Files != 0 || len(p.rows) != 0 || len(p.items) != 0 {
			t.Fatalf("unexpectedly accepted %q: %+v, err=%v", name, p, err)
		}
	}
	reject(t, "fake.json.txt")
	reject(t, "missing.json")
	t.Run("Symlink", func(t *testing.T) {
		if err := os.Symlink(filepath.Join(root, "actual.json"), filepath.Join(root, "shortcut.json")); err != nil {
			t.Skip(err)
		}
		reject(t, "shortcut.json")
	})
}
