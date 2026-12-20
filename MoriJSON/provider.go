package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	webURL           = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=ja&tl=ko&dt=t&q="
	cloudURL         = "https://translation.googleapis.com/language/translate/v2"
	maxResponseBytes = 1 << 20
)

var errBadTranslation = errors.New("번역 결과를 요청한 문구와 대응할 수 없습니다.")

// Keep one result slot per input. An empty slot means the caller must keep
// the original phrase and may retry it later. transform restores edge spaces.
func cleanTranslation(s string) string {
	if strings.IndexFunc(s, func(r rune) bool {
		return unicode.IsControl(r) || r == '\u2028' || r == '\u2029' || r == utf8.RuneError
	}) != -1 {
		return ""
	}
	return strings.TrimSpace(s)
}

type googleProvider struct {
	cloud   bool
	key     string
	client  *http.Client
	mu      sync.Mutex
	nextWeb time.Time
}

func newProvider(engine, key string) (func(context.Context, []string) ([]string, error), error) {
	p := &googleProvider{client: &http.Client{
		Timeout: 22 * time.Second,
		// Redirects must never forward the API key or text to another endpoint.
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}
	switch engine {
	case "web":
	case "cloud":
		p.cloud = true
		p.key = strings.TrimSpace(key)
		if p.key == "" || strings.IndexFunc(p.key, func(r rune) bool { return r < '!' || r > '~' }) != -1 {
			return nil, errors.New("Google Cloud Translation API 키를 확인하세요.")
		}
	default:
		return nil, errors.New("지원하지 않는 번역 방식입니다.")
	}
	return p.translate, nil
}

func providerWait(ctx context.Context, delay time.Duration) error {
	if delay <= 0 {
		return ctx.Err()
	}
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}

// Keep the start times of web requests apart, including any retries.
func (p *googleProvider) waitWeb(ctx context.Context) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if err := providerWait(ctx, time.Until(p.nextWeb)); err != nil {
		return err
	}
	p.nextWeb = time.Now().Add(350 * time.Millisecond)
	return nil
}

func (p *googleProvider) translate(ctx context.Context, texts []string) ([]string, error) {
	if len(texts) == 0 || len(texts) > 128 || (!p.cloud && len(texts) != 1) {
		return nil, errors.New("번역 요청의 문구 수가 올바르지 않습니다.")
	}
	var payload []byte
	if p.cloud {
		payload, _ = json.Marshal(map[string]any{"q": texts, "source": "ja", "target": "ko", "format": "text"})
		if len(payload) > 100000 {
			return nil, errors.New("Google Cloud 요청 크기 제한을 초과했습니다.")
		}
	}
	for attempt := 0; ; attempt++ {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		var req *http.Request
		var err error
		if p.cloud {
			req, err = http.NewRequestWithContext(ctx, http.MethodPost, cloudURL, bytes.NewReader(payload))
		} else {
			if err := p.waitWeb(ctx); err != nil {
				return nil, err
			}
			req, err = http.NewRequestWithContext(ctx, http.MethodGet, webURL+url.QueryEscape(texts[0]), nil)
		}
		if err != nil {
			return nil, errors.New("Google 번역 요청을 만들지 못했습니다.")
		}
		if p.cloud {
			req.Header.Set("Content-Type", "application/json; charset=utf-8")
			req.Header.Set("X-Goog-Api-Key", p.key)
		}
		res, err := p.client.Do(req)
		if err != nil {
			// net/http errors can contain the full URL, including the text.
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			return nil, errors.New("Google 번역에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.")
		}
		data, readErr := io.ReadAll(io.LimitReader(res.Body, maxResponseBytes+1))
		res.Body.Close()
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		if readErr != nil || len(data) > maxResponseBytes {
			return nil, errors.New("Google 번역 응답을 끝까지 읽지 못했습니다. 잠시 후 다시 시도하세요.")
		}
		if res.StatusCode == http.StatusOK {
			if bytes.HasPrefix(bytes.TrimSpace(data), []byte("<")) {
				return nil, errors.New("Google 번역 서비스에서 웹 페이지가 반환되었습니다. 잠시 후 다시 시도하세요.")
			}
			return decodeGoogle(data, p.cloud, len(texts))
		}
		retry, reason := googleFailure(p.cloud, res.StatusCode, data)
		if !retry || attempt >= 2 {
			return nil, reason
		}
		delay := time.Second << attempt
		if hint := res.Header.Get("Retry-After"); hint != "" {
			if seconds, e := strconv.ParseUint(hint, 10, 64); e == nil {
				if seconds > 10 {
					return nil, reason
				}
				delay = max(delay, time.Duration(seconds)*time.Second)
			} else if date, e := http.ParseTime(hint); e == nil {
				delay = max(delay, time.Until(date))
				if delay > 10*time.Second {
					return nil, reason
				}
			}
		}
		if err := providerWait(ctx, delay); err != nil {
			return nil, err
		}
	}
}

func googleFailure(cloud bool, code int, body []byte) (bool, error) {
	switch {
	case code == 429 || (cloud && code == 403 && bytes.Contains(body, []byte("User Rate Limit Exceeded"))):
		return true, fmt.Errorf("Google 번역 요청 한도에 도달했습니다. 잠시 후 다시 시도하세요. (HTTP %d)", code)
	case code >= 500 && code < 600:
		return true, fmt.Errorf("Google 번역 서비스 오류입니다. 잠시 후 다시 시도하세요. (HTTP %d)", code)
	case cloud && code == 403 && bytes.Contains(body, []byte("Daily Limit Exceeded")):
		return false, errors.New("Google Cloud 일일 번역 한도를 초과했습니다.")
	case cloud && (code == 400 || code == 401 || code == 403):
		return false, fmt.Errorf("Google Cloud API 키, Translation API 사용 설정 및 결제 상태를 확인하세요. (HTTP %d)", code)
	case !cloud:
		return false, fmt.Errorf("Google 웹 번역을 사용할 수 없습니다. 나중에 재시도하거나 번역 서비스를 변경한 뒤 다시 검사하세요. (HTTP %d)", code)
	default:
		return false, fmt.Errorf("Google 번역 요청에 실패했습니다. (HTTP %d)", code)
	}
}

func decodeGoogle(data []byte, cloud bool, want int) ([]string, error) {
	if cloud {
		var response struct {
			Data struct {
				Translations []json.RawMessage
			}
		}
		if json.Unmarshal(data, &response) != nil || len(response.Data.Translations) != want {
			return nil, errBadTranslation
		}
		// Parsing each entry independently keeps successful neighbours even
		// if one translatedText has the wrong JSON type or is absent.
		out := make([]string, want)
		for i, raw := range response.Data.Translations {
			var item struct{ TranslatedText string }
			if utf8.Valid(raw) && json.Unmarshal(raw, &item) == nil {
				out[i] = cleanTranslation(item.TranslatedText)
			}
		}
		return out, nil
	}

	// All web segments belong to the same phrase. Never use a partial phrase.
	var response []json.RawMessage
	var rows [][]json.RawMessage
	if want != 1 || !utf8.Valid(data) || json.Unmarshal(data, &response) != nil ||
		len(response) == 0 || json.Unmarshal(response[0], &rows) != nil {
		return nil, errBadTranslation
	}
	var combined strings.Builder
	for _, row := range rows {
		var part string
		if len(row) == 0 || json.Unmarshal(row[0], &part) != nil || part == "" {
			return []string{""}, nil
		}
		combined.WriteString(part)
	}
	return []string{cleanTranslation(combined.String())}, nil
}
