//go:build windows

package main

import (
	"os/exec"
	"strconv"
	"syscall"
)

func prep(cmd *exec.Cmd, low bool) {
	flags := uint32(0x00000200 | 0x08000000) // CREATE_NEW_PROCESS_GROUP | CREATE_NO_WINDOW
	if low {
		flags |= 0x00004000 // BELOW_NORMAL_PRIORITY_CLASS: the PC stays usable while it works
	}
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: flags, HideWindow: true}
}

func afterStart(cmd *exec.Cmd, low bool) {}

func killTree(cmd *exec.Cmd) {
	if cmd.Process != nil {
		_ = exec.Command("taskkill", "/T", "/F", "/PID", strconv.Itoa(cmd.Process.Pid)).Run()
		_ = cmd.Process.Kill()
	}
}
