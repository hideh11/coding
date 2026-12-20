package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestCloudTagAllowList(t *testing.T) {
	for i := uint32(0); i < 16; i++ {
		tag := uint32(0x9000001a) | i<<12
		if !cloudTag(tag) {
			t.Errorf("cloud placeholder %08x rejected", tag)
		}
	}
	for _, tag := range []uint32{0x80000015, 0x80000021} {
		if !cloudTag(tag) {
			t.Errorf("legacy cloud tag %08x rejected", tag)
		}
	}
	for label, tag := range map[string]uint32{
		"none": 0, "junction": 0xa0000003, "symlink": 0xa000000c,
		"dedup": 0x80000013, "unix socket": 0x80000023, "app link": 0x8000001b,
		"unknown": 0xffffffff, "cloud with surrogate bit": 0xb000001a,
		"unexpected cloud variant": 0x9001001a, "unallocated": 0x9000001b,
		"invalid OneDrive variant": 0x80001021,
	} {
		if cloudTag(tag) {
			t.Errorf("accepted %s (%08x) as a cloud item", label, tag)
		}
	}
}

func TestCloudItemRejectsInvalidNames(t *testing.T) {
	for _, path := range []string{"", ".", "relative.json", "C:relative.json",
		`C:\*.json`, `C:\?.json`, `\\.\NUL`, "C:\\bad\x00name", filepath.Join(t.TempDir(), "missing.json")} {
		if isCloudItem(path) {
			t.Errorf("unexpected cloud classification for %q", path)
		}
	}
}

func TestCloudItemRejectsSymlink(t *testing.T) {
	root := t.TempDir()
	target := filepath.Join(root, "일본어.json")
	if err := os.WriteFile(target, []byte(`"入力"`), 0600); err != nil {
		t.Fatal(err)
	}
	link := filepath.Join(root, "link.json")
	if err := os.Symlink(target, link); err != nil {
		t.Skipf("symlink creation unavailable: %v", err)
	}
	if isCloudItem(link) {
		t.Fatal("symlink was treated as a cloud item")
	}
}
