package subscription

import (
	"bytes"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

const testLink = "vless://11111111-2222-3333-4444-555555555555@1.1.1.1:443?security=tls#Server1\n"

func TestFetchSubscription_RejectsUntrustedCertificate(t *testing.T) {
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(testLink))
	}))
	defer srv.Close()

	_, _, err := FetchSubscription(srv.URL+"/sub/abcdefgh12345678", "")
	if err == nil {
		t.Fatal("expected a certificate verification error for a self-signed server")
	}
	if !strings.Contains(err.Error(), "certificate") {
		t.Fatalf("expected certificate error, got: %v", err)
	}
}

func TestFetchSubscription_RejectsOversizedBody(t *testing.T) {
	big := bytes.Repeat([]byte(testLink), MaxSubscriptionBodySize/len(testLink)+2)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write(big)
	}))
	defer srv.Close()

	_, _, err := FetchSubscription(srv.URL+"/sub/abcdefgh12345678", "")
	if err == nil || !errors.Is(err, errBodyTooLarge) {
		t.Fatalf("expected body-too-large error, got: %v", err)
	}
}

func TestFetchSubscription_RejectsHTTPSDowngradeRedirect(t *testing.T) {
	plain := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(testLink))
	}))
	defer plain.Close()

	client := newSubscriptionHTTPClient()
	req, _ := http.NewRequest("GET", "https://example.invalid/sub", nil)
	next, _ := http.NewRequest("GET", plain.URL, nil)
	if err := client.CheckRedirect(next, []*http.Request{req}); err == nil {
		t.Fatal("expected https -> http redirect to be refused")
	}
	next2, _ := http.NewRequest("GET", "https://example.invalid/other", nil)
	if err := client.CheckRedirect(next2, []*http.Request{req}); err != nil {
		t.Fatalf("https -> https redirect should be allowed: %v", err)
	}
}

func TestReadLimited(t *testing.T) {
	b, err := readLimited(strings.NewReader("12345"), 5)
	if err != nil || string(b) != "12345" {
		t.Fatalf("exact limit: got %q, %v", b, err)
	}
	if _, err := readLimited(strings.NewReader("123456"), 5); !errors.Is(err, errBodyTooLarge) {
		t.Fatalf("over limit: got %v", err)
	}
}
