//go:build darwin || linux

package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestResolveAllowedConfigDir(t *testing.T) {
	home := t.TempDir()
	realHome, err := filepath.EvalSymlinks(home)
	if err != nil {
		t.Fatal(err)
	}

	allowed := []string{
		filepath.Join(home, "Library", "Application Support", "kite"),
		filepath.Join(home, ".config", "kite"),
		filepath.Join(home, ".config", "kite") + "/",
		filepath.Join(home, ".local", "share", "kite"),
		filepath.Join(home, ".config", "x", "..", "kite"),
	}
	for _, target := range allowed {
		gotHome, rel, err := resolveAllowedConfigDir(target, home)
		if err != nil {
			t.Errorf("%q: unexpected error: %v", target, err)
			continue
		}
		if gotHome != realHome || len(rel) == 0 {
			t.Errorf("%q: got home %q rel %v", target, gotHome, rel)
		}
	}

	refused := []string{
		"",
		"/",
		"/etc",
		"/etc/sudoers.d",
		"/Library/LaunchDaemons",
		home,
		filepath.Join(home, ".config"),
		filepath.Join(home, ".config", "kite", "sub"),
		filepath.Join(home, ".config", "kite", ".."),
		filepath.Join(home, ".config", "kite", "..", "..", "..", "etc"),
		filepath.Join(home, ".config", "goxray"),
		".config/kite",
		filepath.Join("/tmp", ".config", "kite"),
	}
	for _, target := range refused {
		if _, _, err := resolveAllowedConfigDir(target, home); err == nil {
			t.Errorf("%q: expected refusal", target)
		}
	}

	if _, _, err := resolveAllowedConfigDir(filepath.Join(home, ".config", "kite"), ""); err == nil {
		t.Error("empty home must be refused")
	}
	if _, _, err := resolveAllowedConfigDir(filepath.Join(home, ".config", "kite"), "relative/home"); err == nil {
		t.Error("relative home must be refused")
	}
}

func TestFixConfigOwnership_RefusesOutsideConfigDir(t *testing.T) {
	home := t.TempDir()
	outside := t.TempDir()
	victim := filepath.Join(outside, "victim")
	if err := os.WriteFile(victim, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}

	err := fixConfigOwnership(outside, home, os.Getuid(), os.Getgid())
	if err == nil {
		t.Fatal("expected refusal for a directory outside the config dir")
	}
	assertMode(t, victim, 0o644)
}

func TestFixConfigOwnership_RefusesSymlinkedConfigDir(t *testing.T) {
	home := t.TempDir()
	outside := t.TempDir()
	victim := filepath.Join(outside, "victim")
	if err := os.WriteFile(victim, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}

	// ~/.config -> outside, so ~/.config/kite would resolve outside home.
	if err := os.MkdirAll(filepath.Join(outside, "kite"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(home, ".config")); err != nil {
		t.Fatal(err)
	}
	if err := fixConfigOwnership(filepath.Join(home, ".config", "kite"), home, os.Getuid(), os.Getgid()); err == nil {
		t.Fatal("expected refusal when an intermediate component is a symlink")
	}
	assertMode(t, filepath.Join(outside, "kite"), 0o755)

	// ~/.local/share/kite itself a symlink.
	if err := os.MkdirAll(filepath.Join(home, ".local", "share"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(home, ".local", "share", "kite")); err != nil {
		t.Fatal(err)
	}
	if err := fixConfigOwnership(filepath.Join(home, ".local", "share", "kite"), home, os.Getuid(), os.Getgid()); err == nil {
		t.Fatal("expected refusal when the config dir is a symlink")
	}
	assertMode(t, victim, 0o644)
}

func TestFixConfigOwnership_SkipsSymlinksAndHardlinks(t *testing.T) {
	home := t.TempDir()
	outside := t.TempDir()
	symVictim := filepath.Join(outside, "symlink-victim")
	hardVictim := filepath.Join(outside, "hardlink-victim")
	for _, p := range []string{symVictim, hardVictim} {
		if err := os.WriteFile(p, []byte("x"), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	cfgDir := filepath.Join(home, ".config", "kite")
	if err := os.MkdirAll(filepath.Join(cfgDir, "sub"), 0o755); err != nil {
		t.Fatal(err)
	}
	cfgFile := filepath.Join(cfgDir, "connections.json")
	nested := filepath.Join(cfgDir, "sub", "nested.json")
	for _, p := range []string{cfgFile, nested} {
		if err := os.WriteFile(p, []byte("{}"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.Symlink(symVictim, filepath.Join(cfgDir, "evil-symlink")); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(cfgDir, "evil-dir-symlink")); err != nil {
		t.Fatal(err)
	}
	if err := os.Link(hardVictim, filepath.Join(cfgDir, "evil-hardlink")); err != nil {
		t.Skipf("hard links not supported here: %v", err)
	}

	if err := fixConfigOwnership(cfgDir, home, os.Getuid(), os.Getgid()); err != nil {
		t.Fatalf("fixConfigOwnership: %v", err)
	}

	assertMode(t, cfgDir, 0o700)
	assertMode(t, filepath.Join(cfgDir, "sub"), 0o700)
	assertMode(t, cfgFile, 0o600)
	assertMode(t, nested, 0o600)
	assertMode(t, symVictim, 0o644)
	assertMode(t, hardVictim, 0o644)
}

func assertMode(t *testing.T, p string, want os.FileMode) {
	t.Helper()
	fi, err := os.Lstat(p)
	if err != nil {
		t.Fatal(err)
	}
	if got := fi.Mode().Perm(); got != want {
		t.Errorf("%s: mode %o, want %o", p, got, want)
	}
}
