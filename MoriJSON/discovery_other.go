//go:build !windows

package main

func isCloudItem(abs string) bool { return false }
