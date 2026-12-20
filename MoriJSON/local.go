package main

import (
	"context"
	"crypto/rand"
	"errors"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"
)

// The browser polls for one batch at a time. The ticket belongs to the batch,
// not the tab or session, so late replies cannot satisfy a new request.
type localBridge struct {
	mu      sync.Mutex
	pending *localBatch
}

type localBatch struct {
	ctx    context.Context
	ticket string
	texts  []string
	done   chan localResult
}

type localResult struct {
	texts []string
	err   error
}

func newLocalBridge() *localBridge { return &localBridge{} }

func (b *localBridge) translate(ctx context.Context, texts []string) ([]string, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if len(texts) == 0 || len(texts) > 8 {
		return nil, errors.New("브라우저에 전달할 번역 문구 수가 올바르지 않습니다.")
	}
	wait, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()
	req := &localBatch{ctx: wait, ticket: rand.Text(), texts: slices.Clone(texts), done: make(chan localResult, 1)}
	b.mu.Lock()
	if b.pending != nil && b.pending.ctx.Err() == nil {
		b.mu.Unlock()
		return nil, errors.New("브라우저에서 이전 문구를 번역하고 있습니다.")
	}
	b.pending = req
	b.mu.Unlock()
	select {
	case answer := <-req.done:
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return answer.texts, answer.err
	case <-wait.Done():
		b.mu.Lock()
		if b.pending == req {
			b.pending = nil
		}
		b.mu.Unlock()
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, errors.New("브라우저에서 2분 동안 응답이 없습니다. 번역 탭을 열고 다시 시도하세요.")
	}
}

func (b *localBridge) poll() (string, []string) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if req := b.pending; req != nil && req.ctx.Err() == nil {
		return req.ticket, slices.Clone(req.texts)
	}
	return "", nil
}

func (b *localBridge) reply(ticket string, results []string, failed bool) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	req := b.pending
	if req == nil || req.ticket != ticket || req.ctx.Err() != nil {
		return errors.New("만료되었거나 이미 처리된 브라우저 번역 요청입니다.")
	}
	// Consume the ticket before releasing the lock. Only this call can send
	// to the single-slot channel, even when two tabs post the same reply.
	b.pending = nil
	if failed {
		req.done <- localResult{err: errors.New("브라우저 번역에 실패했습니다. 언어 팩을 확인하거나 다른 번역 방식을 선택하세요.")}
		return nil
	}
	texts, err := validateLocal(results, len(req.texts))
	req.done <- localResult{texts, err}
	return err
}

func validateLocal(results []string, want int) ([]string, error) {
	invalid := errors.New("브라우저 번역 결과가 비어 있거나 문구 수 또는 형식이 올바르지 않습니다.")
	if len(results) != want {
		return nil, invalid
	}
	clean := make([]string, want)
	for i, s := range results {
		if len(s) > 8192 || strings.IndexFunc(s, func(r rune) bool {
			return unicode.IsControl(r) || r == '\u2028' || r == '\u2029' || r == utf8.RuneError
		}) != -1 {
			return nil, invalid
		}
		clean[i] = strings.TrimSpace(s)
		if clean[i] == "" {
			return nil, invalid
		}
	}
	return clean, nil
}
