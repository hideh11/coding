package main

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// Check discovery separately from both translation and JSON validation. Broken
// JSON still counts as a file, as does valid data containing no Japanese.
func checkDiscovery(t *testing.T, root string, recursive bool, files, values, failed int) Progress {
	t.Helper()
	var last Progress
	p, err := scanFolder(context.Background(), root, Options{Engine: "web", Recursive: recursive, Kanji: true}, func(step Progress) { last = step })
	if err != nil {
		t.Fatalf("scanFolder(%q) aborted after finding %d files: %v", root, last.Files, err)
	}
	if p.scan.Files != files || p.scan.Values != values || p.scan.Failed != failed {
		t.Fatalf("got %+v, want files=%d values=%d failed=%d", p.scan, files, values, failed)
	}
	if last.Files != files || last.Values != values || last.Failed != failed {
		t.Fatalf("last progress notification is stale: %+v", last)
	}
	return p.scan
}

func TestDiscoveryNamesAndDepth(t *testing.T) {
	// Exceed the old Windows MAX_PATH limit with ordinary short components.
	deep := strings.Repeat("하위 폴더 (日本語) #1 & 2/", 18) + "📖 物語.part.02.JsOn"
	src := map[string]string{
		"대화 1 [일본어] #2 & 3.JSON": `{"x":"はじめまして"}`,
		"章.ja.01.jSoN":           `["おはよう"]`,
		".hidden.json":           `"ありがとう"`,
		"no-japanese.json":       `{"k":"안녕하세요"}`,
		"empty.json":             "",
		"bad-encoding.JSON":      "\"\xff\xfd\"",
		"wrong.json.txt":         `"文字"`,
		"backup.json.bak":        `"文字"`,
		"fake.json/inner.json":   `"こんにちは"`,
		".hidden-folder/会話.Json": `"こんばんは"`,
		deep:                     `"おやすみ"`,
	}
	root := fixtureFolder(t, src)
	t.Run("QuotedDirectOnly", func(t *testing.T) {
		checkDiscovery(t, "  \""+root+"\"\r\n", false, 6, 3, 2)
	})
	t.Run("Recursive", func(t *testing.T) {
		checkDiscovery(t, root, true, 9, 6, 2)
	})
	expectFiles(t, root, src)
}

func TestDiscoveryOnlyInSubdirectory(t *testing.T) {
	root := fixtureFolder(t, map[string]string{
		"data/map/Map001.json":    `"はじめよう"`,
		"data/actors/Actors.JSON": `"登場人物"`,
		"readme.json.txt":         `"説明"`,
	})
	checkDiscovery(t, root, false, 0, 0, 0)
	checkDiscovery(t, root, true, 2, 2, 0)
}

func TestDiscoveryUnreadableSubdirectory(t *testing.T) {
	// Ensure the first unreadable directory cannot hide later healthy siblings.
	root := fixtureFolder(t, map[string]string{
		"00-blocked/private.json": `"読まない"`,
		"01-readable/story.json":  `"こんにちは"`,
		"02-after.json":           `"さようなら"`,
	})
	blocked := filepath.Join(root, "00-blocked")
	if err := os.Chmod(blocked, 0); err != nil {
		t.Skip(err)
	}
	t.Cleanup(func() {
		if err := os.Chmod(blocked, 0700); err != nil {
			t.Error(err)
		}
	})
	if _, err := os.ReadDir(blocked); !os.IsPermission(err) {
		t.Skipf("cannot simulate access denied on this host: %v", err)
	}
	p, err := scanFolder(context.Background(), root, Options{Engine: "web", Recursive: true}, func(Progress) {})
	if err != nil || p.scan.Files != 2 || p.scan.Values != 2 {
		t.Fatalf("readable siblings were lost: %+v err=%v", p.scan, err)
	}
	if p.scan.Skipped == 0 && p.scan.Failed == 0 && len(p.scan.Issues) == 0 {
		t.Error("the unreadable subdirectory was skipped without notice")
	}
}

func TestDiscoveryIgnoreInternalLinks(t *testing.T) {
	root := fixtureFolder(t, map[string]string{"data/main.json": `"ゲーム開始"`})
	// Linking inside the root must not duplicate an item, even when the link
	// destination would be permitted by the filesystem boundary.
	if err := os.Symlink(filepath.Join(root, "data", "main.json"), filepath.Join(root, "copy.json")); err != nil {
		t.Skip(err)
	}
	if err := os.Symlink(filepath.Join(root, "data"), filepath.Join(root, "alias")); err != nil {
		t.Skip(err)
	}
	checkDiscovery(t, root, true, 1, 1, 0)
}

func TestDiscoveryWindowsHiddenAttribute(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("requires Windows hidden file attributes")
	}
	root := fixtureFolder(t, map[string]string{
		"숨김 파일.JSON":   `"おはよう"`,
		"숨김 폴더/雪.Json": `"こんにちは"`,
	})
	attrib := filepath.Join(os.Getenv("SystemRoot"), "System32", "attrib.exe")
	for _, name := range []string{"숨김 파일.JSON", "숨김 폴더"} {
		path := filepath.Join(root, name)
		if b, err := exec.Command(attrib, "+H", path).CombinedOutput(); err != nil {
			t.Fatalf("set hidden attribute: %s (%v)", b, err)
		}
		t.Cleanup(func() {
			if err := exec.Command(attrib, "-H", path).Run(); err != nil {
				t.Error(err)
			}
		})
	}
	checkDiscovery(t, root, false, 1, 1, 0)
	checkDiscovery(t, root, true, 2, 2, 0)
}

// A zero count for translatable strings is not a zero count for files.
func TestDiscoveryNoTranslatableValues(t *testing.T) {
	root := fixtureFolder(t, map[string]string{
		"001.json":          `{"日本語": "한국어"}`,
		"002.JSON":          `[]`,
		"sub/existing.json": `{"text":"already translated"}`,
	})
	if p := checkDiscovery(t, root, true, 3, 0, 0); p.Unique != 0 || p.Chars != 0 {
		t.Fatalf("unexpected translation candidates: %+v", p)
	}
}
