package main

import (
	"context"
	"errors"
	"os/exec"
	"strings"
	"sync"
	"time"
)

type state struct {
	Ready    bool     `json:"ready"`
	Progress int      `json:"progress"`
	Phase    string   `json:"phase"`
	Problem  string   `json:"problem"`
	Playing  string   `json:"playing"`
	Notice   string   `json:"notice"`
	QR       []string `json:"qr"`
	Scanning bool     `json:"scanning"`
	QRError  string   `json:"qrError"`
	Paired   int      `json:"paired"`
}
type request struct {
	Action  string   `json:"action"`
	Address string   `json:"address"`
	Code    string   `json:"code"`
	Serial  string   `json:"serial"`
	Options settings `json:"options"`
}
type response struct {
	state
	Devices []phone `json:"devices,omitempty"`
	Error   string  `json:"error,omitempty"`
}

type app struct {
	mu       sync.Mutex
	op       sync.Mutex
	ctx      context.Context
	install  func(context.Context, progressFunc) (*engine, error)
	quit     chan struct{}
	last     time.Time
	setup    bool
	engine   *engine
	state    state
	active   *mirror
	qrCancel context.CancelFunc
	qrDone   chan struct{}
	wg       sync.WaitGroup
}

func newApp(ctx context.Context) *app {
	return &app{ctx: ctx, install: prepare, last: time.Now(), quit: make(chan struct{}, 1)}
}

func (a *app) initialize() {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.setup || a.engine != nil {
		return
	}
	a.setup = true
	a.state = state{Phase: "실행 도구 준비 중"}
	a.wg.Add(1)
	go func() {
		defer a.wg.Done()
		e, err := a.install(a.ctx, func(phase string, p int) { a.mu.Lock(); a.state.Phase = phase; a.state.Progress = p; a.mu.Unlock() })
		a.mu.Lock()
		defer a.mu.Unlock()
		a.setup = false
		if err != nil {
			a.state.Problem = err.Error()
			return
		}
		a.engine = e
		a.state = state{Ready: true}
	}()
}

func (a *app) snapshot() state {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.state
}

func (a *app) idle() bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.active == nil && time.Since(a.last) > 150*time.Second
}

func (a *app) startQR(e *engine) {
	ctx, cancel := context.WithTimeout(a.ctx, 90*time.Second)
	done := make(chan struct{})
	a.mu.Lock()
	a.qrCancel = cancel
	a.qrDone = done
	a.state.QRError = ""
	a.state.Scanning = true
	a.mu.Unlock()
	a.wg.Add(1)
	go func() {
		defer a.wg.Done()
		defer close(done)
		defer cancel()
		cmd := e.command(ctx, "adb.exe", "pair", "--qr")
		err := pairQR(cmd, func(rows []string) {
			a.mu.Lock()
			a.state.QR = rows
			a.mu.Unlock()
		})
		a.mu.Lock()
		defer a.mu.Unlock()
		a.state.Scanning = false
		a.state.QR = nil
		a.qrCancel = nil
		switch {
		case errors.Is(ctx.Err(), context.Canceled):
		case errors.Is(ctx.Err(), context.DeadlineExceeded):
			a.state.QRError = "QR 코드가 만료되었습니다. 새 코드를 만들어 주세요."
		case err != nil:
			a.state.QRError = err.Error()
		default:
			a.state.Paired++
		}
	}()
}
func (a *app) cancelQR() {
	a.mu.Lock()
	cancel, done := a.qrCancel, a.qrDone
	a.mu.Unlock()
	if cancel != nil {
		cancel()
		<-done
	}
}

func (a *app) begin(cmd *exec.Cmd, serial string) error {
	if err := cmd.Start(); err != nil {
		return errors.New("미러링 창을 열지 못했습니다. 실행 파일 차단 여부를 확인하세요.")
	}
	m := &mirror{cmd: cmd, serial: serial, done: make(chan struct{})}
	a.mu.Lock()
	a.state.Notice = ""
	a.active = m
	a.state.Playing = serial
	a.mu.Unlock()
	a.wg.Add(1)
	go func() {
		defer a.wg.Done()
		defer close(m.done)
		err := cmd.Wait()
		a.mu.Lock()
		defer a.mu.Unlock()
		a.active = nil
		a.state.Playing = ""
		a.last = time.Now()
		if err != nil && !m.stopped {
			a.state.Notice = "미러링 창이 닫혔습니다. 무선 연결을 확인하고 기본 입력과 가벼운 화질로 다시 시도해 보세요."
			if cmd.ProcessState != nil && cmd.ProcessState.ExitCode() == 2 {
				a.state.Notice = "휴대폰 연결이 끊겼습니다. 무선 디버깅과 Wi-Fi를 확인하고 다시 연결하세요."
			}
		}
	}()
	return nil
}

func (a *app) stop() {
	a.mu.Lock()
	m := a.active
	if m != nil {
		m.stopped = true
	}
	a.mu.Unlock()
	if m != nil {
		m.stop()
	}
}

// All mutating requests are serialized. A status poll never waits for a network operation.
func (a *app) act(ctx context.Context, in request) ([]phone, error) {
	if in.Action == "status" {
		return nil, nil
	}
	if !a.op.TryLock() {
		return nil, errors.New("다른 작업이 진행 중입니다. 잠시 후 다시 시도하세요.")
	}
	defer a.op.Unlock()
	switch in.Action {
	case "quit":
		select {
		case a.quit <- struct{}{}:
		default:
		}
		return nil, nil
	case "retry":
		a.initialize()
		return nil, nil
	case "stop":
		a.stop()
		return nil, nil
	case "cancelQR":
		a.cancelQR()
		return nil, nil
	}
	s := a.snapshot()
	if !s.Ready {
		return nil, errors.New("연결 도구가 준비될 때까지 기다려 주세요.")
	}
	e := a.engine
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	if in.Action == "list" {
		return listPhones(ctx, e.adb)
	}
	if s.Playing != "" {
		return nil, errors.New("먼저 현재 미러링을 종료하세요.")
	}
	if s.Scanning {
		return nil, errors.New("QR 코드 등록을 먼저 마치거나 취소하세요.")
	}
	address := strings.TrimSpace(in.Address)
	switch in.Action {
	case "qr":
		a.startQR(e)
		return nil, nil
	case "pair":
		if err := pairPhone(ctx, e.adb, address, strings.TrimSpace(in.Code)); err != nil {
			return nil, err
		}
		a.mu.Lock()
		a.state.Paired++
		a.mu.Unlock()
		return nil, nil
	case "start", "disconnect":
		serial := in.Serial
		if in.Action == "start" && serial == "" {
			if _, err := mirrorArgs(address, in.Options); err != nil {
				if !localAddress(address) {
					return nil, errors.New("무선 디버깅 기본 화면의 사설 IPv4 주소와 포트를 입력하세요.")
				}
				return nil, err
			}
			var err error
			serial, err = connectPhone(ctx, e.adb, address)
			if err != nil {
				return nil, err
			}
		}
		devices, err := listPhones(ctx, e.adb)
		if err != nil {
			return nil, err
		}
		found := false
		for _, p := range devices {
			if p.Serial == serial {
				found = true
				break
			}
		}
		if !found {
			return nil, errors.New("해당 휴대폰이 목록에 없습니다. 새로고침 후 연결된 기기를 다시 선택하세요.")
		}
		if in.Action == "disconnect" {
			return nil, disconnectPhone(ctx, e.adb, serial)
		}
		args, err := mirrorArgs(serial, in.Options)
		if err != nil {
			return nil, err
		}
		return nil, a.begin(e.command(context.Background(), "scrcpy.exe", args...), serial)
	default:
		return nil, errors.New("지원하지 않는 작업입니다.")
	}
}

func (a *app) close() {
	a.op.Lock()
	defer a.op.Unlock()
	a.cancelQR()
	a.stop()
	a.wg.Wait()
	if a.engine != nil {
		a.engine.close()
	}
}
