//go:build !windows

package main

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"runtime"
	"strings"
)

func pickFolder() (string, error) {
	return pickInput("폴더", "--directory", "--title=MoriJSON • JSON 파일이 있는 폴더 선택 (폴더만 표시됩니다)")
}

func pickJSON() (string, error) {
	return pickInput("JSON 파일", "--file-filter=JSON | *.json *.JSON *.Json", "--title=MoriJSON • JSON 파일 선택")
}

func pickInput(label string, args ...string) (string, error) {
	if runtime.GOOS == "linux" {
		if bin, err := exec.LookPath("zenity"); err == nil {
			b, err := exec.Command(bin, append([]string{"--file-selection"}, args...)...).Output()
			if err == nil {
				return strings.TrimSuffix(string(b), "\n"), nil
			}
			if e, ok := err.(*exec.ExitError); ok && e.ExitCode() == 1 {
				return "", nil
			}
		}
	}
	return "", errors.New(label + "의 전체 경로를 직접 입력하세요.")
}
func openItem(path string) error {
	name := "xdg-open"
	if runtime.GOOS == "darwin" {
		name = "open"
	}
	cmd := exec.Command(name, path)
	if err := cmd.Start(); err != nil {
		return err
	}
	go cmd.Wait()
	return nil
}
func showError(message string) { fmt.Fprintln(os.Stderr, message) }
