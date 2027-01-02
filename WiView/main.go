package main

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"runtime"
	"time"
)

//go:embed web/*
var assets embed.FS

func (a *app) handler(host, secret string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", "default-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cache-Control", "no-store")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Cross-Origin-Resource-Policy", "same-origin")
		if r.Host != host {
			http.Error(w, "Forbidden", 403)
			return
		}
		if r.URL.Path != "/api" {
			if r.Method != "GET" {
				w.WriteHeader(405)
				return
			}
			path := r.URL.Path
			switch path {
			case "/":
				path = "/index.html"
				h.Set("Content-Type", "text/html; charset=utf-8")
			case "/ui.js":
				h.Set("Content-Type", "text/javascript; charset=utf-8")
			case "/style.css":
				h.Set("Content-Type", "text/css; charset=utf-8")
			case "/mark.svg", "/devices.svg":
				h.Set("Content-Type", "image/svg+xml")
			default:
				http.NotFound(w, r)
				return
			}
			b, err := assets.ReadFile("web" + path)
			if err != nil {
				http.NotFound(w, r)
				return
			}
			w.Write(b)
			return
		}
		if r.Method != "POST" || r.Header.Get("Origin") != "http://"+host || r.Header.Get("Content-Type") != "application/json" || subtle.ConstantTimeCompare([]byte(r.Header.Get("X-WiView")), []byte(secret)) != 1 {
			http.Error(w, "Forbidden", 403)
			return
		}
		var in request
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		dec.DisallowUnknownFields()
		if dec.Decode(&in) != nil || dec.Decode(&struct{}{}) != io.EOF {
			http.Error(w, "Invalid request", 400)
			return
		}
		a.mu.Lock()
		a.last = time.Now()
		a.mu.Unlock()
		list, err := a.act(r.Context(), in)
		res := response{state: a.snapshot(), Devices: list}
		if err != nil {
			res.Error = err.Error()
		}
		h.Set("Content-Type", "application/json; charset=utf-8")
		json.NewEncoder(w).Encode(res)
	})
}

func main() {
	if runtime.GOOS != "windows" {
		notice("Windows 10 또는 11 x64에서 실행하세요.")
		return
	}
	ln, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		notice("WiView 설정 창을 열기 위한 로컬 포트를 사용할 수 없습니다.")
		return
	}
	host := ln.Addr().String()
	var key [32]byte
	rand.Read(key[:])
	secret := hex.EncodeToString(key[:])
	ctx, cancel := context.WithCancel(context.Background())
	a := newApp(ctx)
	srv := &http.Server{Handler: a.handler(host, secret), ReadTimeout: 6 * time.Second, ReadHeaderTimeout: 4 * time.Second, WriteTimeout: 40 * time.Second, IdleTimeout: 30 * time.Second, MaxHeaderBytes: 8192}
	finished := make(chan struct{})
	go func() { defer close(finished); srv.Serve(ln) }()
	runtime.LockOSThread()
	ok := openPanel("http://" + host + "/#" + secret)
	runtime.UnlockOSThread()
	if !ok {
		notice("설정 창을 열 수 없습니다. Windows에서 기본 웹 브라우저를 지정한 뒤 다시 실행하세요.")
	} else {
		a.initialize()
		ticker := time.NewTicker(5 * time.Second)
	loop:
		for {
			select {
			case <-finished:
				break loop
			case <-a.quit:
				break loop
			case <-ticker.C:
				if a.idle() {
					break loop
				}
			}
		}
		ticker.Stop()
	}
	cancel()
	stop, done := context.WithTimeout(context.Background(), 4*time.Second)
	defer done()
	if srv.Shutdown(stop) != nil {
		srv.Close()
	}
	a.close()
}
