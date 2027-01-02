package main

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestRejectDamagedBundle(t *testing.T) {
	dir := t.TempDir()
	b := make([]byte, zipSize)
	if err := unpack(b, dir); err != errChecksum {
		t.Fatalf("invalid archive %v", err)
	}
	items, err := os.ReadDir(dir)
	if err != nil || len(items) > 0 {
		t.Fatal("unverified archive extracted")
	}
	if err = os.WriteFile(filepath.Join(dir, zipName), b[:12], 0600); err != nil {
		t.Fatal(err)
	}
	_, err = obtain(t.Context(), dir, t.TempDir(), func(string, int) {})
	if err != errChecksum {
		t.Fatal("corrupt local archive accepted")
	}
}

func TestOfficialBundle(t *testing.T) {
	path := os.Getenv("WIVIEW_OFFICIAL_ZIP")
	if path == "" {
		t.Skip("set WIVIEW_OFFICIAL_ZIP to the pinned Windows archive for this integration test")
	}
	src, cache, run := t.TempDir(), t.TempDir(), t.TempDir()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(src, zipName), raw, 0600); err != nil {
		t.Fatal(err)
	}
	progress := func(string, int) {}
	b, err := obtain(t.Context(), src, cache, progress)
	if err != nil {
		t.Fatal(err)
	}
	if err = unpack(b, run); err != nil {
		t.Fatal(err)
	}
	files, err := os.ReadDir(run)
	if err != nil || len(files) != 14 {
		t.Fatalf("unexpected runtime contents, %v files", len(files))
	}
	for _, f := range files {
		if f.IsDir() || strings.HasSuffix(f.Name(), ".vbs") || strings.HasSuffix(f.Name(), ".bat") {
			t.Fatal("unexpected file", f.Name())
		}
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	b, err = obtain(ctx, t.TempDir(), cache, progress)
	if err != nil || !validArchive(b) {
		t.Fatal("offline cache miss", err)
	}
}
func TestNetworkBundle(t *testing.T) {
	if os.Getenv("WIVIEW_DOWNLOAD_TEST") != "1" {
		t.Skip("optional verified download")
	}
	b, err := obtain(t.Context(), t.TempDir(), t.TempDir(), func(string, int) {})
	if err != nil || !validArchive(b) {
		t.Fatal("download or integrity check failed", err)
	}
}

func TestIsolatedADB(t *testing.T) {
	t.Setenv("ADB_SERVER_SOCKET", "tcp:localhost:5037")
	t.Setenv("ANDROID_ADB_SERVER_ADDRESS", "localhost")
	t.Setenv("ANDROID_ADB_SERVER_PORT", "5037")
	t.Setenv("ADB", "decoy")
	dir := t.TempDir()
	e, err := newEngine(dir)
	if err != nil {
		t.Fatal(err)
	}
	var ports int
	for _, v := range e.env {
		if strings.HasPrefix(v, "ANDROID_ADB_SERVER_PORT=") {
			ports++
		}
		if v == "ANDROID_ADB_SERVER_PORT=5037" || strings.HasPrefix(v, "ADB_SERVER_SOCKET=") || strings.HasPrefix(v, "ANDROID_ADB_SERVER_ADDRESS=") || v == "ADB=decoy" {
			t.Fatal("inherited conflicting setting")
		}
	}
	if ports != 1 {
		t.Fatal("incorrect ADB server isolation")
	}
}
