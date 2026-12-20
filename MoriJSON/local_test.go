package main

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"
	"testing/synctest"
	"time"
)

func startLocalTest(t *testing.T, b *localBridge, ctx context.Context, texts ...string) (string, <-chan localResult) {
	t.Helper()
	done := make(chan localResult, 1)
	go func() {
		out, err := b.translate(ctx, texts)
		done <- localResult{out, err}
	}()
	synctest.Wait()
	id, got := b.poll()
	if id == "" || !slices.Equal(got, texts) {
		t.Fatal("missing pending request", id, got)
	}
	got[0] = "changed"
	if again, got := b.poll(); again != id || !slices.Equal(got, texts) {
		t.Fatal("inconsistent poll")
	}
	return id, done
}

func TestLocalTicket(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := newLocalBridge()
		if id, s := b.poll(); id != "" || len(s) != 0 {
			t.Fatal("unexpected request")
		}
		if err := b.reply("", nil, false); err == nil {
			t.Fatal("accepted empty ticket")
		}
		last := ""
		for range 3 {
			id, done := startLocalTest(t, b, t.Context(), "おはよう", "こんにちは")
			if id == last || b.reply(last, nil, true) == nil {
				t.Fatal("stale reply")
			}
			if _, err := b.translate(t.Context(), []string{"別"}); err == nil {
				t.Fatal("overwrote active request")
			}
			values := []string{" 좋은 아침 ", "안녕하세요"}
			if err := b.reply(id, values, false); err != nil {
				t.Fatal(err)
			}
			values[1] = "changed"
			if err := b.reply(id, values, false); err == nil {
				t.Fatal("accepted duplicate")
			}
			if next, _ := b.poll(); next != "" {
				t.Fatal("ticket still visible")
			}
			if got := <-done; got.err != nil || !slices.Equal(got.texts, []string{"좋은 아침", "안녕하세요"}) {
				t.Fatal(got)
			}
			last = id
		}
	})
}

func TestLocalCancelledAndTimeout(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := newLocalBridge()
		ctx, cancel := context.WithCancel(t.Context())
		id, done := startLocalTest(t, b, ctx, "日本語")
		cancel()
		if b.reply(id, []string{"일본어"}, false) == nil {
			t.Fatal("accepted canceled reply")
		}
		if got := <-done; !errors.Is(got.err, context.Canceled) {
			t.Fatal(got)
		}
		if _, err := b.translate(ctx, []string{"日本語"}); !errors.Is(err, context.Canceled) {
			t.Fatal(err)
		}
		start := time.Now()
		id, done = startLocalTest(t, b, t.Context(), "日本語")
		got := <-done
		if time.Since(start) != 2*time.Minute || got.err == nil || !strings.Contains(got.err.Error(), "2분") {
			t.Fatal(got)
		}
		if ticket, _ := b.poll(); ticket != "" || b.reply(id, nil, true) == nil {
			t.Fatal("expired request")
		}
	})
}

func TestLocalFailureAndBadData(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := newLocalBridge()
		for _, in := range [][]string{nil, make([]string, 9)} {
			if _, err := b.translate(t.Context(), in); err == nil {
				t.Fatal("bad batch size")
			}
		}
		id, done := startLocalTest(t, b, t.Context(), "日本語")
		if err := b.reply(id, nil, true); err != nil {
			t.Fatal(err)
		}
		if got := <-done; got.err == nil || errors.Is(got.err, errBadTranslation) || got.texts != nil {
			t.Fatal(got)
		}
		for _, bad := range [][]string{nil, {"하나", "둘"}} {
			id, done := startLocalTest(t, b, t.Context(), "日本語")
			if err := b.reply(id, bad, false); err != nil {
				t.Fatal("failed to acknowledge ticket", err)
			}
			if got := <-done; !errors.Is(got.err, errBadTranslation) || got.texts != nil {
				t.Fatal(got)
			}
		}
	})
}

func TestLocalPreservesValidNeighbours(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := newLocalBridge()
		for _, bad := range []string{"", " ", "줄\n바꿈", "줄\u2028바꿈", "\x00", "\xff", "\ufffd", strings.Repeat("a", 8193)} {
			id, done := startLocalTest(t, b, t.Context(), "はい", "日本語", "いいえ")
			if err := b.reply(id, []string{" 네 ", bad, "아니요"}, false); err != nil {
				t.Fatal(err)
			}
			if got := <-done; got.err != nil || !slices.Equal(got.texts, []string{"네", "", "아니요"}) {
				t.Fatal(got)
			}
		}
		id, done := startLocalTest(t, b, t.Context(), "日本語")
		if err := b.reply(id, []string{""}, false); err != nil {
			t.Fatal(err)
		}
		if got := <-done; got.err != nil || !slices.Equal(got.texts, []string{""}) {
			t.Fatal(got)
		}
	})
}

func TestLocalRacingReplies(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := newLocalBridge()
		id, done := startLocalTest(t, b, t.Context(), "日本語")
		replies := make(chan error, 12)
		for range cap(replies) {
			go func() {
				b.poll()
				replies <- b.reply(id, []string{"일본어"}, false)
			}()
		}
		accepted := 0
		for range cap(replies) {
			if <-replies == nil {
				accepted++
			}
		}
		if got := <-done; got.err != nil || accepted != 1 {
			t.Fatal(got, accepted)
		}
	})
}
