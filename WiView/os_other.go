//go:build !windows

package main

import (
	"fmt"
	"os"
	"os/exec"
)

// Used by the cross-platform tests. Only Windows is a distribution target.
func configureProcess(c *exec.Cmd) {}
func requestClose(p *os.Process)   { p.Signal(os.Interrupt) }
func openPanel(url string) bool    { return false }
func notice(message string)        { fmt.Fprintln(os.Stderr, message) }
