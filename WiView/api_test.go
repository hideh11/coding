package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

// A copy of the test executable stands in for scrcpy or adb. Run it before Go's
// flag parser sees scrcpy options. No network listener, phone, or ADB required.
func TestMain(m *testing.M) {
	if filepath.Base(os.Args[0]) == "adb.exe" && os.Getenv("WIVIEW_MOCK_QR") == "1" {
		if !slices.Equal(os.Args[1:], []string{"pair", "--qr"}) {
			os.Exit(1)
		}
		_, _ = os.Stdout.WriteString(testQRConsole(syntheticQRFrame(37)))
		time.Sleep(20 * time.Second)
		os.Exit(1)
	}
	if filepath.Base(os.Args[0]) == "scrcpy.exe" && os.Getenv("WIVIEW_MOCK_MIRROR") == "1" {
		if slices.Contains(os.Args, "--max-size=2400") {
			os.Exit(2)
		}
		time.Sleep(20 * time.Second)
		os.Exit(1)
	}
	os.Exit(m.Run())
}

const (
	apiHost     = "127.0.0.1:41234"
	testSecret  = "unit-test-token"
	samplePhone = "192.168.10.21:42511"
)

func apiRequest(body string) *http.Request {
	r := httptest.NewRequest(http.MethodPost, "http://"+apiHost+"/api", strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("X-WiView", testSecret)
	r.Header.Set("Origin", "http://"+apiHost)
	return r
}

func TestAPIPanelBoundary(t *testing.T) {
	a := newApp(t.Context())
	h := a.handler(apiHost, testSecret)
	for _, tc := range []struct{ name, key, value string }{
		{"host", "Host", "localhost:41234"}, {"origin", "Origin", "https://example.org"},
		{"other port", "Origin", "http://127.0.0.1:41235"}, {"missing origin", "Origin", ""},
		{"missing token", "X-WiView", ""}, {"incorrect token", "X-WiView", "unit-test-tokeN"},
		{"form", "Content-Type", "application/x-www-form-urlencoded"},
		{"preflight", "method", "OPTIONS"}, {"get", "method", "GET"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := apiRequest(`{"action":"quit"}`)
			switch tc.key {
			case "Host":
				r.Host = tc.value
			case "method":
				r.Method = tc.value
			default:
				r.Header.Set(tc.key, tc.value)
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != 403 || len(a.quit) > 0 || w.Header().Get("Access-Control-Allow-Origin") != "" {
				t.Fatalf("request should be denied, got %d", w.Code)
			}
		})
	}
	for path, want := range map[string]int{"/mark.svg": 200, "/main.go": 404, "/../main.go": 404, "/api": 403} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", "http://"+apiHost+path, nil))
		if w.Code != want || strings.Contains(w.Body.String(), testSecret) || w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Cross-Origin-Resource-Policy") != "same-origin" || !strings.Contains(w.Header().Get("Content-Security-Policy"), "frame-ancestors 'none'") {
			t.Fatalf("panel boundary %q: %d, %v", path, w.Code, w.Header())
		}
	}
}

func TestAPIInvalidBody(t *testing.T) {
	a := newApp(t.Context())
	h := a.handler(apiHost, testSecret)
	for _, bad := range []string{"", `{"action":`, `{"action":"quit","other":1}`, `{"action":"quit"}{}`, `{"action":"quit"} x`,
		`{"action":"quit","options":{"argv":[]}}`, `{"action":"quit","options":{"audio":"yes"}}`, `{"action":"quit"}` + strings.Repeat(" ", 4096)} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, apiRequest(bad))
		if w.Code != 400 || len(a.quit) > 0 {
			t.Fatalf("malformed body (length %d) produced %d", len(bad), w.Code)
		}
	}
}

func sendAction(t *testing.T, a *app, in request, allowed bool) response {
	t.Helper()
	data, err := json.Marshal(in)
	if err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	a.handler(apiHost, testSecret).ServeHTTP(w, apiRequest(string(data)))
	var out response
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &out) != nil || (out.Error == "") != allowed || strings.Contains(w.Body.String(), testSecret) {
		t.Fatalf("%s (allowed=%v), status %d, response %s", in.Action, allowed, w.Code, w.Body.String())
	}
	return out
}

func TestAPIRetryAndConcurrency(t *testing.T) {
	a := newApp(t.Context())
	attempts := 0
	a.install = func(_ context.Context, progress progressFunc) (*engine, error) {
		attempts++
		progress("test", 15)
		if attempts == 1 {
			return nil, errors.New("setup error")
		}
		return &engine{dir: t.TempDir(), adb: func(context.Context, string, ...string) (string, error) { return "", nil }}, nil
	}
	defer a.close()
	sendAction(t, a, request{Action: "list"}, false)
	sendAction(t, a, request{Action: "retry"}, true)
	a.wg.Wait()
	if s := a.snapshot(); s.Ready || s.Problem != "setup error" || s.Progress != 15 {
		t.Fatalf("bad setup state: %+v", s)
	}
	sendAction(t, a, request{Action: "retry"}, true)
	a.wg.Wait()
	if s := a.snapshot(); !s.Ready || s.Problem != "" || attempts != 2 {
		t.Fatalf("bad retry: %+v", s)
	}
	a.op.Lock()
	defer a.op.Unlock()
	sendAction(t, a, request{Action: "status"}, true)
	sendAction(t, a, request{Action: "start"}, false)
}

func mockToolDir(t *testing.T, name string) string {
	t.Helper()
	dir := t.TempDir()
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(exe)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(dir, name), b, 0700); err != nil {
		t.Fatal(err)
	}

	return dir
}

func TestAPIQRSession(t *testing.T) {
	a := newApp(t.Context())
	a.engine = &engine{dir: mockToolDir(t, "adb.exe"), env: append(os.Environ(), "WIVIEW_MOCK_QR=1"), adb: func(_ context.Context, _ string, args ...string) (string, error) {
		if !slices.Equal(args, []string{"kill-server"}) {
			t.Fatalf("unexpected adb invocation %q", args)
		}
		return "", nil
	}}
	a.state.Ready = true
	defer a.close()
	for attempt := 0; attempt < 2; attempt++ {
		sendAction(t, a, request{Action: "qr"}, true)
		until := time.Now().Add(5 * time.Second)
		for len(a.snapshot().QR) == 0 && a.snapshot().Scanning && time.Now().Before(until) {
			time.Sleep(10 * time.Millisecond)
		}
		s := sendAction(t, a, request{Action: "status"}, true)
		if !s.Scanning || !slices.Equal(s.QR, syntheticQRFrame(37)) {
			t.Fatalf("QR not available: %q", s.QRError)
		}
		sendAction(t, a, request{Action: "qr"}, false)
		sendAction(t, a, request{Action: "start", Serial: samplePhone, Options: settings{Quality: "balanced", Input: "sdk"}}, false)
		s = sendAction(t, a, request{Action: "cancelQR"}, true)
		if s.Scanning || len(s.QR) != 0 || s.QRError != "" || s.Paired != 0 {
			t.Fatal("cancel must clear the QR frame and never count as a pairing")
		}
	}
}

func TestAPIMirrorLifecycle(t *testing.T) {
	const listed = "List of devices attached\n" + samplePhone + " device model:Test_Phone transport_id:5\n"
	var calls []string
	a := newApp(t.Context())
	dir := mockToolDir(t, "scrcpy.exe")
	a.engine = &engine{dir: dir, env: append(os.Environ(), "WIVIEW_MOCK_MIRROR=1"), adb: func(_ context.Context, input string, args ...string) (string, error) {
		cmd := strings.Join(args, " ")
		calls = append(calls, cmd)
		if input != "" {
			t.Fatal("unexpected standard input")
		}
		switch cmd {
		case "devices -l":
			return listed, nil
		case "connect " + samplePhone:
			return "connected to " + samplePhone, nil
		case "-s " + samplePhone + " get-state":
			return "device", nil
		case "disconnect " + samplePhone:
			return "disconnected " + samplePhone, nil
		case "kill-server":
			return "", nil
		default:
			t.Fatalf("unexpected adb invocation %q", cmd)
			return "", nil
		}
	}}
	a.state.Ready = true
	defer a.close()
	opt := settings{Quality: "balanced", Input: "sdk"}
	for _, bad := range []request{
		{Action: "run"}, {Action: "start", Address: "example.org:5555", Options: opt},
		{Action: "start", Address: samplePhone, Options: settings{Quality: "balanced", Input: "shell"}},
		{Action: "start", Address: samplePhone, Options: settings{Quality: "--record=unsafe", Input: "sdk"}},
	} {
		sendAction(t, a, bad, false)
	}
	if len(calls) != 0 {
		t.Fatal("invalid options should not trigger any connection")
	}
	for _, action := range []string{"start", "disconnect"} {
		sendAction(t, a, request{Action: action, Serial: "192.168.10.21:42512", Options: opt}, false)
	}
	if !slices.Equal(calls, []string{"devices -l", "devices -l"}) {
		t.Fatalf("unknown device: %v", calls)
	}
	calls = nil
	start := request{Action: "start", Address: samplePhone, Options: opt}
	s := sendAction(t, a, start, true)
	if s.Playing != samplePhone || !slices.Equal(calls, []string{"connect " + samplePhone, "-s " + samplePhone + " get-state", "devices -l"}) {
		t.Fatalf("incorrect device verification: %v, %v", s, calls)
	}
	sendAction(t, a, start, false)
	sendAction(t, a, request{Action: "disconnect", Serial: samplePhone}, false)
	if s = sendAction(t, a, request{Action: "list"}, true); len(s.Devices) != 1 || s.Devices[0].Serial != samplePhone {
		t.Fatal("list must remain available")
	}
	if s = sendAction(t, a, request{Action: "stop"}, true); s.Playing != "" || s.Notice != "" {
		t.Fatalf("stop: %+v", s)
	}
	sendAction(t, a, request{Action: "stop"}, true)
	// Simulate exit 2 after a connection loss. The next session must clear its notice.
	start.Address = ""
	start.Serial = samplePhone
	start.Options.Quality = "sharp"
	sendAction(t, a, start, true)
	a.wg.Wait()
	if s = sendAction(t, a, request{Action: "status"}, true); s.Playing != "" || s.Notice == "" {
		t.Fatalf("unexpected disconnect: %+v", s)
	}
	start.Options.Quality = "light"
	if s = sendAction(t, a, start, true); s.Playing != samplePhone || s.Notice != "" {
		t.Fatalf("restart: %+v", s)
	}
	sendAction(t, a, request{Action: "stop"}, true)
	sendAction(t, a, request{Action: "disconnect", Serial: samplePhone}, true)
	sendAction(t, a, request{Action: "quit"}, true)
	if len(a.quit) != 1 {
		t.Fatal("shutdown signal missing")
	}
}

func TestMirrorPresetMatrix(t *testing.T) {
	profiles := map[string][]string{
		"light":    {"--max-size=1024", "--max-fps=30", "--video-bit-rate=3M"},
		"balanced": {"--max-size=1600", "--max-fps=60", "--video-bit-rate=6M"},
		"sharp":    {"--max-size=2400", "--max-fps=60", "--video-bit-rate=12M"},
	}
	for q, profile := range profiles {
		for _, input := range []string{"view", "sdk", "uhid"} {
			for mask := 0; mask < 4; mask++ {
				opt := settings{Quality: q, Input: input, Audio: mask&1 != 0, Top: mask&2 != 0}
				args, err := mirrorArgs(samplePhone, opt)
				if err != nil {
					t.Fatal(err)
				}
				for _, v := range append(profile, "--serial="+samplePhone, "--no-clipboard-autosync", "--pause-on-exit=false") {
					if !slices.Contains(args, v) {
						t.Fatalf("missing %s: %v", v, args)
					}
				}
				for flag, want := range map[string]bool{"--no-control": input == "view", "--keyboard=uhid": input == "uhid", "--no-audio": !opt.Audio, "--always-on-top": opt.Top} {
					if slices.Contains(args, flag) != want {
						t.Fatalf("%+v invalid %s: %v", opt, flag, args)
					}
				}
			}
		}
	}
}
