package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestSessionBoundary(t *testing.T) {
	const host = "127.0.0.1:53679"
	handler := newApp().handler(host, "test")
	for _, tc := range []struct {
		method, addr, origin, auth, ctype string
		code                              int
	}{
		{"POST", host, "http://" + host, "Bearer test", "application/json", 200},
		{"POST", host, "http://" + host, "", "application/json", 403},
		{"POST", host, "http://" + host, "Bearer test", "text/plain", 403},
		{"POST", host, "https://unknown.invalid", "Bearer test", "application/json", 403},
		{"POST", "example.invalid", "http://" + host, "Bearer test", "application/json", 403},
		{"GET", host, "http://" + host, "Bearer test", "application/json", 403},
	} {
		r := httptest.NewRequest(tc.method, "http://"+tc.addr+"/api", strings.NewReader(`{"Action":"status"}`))
		r.Header.Set("Origin", tc.origin)
		r.Header.Set("Authorization", tc.auth)
		r.Header.Set("Content-Type", tc.ctype)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != tc.code || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("request %#v gave %d", tc, w.Code)
		}
	}
}

func TestLocalWorkflow(t *testing.T) {
	// Real loopback handler, isolated test folder, deterministic browser replies.
	app := newApp()
	host := "127.0.0.1:50210"
	handler := app.handler(host, "test")
	request := func(c command, out any, want int) {
		t.Helper()
		payload, _ := json.Marshal(c)
		req := httptest.NewRequest("POST", "http://"+host+"/api", bytes.NewReader(payload))
		req.Header.Set("Origin", "http://"+host)
		req.Header.Set("Authorization", "Bearer test")
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		if w.Code != want || (out != nil && json.Unmarshal(w.Body.Bytes(), out) != nil) {
			t.Fatalf("%s: %d %s", c.Action, w.Code, w.Body)
		}
	}
	var vals, targets []string
	for i := 0; i < 21; i++ {
		vals = append(vals, fmt.Sprintf("村人%d", i))
		targets = append(targets, fmt.Sprintf("주민%d", i))
	}
	data, _ := json.Marshal(vals)
	root := fixtureFolder(t, map[string]string{"dialog.json": string(data)})
	request(command{Action: "scan", Root: root, Options: Options{Engine: "local", Kanji: true}}, nil, 200)
	wait := func() view {
		t.Helper()
		for range 1000 {
			var s view
			request(command{Action: "status"}, &s, 200)
			if s.Phase != "scan" && s.Phase != "translate" {
				return s
			}
			time.Sleep(time.Millisecond)
		}
		t.Fatal("worker did not complete")
		return view{}
	}
	s := wait()
	if s.Phase != "ready" || s.ID == "" || s.Unique != 21 || len(s.Samples) != 10 {
		t.Fatalf("scan = %+v", s)
	}
	request(command{Action: "start", ID: "obsolete"}, nil, 400)
	request(command{Action: "start", ID: s.ID}, nil, 200)
	request(command{Action: "scan", Root: root, Options: s.Options}, nil, 400)
	at := 0
	for tries := 0; at < len(vals) && tries < 1500; tries++ {
		var batch struct {
			Ticket string
			Texts  []string
		}
		request(command{Action: "next", ID: s.ID}, &batch, 200)
		if batch.Ticket == "" {
			time.Sleep(time.Millisecond)
			continue
		}
		if len(batch.Texts) > 8 || len(batch.Texts) == 0 {
			t.Fatal("invalid batch")
		}
		for i, v := range batch.Texts {
			if v != vals[at+i] {
				t.Fatal("wrong input")
			}
		}
		end := at + len(batch.Texts)
		request(command{Action: "reply", ID: s.ID, Ticket: batch.Ticket, Results: targets[at:end]}, nil, 200)
		at = end
	}
	if at != len(vals) {
		t.Fatal("missing batch")
	}
	done := wait()
	if done.Phase != "done" || done.ID != "" || done.Done != 1 || done.Translated != 21 {
		t.Fatalf("done = %+v", done)
	}
	request(command{Action: "start", ID: s.ID}, nil, 400)
	result, _ := json.Marshal(targets)
	expectFiles(t, done.Output, map[string]string{"dialog.json": string(result)})
}
