package main

import (
	"context"
	"errors"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

// A fresh ADB server port prevents shutdown from killing a user's normal ADB server.
type engine struct {
	dir string
	env []string
	adb adbFunc
}

func newEngine(dir string) (*engine, error) {
	ln, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return nil, errors.New("이 PC에서 ADB용 로컬 포트를 열지 못했습니다.")
	}
	port := strings.Split(ln.Addr().String(), ":")[1]
	ln.Close()
	env := []string{}
	for _, v := range os.Environ() {
		k, _, _ := strings.Cut(v, "=")
		switch strings.ToUpper(k) {
		case "ANDROID_ADB_SERVER_PORT", "ANDROID_ADB_SERVER_ADDRESS", "ADB_SERVER_SOCKET", "ADB", "ANDROID_SERIAL", "ADB_TRACE", "ADB_MDNS", "ADB_MDNS_AUTO_CONNECT", "SCRCPY_SERVER_PATH", "SCRCPY_ICON_DIR", "ADB_VENDOR_KEYS":
			continue
		}
		env = append(env, v)
	}
	env = append(env, "ANDROID_ADB_SERVER_PORT="+port, "ADB_MDNS=1", "ADB="+filepath.Join(dir, "adb.exe"), "SCRCPY_SERVER_PATH="+filepath.Join(dir, "scrcpy-server"), "SCRCPY_ICON_DIR="+dir)
	e := &engine{dir: dir, env: env}
	e.adb = func(ctx context.Context, input string, args ...string) (string, error) {
		c := e.command(ctx, "adb.exe", args...)
		if input != "" {
			c.Stdin = strings.NewReader(input)
		}
		b, err := c.CombinedOutput()
		return string(b), err
	}
	return e, nil
}

func (e *engine) command(ctx context.Context, exe string, args ...string) *exec.Cmd {
	cmd := exec.CommandContext(ctx, filepath.Join(e.dir, exe), args...)
	cmd.Dir = e.dir
	cmd.Env = e.env
	cmd.WaitDelay = 2 * time.Second
	configureProcess(cmd)
	return cmd
}

func (e *engine) close() {
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	e.adb(ctx, "", "kill-server")
	for i := 0; i < 8; i++ {
		if os.RemoveAll(e.dir) == nil {
			return
		}
		time.Sleep(250 * time.Millisecond)
	}
}

type settings struct {
	Quality string `json:"quality"`
	Input   string `json:"input"`
	Audio   bool   `json:"audio"`
	Top     bool   `json:"top"`
}

func mirrorArgs(serial string, opt settings) ([]string, error) {
	if !validSerial(serial) {
		return nil, errors.New("무선으로 연결된 휴대폰을 선택하세요.")
	}
	args := []string{"--serial=" + serial, "--window-title=WiView | Android", "--no-clipboard-autosync", "--pause-on-exit=false"}
	switch opt.Quality {
	case "light":
		args = append(args, "--max-size=1024", "--max-fps=30", "--video-bit-rate=3M")
	case "balanced":
		args = append(args, "--max-size=1600", "--max-fps=60", "--video-bit-rate=6M")
	case "sharp":
		args = append(args, "--max-size=2400", "--max-fps=60", "--video-bit-rate=12M")
	default:
		return nil, errors.New("화질을 선택하세요.")
	}
	switch opt.Input {
	case "view":
		args = append(args, "--no-control")
	case "sdk": // scrcpy defaults to Android SDK mouse and keyboard.
	case "uhid":
		args = append(args, "--keyboard=uhid")
	default:
		return nil, errors.New("조작 방식을 선택하세요.")
	}
	if !opt.Audio {
		args = append(args, "--no-audio")
	}
	if opt.Top {
		args = append(args, "--always-on-top")
	}
	return args, nil
}

type mirror struct {
	cmd     *exec.Cmd
	serial  string
	done    chan struct{}
	stopped bool
}

// Prefer a regular window close so scrcpy can clean up its temporary server.
func (m *mirror) stop() {
	requestClose(m.cmd.Process)
	select {
	case <-m.done:
	case <-time.After(3200 * time.Millisecond):
		m.cmd.Process.Kill()
		<-m.done
	}
}
