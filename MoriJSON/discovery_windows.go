package main

import (
	"path/filepath"
	"strings"
	"syscall"
)

// Go can mark Windows cloud placeholders as ModeIrregular. FindFirstFileW
// reports the tag of the entry itself without opening its content. This is
// a classification only. All actual reads remain confined to os.Root.
func isCloudItem(abs string) bool {
	// Only canonical local drive paths. Never let a wildcard match a different
	// entry, or interpret device namespaces as a path. The extended prefix
	// permits paths longer than MAX_PATH even without a longPathAware manifest.
	abs = filepath.Clean(abs)
	if !filepath.IsAbs(abs) || len(filepath.VolumeName(abs)) != 2 ||
		!(('A' <= abs[0] && abs[0] <= 'Z') || ('a' <= abs[0] && abs[0] <= 'z')) ||
		abs[1] != ':' || strings.ContainsAny(abs[2:], "*?:") {
		return false
	}
	p, err := syscall.UTF16PtrFromString(`\\?\` + abs)
	if err != nil {
		return false
	}
	var data syscall.Win32finddata
	h, err := syscall.FindFirstFile(p, &data)
	if err != nil {
		return false
	}
	syscall.FindClose(h)
	// Reserved0 is undefined for entries without the reparse point attribute.
	return data.FileAttributes&syscall.FILE_ATTRIBUTE_REPARSE_POINT != 0 && cloudTag(data.Reserved0)
}
