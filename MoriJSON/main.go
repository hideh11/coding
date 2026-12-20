package main

import (
	"context"
	"crypto/rand"
	"embed"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"time"
)

//go:embed ui
var files embed.FS

type view struct {
	Progress
	Phase, Message, Root, ID, Report string
	Options                          Options
}
type app struct {
	mu       sync.Mutex
	state    view
	work     *plan
	rows     []scanEntry
	bridge   *localBridge
	cancel   context.CancelFunc
	last     time.Time
	picking  bool
	shutdown chan struct{}
}
type command struct {
	Action, Root, ID, Key string
	Options               Options
	Ticket                string
	Results               []string
	Failed                bool
}

func newApp() *app {
	return &app{state: view{Phase: "idle"}, last: time.Now(), shutdown: make(chan struct{}, 1)}
}
func (a *app) progress(p Progress) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.state.Progress = p
}
func (a *app) worker(ctx context.Context, c command, fn translateFunc, work *plan) {
	var p Progress
	var err error
	if c.Action == "scan" {
		work, err = scanFolder(ctx, c.Root, c.Options, a.progress)
		p = work.scan
	} else {
		p, err = work.apply(ctx, fn, a.progress)
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	a.cancel()
	a.cancel = nil
	a.bridge = nil
	a.last = time.Now()
	a.state.Progress = p
	switch {
	case errors.Is(err, context.Canceled):
		a.state.Phase = "cancelled"
		a.state.Message = "작업을 중지했습니다."
	case err != nil:
		a.state.Phase = "error"
		a.state.Message = err.Error()
	case c.Action == "scan":
		a.work = work
		a.state.Root = work.source
		a.state.Report = rand.Text()
		a.rows = work.rows
		a.state.Phase = "ready"
		if p.Unique > 0 {
			a.state.ID = rand.Text()
		}
	case p.Untranslated > 0:
		// Keep the successful cache and allow a new pass for failures only.
		a.state.Phase = "partial"
		a.state.ID = rand.Text()
	default:
		a.state.Phase = "done"
		a.state.ID = ""
		a.work = nil
	}
}
func (a *app) handle(c command) (any, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.last = time.Now()
	switch c.Action {
	case "status":
	case "files":
		if c.ID == "" || c.ID != a.state.Report {
			return nil, errors.New("검사한 폴더가 바뀌었습니다. 다시 검사하세요.")
		}
		return a.rows, nil
	case "next", "reply":
		if a.bridge == nil || c.ID == "" || c.ID != a.state.ID {
			return map[string]bool{"Closed": true}, nil
		}
		if c.Action == "reply" {
			if err := a.bridge.reply(c.Ticket, c.Results, c.Failed); err != nil {
				return nil, err
			}
			return map[string]bool{"Sent": true}, nil
		}
		ticket, texts := a.bridge.poll()
		return map[string]any{"Ticket": ticket, "Texts": texts}, nil
	case "pick", "pickFile":
		if a.picking || a.cancel != nil {
			return nil, errors.New("열려 있는 창에서 폴더를 선택하거나 현재 작업을 마치세요.")
		}
		a.picking = true
		a.mu.Unlock()
		selectPath := pickFolder
		if c.Action == "pickFile" {
			selectPath = pickJSON
		}
		path, err := selectPath()
		a.mu.Lock()
		a.picking = false
		a.last = time.Now()
		if err != nil {
			return nil, err
		}
		return map[string]string{"Path": path}, nil
	case "open":
		path := a.state.Output
		if path == "" {
			return nil, errors.New("아직 결과 폴더가 없습니다.")
		}
		info, e := os.Lstat(path)
		if e != nil || !info.IsDir() || !allowedItem(path, info.Mode()) || openItem(path) != nil {
			return nil, errors.New("결과 폴더를 열 수 없습니다. 표시된 경로를 확인하세요.")
		}
	case "scan", "start":
		if a.cancel != nil || a.picking {
			return nil, errors.New("진행 중인 작업을 먼저 마치세요.")
		}
		var fn translateFunc
		if c.Action == "scan" {
			if c.Options.Engine != "web" && c.Options.Engine != "cloud" && c.Options.Engine != "local" {
				return nil, errors.New("번역 방식을 확인하세요.")
			}
			a.work = nil
			a.rows = nil
			a.state = view{Phase: "scan", Root: c.Root, Options: c.Options}
		} else {
			if a.work == nil || c.ID == "" || c.ID != a.state.ID {
				return nil, errors.New("폴더를 다시 검사하세요.")
			}
			if a.work.opts.Engine == "local" {
				a.bridge = newLocalBridge()
				fn = a.bridge.translate
			} else {
				var err error
				fn, err = newProvider(a.work.opts.Engine, c.Key)
				if err != nil {
					return nil, err
				}
			}
			a.state.Progress = a.work.startProgress()
			a.state.Phase = "translate"
			a.state.Message = ""
		}
		c.Key = ""
		ctx, cancel := context.WithCancel(context.Background())
		a.cancel = cancel
		go a.worker(ctx, c, fn, a.work)
	case "cancel":
		if a.cancel != nil {
			a.cancel()
		}
	case "quit":
		if a.cancel != nil {
			return nil, errors.New("작업을 중지한 후 종료하세요.")
		}
		select {
		case a.shutdown <- struct{}{}:
		default:
		}
	default:
		return nil, errors.New("지원하지 않는 요청입니다.")
	}
	return a.state, nil
}

func (a *app) handler(host, token string) http.Handler {
	sub, _ := fs.Sub(files, "ui")
	assets := http.FileServer(http.FS(sub))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Cache-Control", "no-store")
		if r.Host != host {
			http.Error(w, "잘못된 주소입니다.", 403)
			return
		}
		if r.URL.Path != "/api" {
			if r.Method != http.MethodGet || (r.URL.Path != "/" && r.URL.Path != "/style.css" && r.URL.Path != "/ui.js" && r.URL.Path != "/mori.svg") {
				http.NotFound(w, r)
				return
			}
			// Use explicit MIME types even when Windows file associations are customized.
			switch r.URL.Path {
			case "/ui.js":
				w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
			case "/style.css":
				w.Header().Set("Content-Type", "text/css; charset=utf-8")
			case "/mori.svg":
				w.Header().Set("Content-Type", "image/svg+xml")
			case "/":
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
			}
			assets.ServeHTTP(w, r)
			return
		}
		if r.Method != "POST" || r.Header.Get("Origin") != "http://"+host || r.Header.Get("Authorization") != "Bearer "+token || !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			http.Error(w, "프로그램을 다시 실행해 주세요.", 403)
			return
		}
		var c command
		// Eight 8192-byte results, including JSON string escaping and
		// command metadata, can exceed the ordinary command limit.
		body, e := io.ReadAll(http.MaxBytesReader(w, r.Body, 192*1024))
		if e != nil || json.Unmarshal(body, &c) != nil || (len(body) > 64*1024 && c.Action != "reply") {
			http.Error(w, "입력값이 올바르지 않거나 너무 깁니다.", 400)
			return
		}
		result, e := a.handle(c)
		if e != nil {
			http.Error(w, e.Error(), 400)
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		json.NewEncoder(w).Encode(result)
	})
}
func serve() error {
	manual := flag.Bool("no-open", false, "Print the local session URL instead of opening a browser")
	flag.Parse()
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return errors.New("로컬 연결을 열 수 없습니다. PC 설정을 확인해 주세요.")
	}
	defer listener.Close()
	host, token := listener.Addr().String(), rand.Text()
	url := "http://" + host + "/#" + token
	a := newApp()
	server := &http.Server{Handler: a.handler(host, token), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16384, ErrorLog: log.New(io.Discard, "", 0)}
	failed := make(chan error, 1)
	go func() { failed <- server.Serve(listener) }()
	if *manual {
		fmt.Println(url)
	} else if openItem(url) != nil {
		showError("기본 브라우저를 열 수 없습니다. 브라우저 주소창에 아래 주소를 입력하세요.\n\n" + url)
	}
	interrupts := make(chan os.Signal, 1)
	signal.Notify(interrupts, os.Interrupt)
	defer signal.Stop(interrupts)
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
loop:
	for {
		select {
		case <-ticker.C:
			a.mu.Lock()
			expired := !a.picking && a.cancel == nil && time.Since(a.last) > 3*time.Minute
			a.mu.Unlock()
			if expired {
				break loop
			}
		case <-a.shutdown:
			break loop
		case <-interrupts:
			break loop
		case <-failed:
			return errors.New("로컬 연결이 종료되었습니다. 프로그램을 다시 실행하세요.")
		}
	}
	a.mu.Lock()
	if a.cancel != nil {
		a.cancel()
	}
	a.mu.Unlock()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	server.Shutdown(ctx)
	return nil
}
func main() {
	if err := serve(); err != nil {
		showError(err.Error())
		os.Exit(1)
	}
}
