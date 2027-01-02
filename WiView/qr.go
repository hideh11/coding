package main

import (
	"bufio"
	"errors"
	"io"
	"os/exec"
	"strings"
	"time"
)

var (
	errQRFormat = errors.New("QR 코드를 표시할 수 없습니다. 6자리 코드로 페어링해 주세요.")
	errQRPair   = errors.New("QR 페어링을 확인하지 못했습니다. 같은 Wi-Fi인지 확인하고 새 QR 또는 6자리 코드로 다시 시도하세요.")
)

// pairQR consumes both streams without capturing the credential in a log.
// The caller bounds the entire pairing session with exec.CommandContext.
func pairQR(cmd *exec.Cmd, show func([]string)) error {
	r, w := io.Pipe()
	defer r.Close()
	cmd.Stdout, cmd.Stderr = w, w
	cmd.WaitDelay = 2 * time.Second
	if err := cmd.Start(); err != nil {
		w.Close()
		return errors.New("QR 페어링 도구를 시작하지 못했습니다. 6자리 코드로 페어링해 주세요.")
	}
	done := make(chan error, 1)
	go func() {
		err := cmd.Wait()
		w.Close()
		done <- err
	}()

	// Older tools and consoles that buffer the output must not leave the
	// user waiting for a scan without a visible code.
	timer := time.AfterFunc(10*time.Second, func() { r.CloseWithError(errQRFormat) })
	defer timer.Stop()
	err := readPairQR(r, func(rows []string) {
		timer.Stop()
		show(rows)
	})
	if err != nil {
		r.Close()
		_ = cmd.Process.Kill()
	}
	if waitErr := <-done; err == nil && waitErr != nil {
		return errQRPair
	}
	return err
}

func readPairQR(r io.Reader, show func([]string)) error {
	scanner := bufio.NewScanner(r)
	scanner.Buffer(make([]byte, 4096), 4096)
	var rows []string
	var shown, paired bool
	const whiteOnBlack = "\x1b[97;40m"
	const reset = "\x1b[0m"
	for scanner.Scan() {
		line := strings.TrimRight(scanner.Text(), "\r")
		if shown {
			if strings.HasPrefix(strings.TrimSpace(line), "Successfully paired to ") {
				paired = true
			}
			continue
		}
		body, ok := strings.CutPrefix(line, whiteOnBlack)
		if !ok && len(rows) == 0 {
			if strings.Contains(line, "Waiting for device to scan QR") {
				return errQRFormat
			}
			continue
		}
		body, closed := strings.CutSuffix(body, reset)
		if !ok || !closed {
			return errQRFormat
		}
		// Each glyph contains two vertical modules. A filled glyph is
		// white on the terminal; the browser draws a black module for '1'.
		var top, bottom strings.Builder
		for _, glyph := range body {
			switch glyph {
			case '█':
				top.WriteByte('0')
				bottom.WriteByte('0')
			case '▀':
				top.WriteByte('0')
				bottom.WriteByte('1')
			case '▄':
				top.WriteByte('1')
				bottom.WriteByte('0')
			case ' ':
				top.WriteByte('1')
				bottom.WriteByte('1')
			default:
				return errQRFormat
			}
		}
		// A QR symbol has width 17 + 4 * version, plus two 4-module margins.
		width := top.Len()
		if width < 29 || width > 185 || width%4 != 1 || (len(rows) != 0 && width != len(rows[0])) {
			return errQRFormat
		}
		rows = append(rows, top.String())
		if len(rows) < width {
			rows = append(rows, bottom.String())
			continue
		}
		// The last half-glyph is padding outside the odd-sized square.
		if !validQRFrame(rows) {
			return errQRFormat
		}
		show(rows)
		rows = nil
		shown = true
	}
	if !shown {
		return errQRFormat
	}
	if !paired || scanner.Err() != nil {
		return errQRPair
	}
	return nil
}

// The caller already checked that the grid is square. Verify the quiet
// zone and finder patterns before presenting any output as a scannable code.
func validQRFrame(rows []string) bool {
	n := len(rows)
	for y, row := range rows {
		for x := range row {
			if (x < 4 || x >= n-4 || y < 4 || y >= n-4) && row[x] != '0' {
				return false
			}
		}
	}
	finder := [...]string{"1111111", "1000001", "1011101", "1011101", "1011101", "1000001", "1111111"}
	for i, pattern := range finder {
		if rows[4+i][4:11] != pattern || rows[4+i][n-11:n-4] != pattern || rows[n-11+i][4:11] != pattern {
			return false
		}
	}
	return true
}
