//go:build !darwin && !linux

package main

import "errors"

func runFixPerms(string) error {
	return errors.New("--fix-perms is not supported on this platform")
}
