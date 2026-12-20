package main

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"unsafe"
)

// kernel32 is a Windows KnownDLL. Restrict all other lookups, including their
// dependencies, to System32 even if the executable is in a writable directory.
var loadLibraryExW = syscall.NewLazyDLL("kernel32.dll").NewProc("LoadLibraryExW")

func systemDLL(name string) (*syscall.DLL, error) {
	const loadLibrarySearchSystem32 = 0x800
	p, err := syscall.UTF16PtrFromString(name)
	if err != nil {
		return nil, err
	}
	h, _, err := loadLibraryExW.Call(uintptr(unsafe.Pointer(p)), 0, loadLibrarySearchSystem32)
	if h == 0 {
		return nil, err
	}
	return &syscall.DLL{Handle: syscall.Handle(h), Name: name}, nil
}

func comFailure(hr uintptr) error {
	return fmt.Errorf("Windows 작업을 처리하지 못했습니다 (0x%08X).", uint32(hr))
}

// The caller keeps the current OS thread locked until cleanup has returned.
func startSTA() (*syscall.DLL, func(), error) {
	ole, err := systemDLL("ole32.dll")
	if err != nil {
		return nil, nil, err
	}
	const coinitApartmentThreaded = 2
	hr, _, _ := ole.MustFindProc("CoInitializeEx").Call(0, coinitApartmentThreaded)
	if int32(hr) < 0 {
		ole.Release()
		return nil, nil, comFailure(hr)
	}
	return ole, func() {
		// Both S_OK and S_FALSE require a matching CoUninitialize.
		ole.MustFindProc("CoUninitialize").Call()
		ole.Release()
	}, nil
}

func pickFolder() (string, error) { return pickWindowsInput(true) }
func pickJSON() (string, error)   { return pickWindowsInput(false) }

func pickWindowsInput(folder bool) (string, error) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	ole, cleanup, err := startSTA()
	if err != nil {
		return "", err
	}
	defer cleanup()

	// Zero-based ABI slots from ShObjIdl_core.h, including inherited methods.
	type fileOpenDialog struct{ vtable *[29]uintptr }
	type shellItem struct{ vtable *[8]uintptr }
	const (
		release            = 2
		show               = 3
		setFileTypes       = 4
		setOptions         = 9
		getOptions         = 10
		setTitle           = 17
		getResult          = 20
		getDisplayName     = 5
		clsctxInprocServer = 1
		fosNoChangeDir     = 0x8
		fosPickFolders     = 0x20
		fosForceFileSystem = 0x40
		fosAllowMulti      = 0x200
		fosPathMustExist   = 0x800
		fosFileMustExist   = 0x1000
		fosDontAddToRecent = 0x2000000
		sigdnFileSysPath   = 0x80058000
		cancelled          = 0x800704c7
	)
	clsid := syscall.GUID{Data1: 0xdc1c5a9c, Data2: 0xe88a, Data3: 0x4dde, Data4: [8]byte{0xa5, 0xa1, 0x60, 0xf8, 0x2a, 0x20, 0xae, 0xf7}}
	iid := syscall.GUID{Data1: 0xd57c7288, Data2: 0xd4ad, Data3: 0x4768, Data4: [8]byte{0xbe, 0x02, 0x9d, 0x96, 0x95, 0x32, 0xd9, 0x60}}
	var dialog *fileOpenDialog
	hr, _, _ := ole.MustFindProc("CoCreateInstance").Call(
		uintptr(unsafe.Pointer(&clsid)), 0, clsctxInprocServer,
		uintptr(unsafe.Pointer(&iid)), uintptr(unsafe.Pointer(&dialog)))
	if int32(hr) < 0 || dialog == nil {
		return "", comFailure(hr)
	}
	d := uintptr(unsafe.Pointer(dialog)) // COM-owned, not Go heap memory.
	defer syscall.SyscallN(dialog.vtable[release], d)

	var options uint32
	hr, _, _ = syscall.SyscallN(dialog.vtable[getOptions], d, uintptr(unsafe.Pointer(&options)))
	if int32(hr) < 0 {
		return "", comFailure(hr)
	}
	options |= fosNoChangeDir | fosForceFileSystem | fosPathMustExist | fosDontAddToRecent
	options &^= fosAllowMulti
	caption := "MoriJSON • JSON 파일 선택"
	if folder {
		options |= fosPickFolders
		caption = "MoriJSON • JSON 파일이 있는 폴더 선택 (폴더만 표시됩니다)"
	} else {
		options &^= fosPickFolders
		options |= fosFileMustExist
	}
	hr, _, _ = syscall.SyscallN(dialog.vtable[setOptions], d, uintptr(options))
	if int32(hr) < 0 {
		return "", comFailure(hr)
	}
	// COMDLG_FILTERSPEC comprises two LPCWSTR pointers. SetFileTypes and
	// FOS_PICKFOLDERS cannot be used in the same dialog.
	var filter struct{ name, pattern *uint16 }
	if !folder {
		filter.name, _ = syscall.UTF16PtrFromString("JSON 파일 (*.json)")
		filter.pattern, _ = syscall.UTF16PtrFromString("*.json")
		hr, _, _ = syscall.SyscallN(dialog.vtable[setFileTypes], d, 1, uintptr(unsafe.Pointer(&filter)))
		if int32(hr) < 0 {
			return "", comFailure(hr)
		}
	}
	title, _ := syscall.UTF16PtrFromString(caption)
	hr, _, _ = syscall.SyscallN(dialog.vtable[setTitle], d, uintptr(unsafe.Pointer(title)))
	if int32(hr) < 0 {
		return "", comFailure(hr)
	}
	hr, _, _ = syscall.SyscallN(dialog.vtable[show], d, 0)
	runtime.KeepAlive(filter)
	if uint32(hr) == cancelled {
		return "", nil
	}
	if int32(hr) < 0 {
		return "", comFailure(hr)
	}
	var item *shellItem
	hr, _, _ = syscall.SyscallN(dialog.vtable[getResult], d, uintptr(unsafe.Pointer(&item)))
	if int32(hr) < 0 || item == nil {
		return "", comFailure(hr)
	}
	s := uintptr(unsafe.Pointer(item))
	defer syscall.SyscallN(item.vtable[release], s)
	var path *uint16
	hr, _, _ = syscall.SyscallN(item.vtable[getDisplayName], s, sigdnFileSysPath, uintptr(unsafe.Pointer(&path)))
	if int32(hr) < 0 || path == nil {
		return "", comFailure(hr)
	}
	defer ole.MustFindProc("CoTaskMemFree").Call(uintptr(unsafe.Pointer(path)))
	n, _, _ := syscall.NewLazyDLL("kernel32.dll").NewProc("lstrlenW").Call(uintptr(unsafe.Pointer(path)))
	selected := syscall.UTF16ToString(unsafe.Slice(path, int(n)))
	if !folder && !strings.EqualFold(filepath.Ext(selected), ".json") {
		return "", errors.New("확장자가 .json인 파일을 선택하세요.")
	}
	return selected, nil
}

func openItem(path string) error {
	if filepath.IsAbs(path) {
		info, err := os.Lstat(path)
		if err != nil || !info.IsDir() || info.Mode()&os.ModeSymlink != 0 {
			return errors.New("결과 폴더를 찾을 수 없습니다.")
		}
	} else {
		u, err := url.Parse(path)
		if err != nil || u.Scheme != "http" || u.Hostname() != "127.0.0.1" || u.Port() == "" || u.User != nil {
			return errors.New("프로그램 주소가 올바르지 않습니다.")
		}
	}
	target, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return err
	}
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	_, cleanup, err := startSTA()
	if err != nil {
		return err
	}
	defer cleanup()
	shell, err := systemDLL("shell32.dll")
	if err != nil {
		return err
	}
	defer shell.Release()
	verb, _ := syscall.UTF16PtrFromString("open")
	// Pass the target as lpFile with no command-line arguments.
	ret, _, _ := shell.MustFindProc("ShellExecuteW").Call(0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(target)), 0, 0, 1)
	if int(ret) <= 32 {
		return fmt.Errorf("Windows에서 열지 못했습니다 (오류 %d).", ret)
	}
	return nil
}

func showError(message string) {
	user, err := systemDLL("user32.dll")
	if err != nil {
		return
	}
	defer user.Release()
	body, err := syscall.UTF16PtrFromString(message)
	if err != nil {
		body, _ = syscall.UTF16PtrFromString("프로그램을 실행하지 못했습니다.")
	}
	title, _ := syscall.UTF16PtrFromString("MoriJSON")
	const mbIconErrorAndSetForeground = 0x10 | 0x10000
	user.MustFindProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(body)), uintptr(unsafe.Pointer(title)), mbIconErrorAndSetForeground)
}
