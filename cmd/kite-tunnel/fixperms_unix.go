//go:build darwin || linux

package main

import (
	"errors"
	"fmt"
	"os"
	"os/user"
	"path/filepath"
	"strconv"

	"golang.org/x/sys/unix"
)

// On macOS kite-tunnel is installed setuid root, so everything in this file
// runs with root privileges on behalf of an arbitrary local caller. The only
// thing it may do is hand the caller's own Kite config directory back to the
// caller after a root-run Kite left root-owned files in it.
//
// The rules:
//   - The target must be one of the fixed Kite config directories under the
//     caller's home directory. The home directory comes from the user
//     database for the real UID, never from $HOME or other caller-controlled
//     environment.
//   - Every path component below the home directory is opened with
//     O_NOFOLLOW, and the tree is walked through directory file descriptors,
//     so symlinks are never followed and nothing outside the directory is
//     reached, even if the caller swaps entries while the walk runs.
//   - Only directories and regular files are touched. Symlinks, devices,
//     FIFOs and sockets are skipped.
//   - Regular files with more than one hard link are skipped, so a hard link
//     to a system file cannot be used to take it over.
//   - Only entries owned by root or already owned by the caller are changed.
//   - Ownership and mode are changed through the open descriptor
//     (fchown/fchmod) after checking that it is the same inode that was
//     inspected.

// allowedConfigRelDirs lists the Kite config directories, relative to the
// caller's home directory, that --fix-perms may repair. They match the paths
// built by NewSaveFile in the app.
var allowedConfigRelDirs = [][]string{
	{"Library", "Application Support", "kite"},
	{".config", "kite"},
	{".local", "share", "kite"},
}

const (
	fixPermsMaxDepth   = 8
	fixPermsMaxEntries = 10000
)

// runFixPerms repairs ownership of target for the real (calling) user.
func runFixPerms(target string) error {
	uid := os.Getuid()
	gid := os.Getgid()
	if uid == 0 {
		return errors.New("caller is root; nothing to repair")
	}
	u, err := user.LookupId(strconv.Itoa(uid))
	if err != nil {
		return fmt.Errorf("look up calling user: %w", err)
	}
	return fixConfigOwnership(target, u.HomeDir, uid, gid)
}

// resolveAllowedConfigDir checks target against the allowed config dirs under
// home and returns the trusted, symlink-resolved home directory together with
// the path components below it.
func resolveAllowedConfigDir(target, home string) (string, []string, error) {
	if home == "" || !filepath.IsAbs(home) {
		return "", nil, fmt.Errorf("invalid home directory %q", home)
	}
	if target == "" || !filepath.IsAbs(target) {
		return "", nil, fmt.Errorf("target must be an absolute path: %q", target)
	}
	realHome, err := filepath.EvalSymlinks(home)
	if err != nil {
		return "", nil, fmt.Errorf("resolve home directory: %w", err)
	}

	cleanTarget := filepath.Clean(target)
	for _, rel := range allowedConfigRelDirs {
		for _, base := range []string{filepath.Clean(home), realHome} {
			if cleanTarget == filepath.Join(append([]string{base}, rel...)...) {
				return realHome, rel, nil
			}
		}
	}
	return "", nil, fmt.Errorf("refusing to change ownership of %q: not a Kite config directory of the calling user", target)
}

// fixConfigOwnership hands target, which must be one of the allowed Kite
// config directories under home, and its contents to uid:gid.
func fixConfigOwnership(target, home string, uid, gid int) error {
	realHome, rel, err := resolveAllowedConfigDir(target, home)
	if err != nil {
		return err
	}

	fd, err := unix.Open(realHome, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_CLOEXEC, 0)
	if err != nil {
		return fmt.Errorf("open home directory: %w", err)
	}
	var st unix.Stat_t
	if err := unix.Fstat(fd, &st); err != nil {
		unix.Close(fd)
		return fmt.Errorf("stat home directory: %w", err)
	}
	if int(st.Uid) != uid {
		unix.Close(fd)
		return fmt.Errorf("home directory %q is not owned by the calling user", realHome)
	}

	for _, name := range rel {
		next, err := unix.Openat(fd, name, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
		unix.Close(fd)
		if err != nil {
			return fmt.Errorf("open %q: %w", name, err)
		}
		fd = next
	}
	defer unix.Close(fd)

	budget := fixPermsMaxEntries
	return fixDirTree(fd, uid, gid, 0, &budget)
}

// ownedByRootOrCaller reports whether an entry may be handed to uid.
func ownedByRootOrCaller(st *unix.Stat_t, uid int) bool {
	return st.Uid == 0 || int(st.Uid) == uid
}

// fixDirTree changes ownership and mode of the directory open at dirFd and,
// recursively, of its contents. It never follows symlinks.
func fixDirTree(dirFd, uid, gid, depth int, budget *int) error {
	var st unix.Stat_t
	if err := unix.Fstat(dirFd, &st); err != nil {
		return err
	}
	if st.Mode&unix.S_IFMT != unix.S_IFDIR {
		return errors.New("not a directory")
	}
	if !ownedByRootOrCaller(&st, uid) {
		return nil
	}
	if err := unix.Fchown(dirFd, uid, gid); err != nil {
		return fmt.Errorf("chown directory: %w", err)
	}
	if err := unix.Fchmod(dirFd, 0o700); err != nil {
		return fmt.Errorf("chmod directory: %w", err)
	}
	if depth >= fixPermsMaxDepth {
		return nil
	}

	names, err := readDirNames(dirFd)
	if err != nil {
		return err
	}

	var firstErr error
	for _, name := range names {
		*budget--
		if *budget < 0 {
			return errors.New("too many entries in config directory")
		}
		if err := fixDirEntry(dirFd, name, uid, gid, depth, budget); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	return firstErr
}

func fixDirEntry(dirFd int, name string, uid, gid, depth int, budget *int) error {
	var st unix.Stat_t
	if err := unix.Fstatat(dirFd, name, &st, unix.AT_SYMLINK_NOFOLLOW); err != nil {
		return nil // removed concurrently
	}

	switch st.Mode & unix.S_IFMT {
	case unix.S_IFDIR:
		fd, err := unix.Openat(dirFd, name, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
		if err != nil {
			return nil
		}
		defer unix.Close(fd)
		var fst unix.Stat_t
		if err := unix.Fstat(fd, &fst); err != nil || fst.Dev != st.Dev || fst.Ino != st.Ino {
			return nil // swapped concurrently
		}
		return fixDirTree(fd, uid, gid, depth+1, budget)

	case unix.S_IFREG:
		fd, err := unix.Openat(dirFd, name, unix.O_RDONLY|unix.O_NOFOLLOW|unix.O_NONBLOCK|unix.O_CLOEXEC, 0)
		if err != nil {
			return nil
		}
		defer unix.Close(fd)
		var fst unix.Stat_t
		if err := unix.Fstat(fd, &fst); err != nil || fst.Dev != st.Dev || fst.Ino != st.Ino {
			return nil
		}
		if fst.Mode&unix.S_IFMT != unix.S_IFREG || fst.Nlink != 1 || !ownedByRootOrCaller(&fst, uid) {
			return nil
		}
		if err := unix.Fchown(fd, uid, gid); err != nil {
			return fmt.Errorf("chown %q: %w", name, err)
		}
		if err := unix.Fchmod(fd, 0o600); err != nil {
			return fmt.Errorf("chmod %q: %w", name, err)
		}
		return nil

	default:
		// Symlinks, devices, FIFOs and sockets are left alone.
		return nil
	}
}

// readDirNames lists the entries of the directory open at dirFd without
// consuming or closing dirFd.
func readDirNames(dirFd int) ([]string, error) {
	dup, err := unix.Dup(dirFd)
	if err != nil {
		return nil, err
	}
	f := os.NewFile(uintptr(dup), "")
	defer f.Close()
	return f.Readdirnames(-1)
}
