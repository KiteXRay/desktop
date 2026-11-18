package main

import (
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"testing"

	"github.com/KiteXRay/desktop/internal/connlist"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestIsAllowedExternalURL(t *testing.T) {
	allowed := []string{
		"https://github.com/KiteXRay/desktop/releases",
		"http://example.com",
		"HTTPS://Example.com/path?q=1#frag",
		"  https://example.com  ",
	}
	for _, u := range allowed {
		assert.True(t, isAllowedExternalURL(u), u)
	}

	refused := []string{
		"",
		"file:///etc/passwd",
		"file://localhost/Applications/Calculator.app",
		"smb://attacker.example/share",
		"javascript:alert(1)",
		"vscode://open?file=/etc/passwd",
		"x-apple.systempreferences:com.apple.preference",
		"ms-settings:",
		"/etc/passwd",
		"//example.com/path",
		"https:example.com",
		"https://",
		"http:///path",
		"https://example.com/\nfile:///etc/passwd",
	}
	for _, u := range refused {
		assert.False(t, isAllowedExternalURL(u), u)
	}
}

func TestSaveFile_WritesPrivatePermissions(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX permissions only")
	}
	dir := filepath.Join(t.TempDir(), configSubdir)
	cfgPath := filepath.Join(dir, configFileName)

	sf := NewSaveFileWithPath(cfgPath)
	sf.Update(connlist.New())

	fi, err := os.Stat(dir)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o700), fi.Mode().Perm())

	fi, err = os.Stat(cfgPath)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o600), fi.Mode().Perm())

	// Direct-write fallback path must also produce a private file.
	require.NoError(t, os.Remove(cfgPath))
	require.NoError(t, os.WriteFile(cfgPath, []byte("{}"), 0o644))
	require.NoError(t, os.Chmod(cfgPath, 0o644))
	require.NoError(t, saveToDisk(cfgPath, []byte(`{"connections":[]}`)))
	fi, err = os.Stat(cfgPath)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o600), fi.Mode().Perm())
}

func TestSaveFile_TightensExistingPermissionsOnLoad(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX permissions only")
	}
	dir := filepath.Join(t.TempDir(), configSubdir)
	require.NoError(t, os.MkdirAll(dir, 0o755))
	require.NoError(t, os.Chmod(dir, 0o755))
	cfgPath := filepath.Join(dir, configFileName)
	require.NoError(t, os.WriteFile(cfgPath, []byte(`{"tunnelMode":"proxy","connections":[]}`), 0o644))
	require.NoError(t, os.Chmod(cfgPath, 0o644))

	sf := NewSaveFileWithPath(cfgPath)
	sf.Load(connlist.New())

	fi, err := os.Stat(dir)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o700), fi.Mode().Perm())
	fi, err = os.Stat(cfgPath)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o600), fi.Mode().Perm())
	assert.Equal(t, "proxy", sf.GetTunnelMode())
}

func TestTightenConfigPerms_LeavesUnrelatedDirsAndSymlinks(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX permissions only")
	}
	base := t.TempDir()
	other := filepath.Join(base, "shared")
	require.NoError(t, os.MkdirAll(other, 0o755))
	require.NoError(t, os.Chmod(other, 0o755))
	target := filepath.Join(base, "target.json")
	require.NoError(t, os.WriteFile(target, []byte("x"), 0o644))
	require.NoError(t, os.Chmod(target, 0o644))
	link := filepath.Join(other, configFileName)
	require.NoError(t, os.Symlink(target, link))

	tightenConfigPerms(link)

	fi, err := os.Stat(other)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o755), fi.Mode().Perm(), "non-kite directory must not be changed")
	fi, err = os.Stat(target)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o644), fi.Mode().Perm(), "symlink target must not be changed")
}

func TestSystemProxyOn_ConcurrentAccess(t *testing.T) {
	app := &App{}
	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(2)
		go func(v bool) {
			defer wg.Done()
			for j := 0; j < 1000; j++ {
				app.systemProxyOn.Store(v)
			}
		}(i%2 == 0)
		go func() {
			defer wg.Done()
			for j := 0; j < 1000; j++ {
				_ = app.systemProxyOn.Load()
			}
		}()
	}
	wg.Wait()
}
