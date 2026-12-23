//go:build !windows

package main

import (
	"os/exec"
	"syscall"
)

func prep(cmd *exec.Cmd, low bool) { cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true} }

func afterStart(cmd *exec.Cmd, low bool) { // be nice to the rest of the computer
	if low && cmd.Process != nil {
		_ = syscall.Setpriority(syscall.PRIO_PROCESS, cmd.Process.Pid, 10)
	}
}

func killTree(cmd *exec.Cmd) {
	if cmd.Process != nil {
		_ = syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
		_ = cmd.Process.Kill()
	}
}
