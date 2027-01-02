package main

import (
	"context"
	"fmt"
	"io"
	"os"
	"os/exec"
	"reflect"
	"strings"
	"testing"
	"time"
)

// Build only finder squares and arbitrary test pixels. No real QR payload
// or pairing credentials are needed in the tests.
func syntheticQRFrame(n int) []string {
	rows := make([]string, n)
	for y := range rows {
		line := []byte(strings.Repeat("0", n))
		for x := 4; x < n-4; x++ {
			for _, pos := range [][2]int{{4, 4}, {n - 11, 4}, {4, n - 11}} {
				dx, dy := x-pos[0], y-pos[1]
				if dx >= 0 && dx < 7 && dy >= 0 && dy < 7 &&
					(dx == 0 || dy == 0 || dx == 6 || dy == 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4)) {
					line[x] = '1'
				}
			}
		}
		if y == 12 || y == 13 {
			line[12], line[14+y%2] = '1', '1'
		}
		rows[y] = string(line)
	}
	return rows
}

func testQRConsole(rows []string) string {
	var out strings.Builder
	out.WriteString("Scan QR code to pair device\r\n\r\n")
	for y := 0; y < len(rows); y += 2 {
		out.WriteString("\x1b[97;40m")
		for x := range rows[y] {
			idx := 2 * (rows[y][x] - '0')
			if y+1 >= len(rows) || rows[y+1][x] == '1' {
				idx++
			}
			out.WriteRune([...]rune{'█', '▀', '▄', ' '}[idx])
		}
		out.WriteString("\x1b[0m\r\n")
	}
	out.WriteString("\r\nWaiting for device to scan QR code...\r\n")
	return out.String()
}

func TestQRGridAndStatus(t *testing.T) {
	for _, n := range []int{29, 37, 185} {
		want := syntheticQRFrame(n)
		console := testQRConsole(want)
		for _, end := range []string{"", "Failed: Successfully paired but server error", "Successfully paired to example"} {
			calls := 0
			err := readPairQR(strings.NewReader(console+end), func(got []string) {
				calls++
				if !reflect.DeepEqual(got, want) {
					t.Errorf("incorrect %dx%d frame", n, n)
				}
			})
			if calls != 1 || (err == nil) != strings.HasPrefix(end, "Successfully") {
				t.Errorf("unexpected scan result: %d calls, %v", calls, err)
			}
		}
	}
}

func TestQRRejectMalformed(t *testing.T) {
	frame := syntheticQRFrame(37)
	console := testQRConsole(frame)
	badFinder := syntheticQRFrame(37)
	badFinder[4] = strings.Repeat("0", 37)
	for _, broken := range []string{
		"", console[:len(console)/2], testQRConsole(syntheticQRFrame(35)),
		testQRConsole(badFinder), strings.Replace(console, "█", " ", 1),
		strings.Replace(console, "▄", "", 1), strings.Replace(console, "█", "?", 1),
		strings.ReplaceAll(console, "\x1b[97;40m", ""), strings.Repeat("x", 5000),
	} {
		err := readPairQR(strings.NewReader(broken), func([]string) { t.Error("malformed frame shown") })
		if err != errQRFormat {
			t.Errorf("expected safe format error, got %v", err)
		}
	}
}

// Test subprocess. Wait for the parent callback to respond before exiting
// so the test cannot pass if the parser buffers the whole command output.
func TestQRCommandHelper(t *testing.T) {
	if os.Getenv("WIVIEW_QR_TEST_CHILD") != "yes" {
		return
	}
	mode := os.Args[len(os.Args)-1]
	if mode == "malformed" {
		fmt.Fprintln(os.Stdout, "\x1b[97;40mbad\x1b[0m")
	} else {
		fmt.Fprint(os.Stderr, testQRConsole(syntheticQRFrame(37)))
	}
	if _, err := io.ReadFull(os.Stdin, make([]byte, 1)); err != nil {
		os.Exit(2)
	}
	fmt.Fprintln(os.Stdout, "Successfully paired to example")
	if mode == "exit-error" {
		os.Exit(1)
	}
	os.Exit(0)
}

func TestQRCommandLifecycle(t *testing.T) {
	for _, mode := range []string{"success", "malformed", "cancel", "exit-error"} {
		t.Run(mode, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
			defer cancel()
			cmd := exec.CommandContext(ctx, os.Args[0], "-test.run=^TestQRCommandHelper$", "--", mode)
			cmd.Env = append(os.Environ(), "WIVIEW_QR_TEST_CHILD=yes")
			in, err := cmd.StdinPipe()
			if err != nil {
				t.Fatal(err)
			}
			defer in.Close()
			shown := false
			err = pairQR(cmd, func([]string) {
				shown = true
				if mode == "cancel" {
					cancel()
				} else if _, err := in.Write([]byte{1}); err != nil {
					t.Error(err)
				}
			})
			if shown != (mode != "malformed") || (err == nil) != (mode == "success") ||
				cmd.ProcessState == nil || ctx.Err() == context.DeadlineExceeded {
				t.Fatalf("shown=%v, result=%v, process=%v", shown, err, cmd.ProcessState)
			}
		})
	}
}
