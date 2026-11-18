package updater

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"testing"
)

const testRepo = "https://github.com/KiteXRay/desktop"

func TestValidateAssetURL(t *testing.T) {
	ok := map[string]string{
		"https://github.com/KiteXRay/desktop/releases/download/v1.5.0/kite_1.5.0_amd64.deb": "kite_1.5.0_amd64.deb",
		"https://github.com/kitexray/Desktop/releases/download/v1.5.0/Kite-Setup.exe":       "Kite-Setup.exe",
		"https://github.com:443/KiteXRay/desktop/releases/download/v1/Kite.dmg":            "Kite.dmg",
	}
	for raw, wantName := range ok {
		u, name, err := ValidateAssetURL(raw, testRepo)
		if err != nil {
			t.Errorf("%q: unexpected error: %v", raw, err)
			continue
		}
		if name != wantName || u == nil {
			t.Errorf("%q: got name %q", raw, name)
		}
	}

	bad := []string{
		"",
		"http://github.com/KiteXRay/desktop/releases/download/v1.5.0/kite.deb",
		"https://evil.example/KiteXRay/desktop/releases/download/v1.5.0/kite.deb",
		"https://github.com.evil.example/KiteXRay/desktop/releases/download/v1/kite.deb",
		"https://github.com/attacker/desktop/releases/download/v1.5.0/kite.deb",
		"https://github.com/KiteXRay/desktop-evil/releases/download/v1/kite.deb",
		"https://github.com/KiteXRay/desktop/releases/tag/v1.5.0",
		"https://github.com/KiteXRay/desktop/releases/download/v1.5.0/",
		"https://github.com/KiteXRay/desktop/releases/download/v1.5.0/a/b.deb",
		"https://github.com/KiteXRay/desktop/releases/download/../../../attacker/x/kite.deb",
		"https://github.com/KiteXRay/desktop/releases/download/v1/kite.deb?x=1",
		"https://user:pass@github.com/KiteXRay/desktop/releases/download/v1/kite.deb",
		"https://github.com:8443/KiteXRay/desktop/releases/download/v1/kite.deb",
		"https://objects.githubusercontent.com/github-production-release-asset/kite.deb",
		"file:///tmp/kite.deb",
		"ftp://github.com/KiteXRay/desktop/releases/download/v1/kite.deb",
	}
	for _, raw := range bad {
		if _, _, err := ValidateAssetURL(raw, testRepo); err == nil {
			t.Errorf("%q: expected rejection", raw)
		}
	}
}

func TestValidateDownloadHost(t *testing.T) {
	ok := []string{
		"https://github.com/x",
		"https://objects.githubusercontent.com/github-production-release-asset-2e65be/1",
		"https://release-assets.githubusercontent.com/github-production-release-asset/1",
	}
	for _, raw := range ok {
		u, _ := url.Parse(raw)
		if err := validateDownloadHost(u); err != nil {
			t.Errorf("%q: unexpected error %v", raw, err)
		}
	}
	bad := []string{
		"http://objects.githubusercontent.com/x",
		"https://raw.githubusercontent.com/x",
		"https://evil.example/x",
		"https://127.0.0.1/x",
	}
	for _, raw := range bad {
		u, _ := url.Parse(raw)
		if err := validateDownloadHost(u); err == nil {
			t.Errorf("%q: expected rejection", raw)
		}
	}
}

func TestDownloadFile_RefusesDisallowedHost(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("payload"))
	}))
	defer srv.Close()

	dest := filepath.Join(t.TempDir(), "out")
	if err := DownloadFile(context.Background(), srv.URL, dest, nil); err == nil {
		t.Fatal("expected download from a non-allowed host to be refused")
	}
	if _, err := os.Stat(dest); !os.IsNotExist(err) {
		t.Fatal("no file should have been created")
	}
}

func TestNewDownloadDir_IsPrivate(t *testing.T) {
	dir, err := NewDownloadDir()
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(dir)
	fi, err := os.Stat(dir)
	if err != nil {
		t.Fatal(err)
	}
	if fi.Mode().Perm()&0o077 != 0 {
		t.Fatalf("download dir mode %o is accessible by others", fi.Mode().Perm())
	}
}

func TestIsSHA256Hex(t *testing.T) {
	if !IsSHA256Hex("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") {
		t.Error("valid digest rejected")
	}
	for _, s := range []string{"", "abc", "zzb0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"} {
		if IsSHA256Hex(s) {
			t.Errorf("%q accepted", s)
		}
	}
}
