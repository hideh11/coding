package main

import (
	"context"
	"crypto/rand"
	"errors"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// Optional in-process fixture for browser tests. Linked into the test binary only.
// No request goes to ADB, the real phone or a network other than loopback.
func TestPanelFixture(t *testing.T) {
	file := os.Getenv("WIVIEW_FIXTURE_URL_FILE")
	if file == "" {
		t.Skip("requires browser suite")
	}
	a := newApp(t.Context())
	dir := mockToolDir(t, "scrcpy.exe")
	exe, err := os.ReadFile(filepath.Join(dir, "scrcpy.exe"))
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(dir, "adb.exe"), exe, 0700); err != nil {
		t.Fatal(err)
	}
	var online atomic.Bool
	a.engine = &engine{dir: dir, env: append(os.Environ(), "WIVIEW_MOCK_MIRROR=1", "WIVIEW_MOCK_QR=1"), adb: func(ctx context.Context, input string, args ...string) (string, error) {
		switch strings.Join(args, " ") {
		case "devices -l":
			if online.Load() {
				return samplePhone + " device model:Test_Android transport_id:2\n", nil
			}
			return "", nil
		case "pair 192.168.10.21:41200":
			if input == "012345\n" {
				return "Enter pairing code: Successfully paired to 192.168.10.21:41200 [guid=sample]", nil
			}
		case "connect " + samplePhone:
			online.Store(true)
			return "connected to " + samplePhone, nil
		case "-s " + samplePhone + " get-state":
			return "device", nil
		case "disconnect " + samplePhone:
			online.Store(false)
			return "disconnected " + samplePhone, nil
		case "kill-server":
			return "", nil
		}
		return "", errors.New("mock rejected")
	}}
	a.state.Ready = true
	defer a.close()
	ln, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	host := ln.Addr().String()
	key := rand.Text()
	srv := http.Server{Handler: a.handler(host, key), ReadHeaderTimeout: 5 * time.Second}
	go srv.Serve(ln)
	defer srv.Shutdown(context.Background())
	f, err := os.OpenFile(file, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		t.Fatal(err)
	}
	defer os.Remove(file)
	_, err = f.WriteString("http://" + host + "/#" + key)
	f.Close()
	if err != nil {
		t.Fatal(err)
	}
	select {
	case <-a.quit:
	case <-time.After(100 * time.Second):
		t.Fatal("browser fixture timed out")
	}
}
