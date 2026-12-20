package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"slices"
	"strings"
	"testing"
	"time"
)

type googleRoundTrip func(*http.Request) (*http.Response, error)

func (f googleRoundTrip) RoundTrip(req *http.Request) (*http.Response, error) { return f(req) }

func googleReply(status int, body string) *http.Response {
	return &http.Response{StatusCode: status, Header: make(http.Header), Body: io.NopCloser(strings.NewReader(body))}
}

func TestGoogleWeb(t *testing.T) {
	p := googleProvider{client: &http.Client{Transport: googleRoundTrip(func(req *http.Request) (*http.Response, error) {
		q := req.URL.Query()
		if req.Method != "GET" || req.URL.Host != "translate.googleapis.com" || q.Get("sl") != "ja" || q.Get("tl") != "ko" || q.Get("q") != "こんにちは。元気ですか？ + &#" || req.Header.Get("X-Goog-Api-Key") != "" {
			t.Fatal("invalid web request")
		}
		return googleReply(200, `[[["안녕하세요. ","こんにちは。"],["잘 지내니?","元気ですか？"]],null,"ja"]`), nil
	})}}
	out, err := p.translate(context.Background(), []string{"こんにちは。元気ですか？ + &#"})
	if err != nil || !slices.Equal(out, []string{"안녕하세요. 잘 지내니?"}) {
		t.Fatal(out, err)
	}
	if time.Until(p.nextWeb) <= 0 {
		t.Fatal("missing throttle")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Millisecond)
	defer cancel()
	if _, err := p.translate(ctx, []string{"こんにちは"}); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatal("web throttle ignored cancellation", err)
	}
}

func TestGoogleCloudBatch(t *testing.T) {
	want := []string{"こんにちは", "いいえ"}
	p := googleProvider{cloud: true, key: "example-key", client: &http.Client{Transport: googleRoundTrip(func(req *http.Request) (*http.Response, error) {
		if req.Method != "POST" || req.URL.String() != cloudURL || req.Header.Get("X-Goog-Api-Key") != "example-key" {
			t.Fatal("invalid cloud request")
		}
		var b struct {
			Q                      []string
			Source, Target, Format string
		}
		if err := json.NewDecoder(req.Body).Decode(&b); err != nil || !slices.Equal(b.Q, want) || b.Source != "ja" || b.Target != "ko" || b.Format != "text" {
			t.Fatal("invalid cloud body")
		}
		return googleReply(200, `{"data":{"translations":[{"translatedText":"안녕하세요"},{"translatedText":"아니요"}]}}`), nil
	})}}
	out, err := p.translate(context.Background(), want)
	if err != nil || !slices.Equal(out, []string{"안녕하세요", "아니요"}) {
		t.Fatal(out, err)
	}
}

func TestGoogleRejectsCorruptResponses(t *testing.T) {
	for _, s := range []string{`null`, `[]`, `<html>`} {
		if out, err := decodeGoogle([]byte(s), false, 1); !errors.Is(err, errBadTranslation) || out != nil {
			t.Error("accepted", s)
		}
	}
	for _, s := range []string{`[[]]`, `[[[]]]`, `[[["안녕"],[null]]]`, `[[["안녕\n"]]]`, `[[["   "]]]`, `[[["\ud800"]]]`} {
		if out, err := decodeGoogle([]byte(s), false, 1); err != nil || !slices.Equal(out, []string{""}) {
			t.Error("expected empty result slot", s, out, err)
		}
	}
	for _, s := range []string{`{}`, `{"data":{"translations":[{"translatedText":"첫 번째"}]}}`} {
		if out, err := decodeGoogle([]byte(s), true, 2); !errors.Is(err, errBadTranslation) || out != nil {
			t.Error("accepted", s)
		}
	}
}

func TestGoogleCloudPreservesValidNeighbours(t *testing.T) {
	for _, bad := range []string{`{}`, `null`, `42`, `{"translatedText":false}`, `{"translatedText":" "}`, `{"translatedText":"\u0000"}`, `{"translatedText":"\ud800"}`, `{"translatedText":"` + "\xff" + `"}`} {
		calls := 0
		p := googleProvider{cloud: true, client: &http.Client{Transport: googleRoundTrip(func(req *http.Request) (*http.Response, error) {
			calls++
			return googleReply(200, `{"data":{"translations":[{"translatedText":" 네 "},`+bad+`,{"translatedText":"아니요"}]}}`), nil
		})}}
		out, err := p.translate(t.Context(), []string{"はい", "日本語", "いいえ"})
		if err != nil || calls != 1 || !slices.Equal(out, []string{"네", "", "아니요"}) {
			t.Error("wrong result for", bad, out, err, calls)
		}
	}
}

func TestGoogleServiceFailureIsNotAPhraseFailure(t *testing.T) {
	for _, res := range []*http.Response{
		googleReply(200, " <html>maintenance</html>"),
		googleReply(200, strings.Repeat("a", maxResponseBytes+1)),
		googleReply(403, "Daily Limit Exceeded"),
	} {
		p := googleProvider{cloud: true, client: &http.Client{Transport: googleRoundTrip(func(*http.Request) (*http.Response, error) {
			return res, nil
		})}}
		if out, err := p.translate(t.Context(), []string{"はい"}); err == nil || errors.Is(err, errBadTranslation) || out != nil {
			t.Fatal("incorrectly classified service failure", out, err)
		}
	}
}

func TestGoogleErrors(t *testing.T) {
	for _, a := range []struct {
		code  int
		body  string
		retry bool
	}{
		{400, "example-key", false}, {401, "example-key", false}, {403, "Daily Limit Exceeded", false},
		{403, "User Rate Limit Exceeded", true}, {429, "example-key", true}, {503, "example-key", true},
	} {
		retry, err := googleFailure(true, a.code, []byte(a.body))
		if retry != a.retry || err == nil || strings.Contains(err.Error(), "example-key") {
			t.Error(a, err)
		}
	}
	for _, e := range []string{"unknown", "cloud"} {
		if _, err := newProvider(e, ""); err == nil {
			t.Error("accepted", e)
		}
	}
	p := googleProvider{client: &http.Client{Transport: googleRoundTrip(func(req *http.Request) (*http.Response, error) {
		return nil, errors.New("example-key 秘密 " + req.URL.String())
	})}}
	if _, err := p.translate(context.Background(), []string{"秘密"}); err == nil || strings.Contains(err.Error(), "example-key") || strings.Contains(err.Error(), "秘密") || strings.Contains(err.Error(), "%E7") {
		t.Error("transport error not redacted", err)
	}
}

func TestGoogleRetry(t *testing.T) {
	calls := 0
	p := googleProvider{client: &http.Client{Transport: googleRoundTrip(func(req *http.Request) (*http.Response, error) {
		calls++
		if calls == 1 {
			return googleReply(429, ""), nil
		}
		return googleReply(200, `[[["안녕"]]]`), nil
	})}}
	if _, err := p.translate(context.Background(), []string{"こんにちは"}); err != nil || calls != 2 {
		t.Error(calls, err)
	}
}

func TestGoogleStopOnLongRetry(t *testing.T) {
	p := googleProvider{cloud: true, client: &http.Client{Transport: googleRoundTrip(func(req *http.Request) (*http.Response, error) {
		res := googleReply(429, "")
		res.Header.Set("Retry-After", "60")
		return res, nil
	})}}
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if _, err := p.translate(ctx, []string{"おはよう"}); err == nil || !strings.Contains(err.Error(), "429") {
		t.Error("long wait should stop", err)
	}
}

func TestGoogleWebLive(t *testing.T) {
	if os.Getenv("MORI_LIVE") != "1" {
		t.Skip("MORI_LIVE=1 enables a single live Google web translation")
	}
	tr, err := newProvider("web", "")
	if err != nil {
		t.Fatal(err)
	}
	result, err := tr(context.Background(), []string{"こんにちは"})
	if err != nil || len(result) != 1 || !strings.Contains(result[0], "안녕") {
		t.Fatal(result, err)
	}
	t.Log("こんにちは →", result[0])
}
