package main

import (
	"os"
	"os/exec"
	"syscall"
	"unsafe"
)

var (
	user32       = syscall.NewLazyDLL("user32.dll")
	shellExecute = syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW")
	msgBox       = user32.NewProc("MessageBoxW")
	enumerate    = user32.NewProc("EnumWindows")
	windowPID    = user32.NewProc("GetWindowThreadProcessId")
	post         = user32.NewProc("PostMessageW")
	closeProc    = syscall.NewCallback(func(hwnd, pid uintptr) uintptr {
		var owner uint32
		windowPID.Call(hwnd, uintptr(unsafe.Pointer(&owner)))
		if uintptr(owner) == pid {
			post.Call(hwnd, 0x10, 0, 0)
		} // WM_CLOSE
		return 1
	})
)

func configureProcess(c *exec.Cmd) {
	// CREATE_NO_WINDOW suppresses the console only, preserving SDL's normal window.
	c.SysProcAttr = &syscall.SysProcAttr{CreationFlags: 0x08000000}
}
func requestClose(p *os.Process) { enumerate.Call(closeProc, uintptr(p.Pid)) }
func openPanel(url string) bool {
	verb, _ := syscall.UTF16PtrFromString("open")
	target, _ := syscall.UTF16PtrFromString(url)
	n, _, _ := shellExecute.Call(0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(target)), 0, 0, 1)
	return n > 32
}
func notice(message string) {
	title, _ := syscall.UTF16PtrFromString("WiView")
	s, _ := syscall.UTF16PtrFromString(message)
	msgBox.Call(0, uintptr(unsafe.Pointer(s)), uintptr(unsafe.Pointer(title)), 0x10)
}
