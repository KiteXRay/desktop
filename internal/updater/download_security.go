package updater

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"path"
	"strings"
)

// allowedDownloadHosts are the only hosts an update payload may be fetched
// from: github.com release downloads and the CDN hosts GitHub redirects them to.
var allowedDownloadHosts = map[string]bool{
	"github.com":                            true,
	"objects.githubusercontent.com":         true,
	"release-assets.githubusercontent.com":  true,
	"github-releases.githubusercontent.com": true,
}

// RepoPath turns a repository URL such as https://github.com/Owner/Repo into
// "Owner/Repo", defaulting to the Kite repository.
func RepoPath(repo string) string {
	p := strings.TrimPrefix(repo, "https://github.com/")
	p = strings.TrimPrefix(p, "http://github.com/")
	p = strings.TrimSuffix(p, ".git")
	p = strings.Trim(p, "/")
	if p == "" {
		p = "KiteXRay/desktop"
	}
	return p
}

// validateDownloadHost checks that u is an https URL on an allowed host.
func validateDownloadHost(u *url.URL) error {
	if u == nil {
		return errors.New("empty download URL")
	}
	if u.Scheme != "https" {
		return fmt.Errorf("update download must use https, got %q", u.Scheme)
	}
	if u.User != nil {
		return errors.New("update download URL must not contain credentials")
	}
	if u.Port() != "" && u.Port() != "443" {
		return fmt.Errorf("update download URL must not use port %s", u.Port())
	}
	if !allowedDownloadHosts[strings.ToLower(u.Hostname())] {
		return fmt.Errorf("update download host %q is not allowed", u.Hostname())
	}
	return nil
}

// ValidateAssetURL accepts only https release-asset downloads of repo, of the
// form https://github.com/<owner>/<repo>/releases/download/<tag>/<file>.
// It returns the parsed URL and the asset file name.
func ValidateAssetURL(raw, repo string) (*url.URL, string, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return nil, "", fmt.Errorf("invalid update URL: %w", err)
	}
	if err := validateDownloadHost(u); err != nil {
		return nil, "", err
	}
	if !strings.EqualFold(u.Hostname(), "github.com") {
		return nil, "", fmt.Errorf("update URL must point to github.com, got %q", u.Hostname())
	}
	if u.RawQuery != "" || u.Fragment != "" {
		return nil, "", errors.New("update URL must not contain a query or fragment")
	}

	prefix := "/" + RepoPath(repo) + "/releases/download/"
	if !strings.HasPrefix(strings.ToLower(u.Path), strings.ToLower(prefix)) {
		return nil, "", fmt.Errorf("update URL is not a release download of %s", RepoPath(repo))
	}
	rest := u.Path[len(prefix):]
	parts := strings.Split(rest, "/")
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return nil, "", errors.New("update URL must name a release tag and an asset file")
	}
	for _, p := range parts {
		if p == "." || p == ".." || strings.ContainsAny(p, `\`) {
			return nil, "", errors.New("update URL contains an invalid path segment")
		}
	}
	name := path.Base(parts[1])
	return u, name, nil
}

// NewDownloadDir creates a fresh private (0700) directory for an update
// payload, so no other local user can pre-create or swap the file between
// verification and installation.
func NewDownloadDir() (string, error) {
	dir, err := os.MkdirTemp("", "kite-update-*")
	if err != nil {
		return "", err
	}
	if err := os.Chmod(dir, 0o700); err != nil {
		_ = os.RemoveAll(dir)
		return "", err
	}
	return dir, nil
}

// IsSHA256Hex reports whether s is a 64-character hex SHA-256 digest.
func IsSHA256Hex(s string) bool {
	s = strings.TrimSpace(s)
	if len(s) != 64 {
		return false
	}
	for _, c := range s {
		if !strings.ContainsRune("0123456789abcdefABCDEF", c) {
			return false
		}
	}
	return true
}
