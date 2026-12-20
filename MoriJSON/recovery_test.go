package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

func noReport(Progress) {}

func TestPartialThenRetryOnlyRemaining(t *testing.T) {
	for _, engine := range []string{"local", "cloud", "web"} {
		t.Run(engine, func(t *testing.T) {
			src := map[string]string{
				"a.json": `{"n":1.00e+2,"n":false,"s":"はい\n\u3044いえ\\C[0]こんにちは"}`,
				"b.json": `["はい","いいえ","おやすみ","おやすみ"]`,
				"c.json": `{"last":"さようなら"}`,
			}
			root := fixtureFolder(t, src)
			work, err := scanFolder(t.Context(), root, Options{Engine: engine}, noReport)
			if err != nil {
				t.Fatal(err)
			}
			words := map[string]string{"はい": "예", "いいえ": "", "こんにちは": "안녕하세요", "おやすみ": "\n", "さようなら": "잘 가요"}
			run := func(want ...string) Progress {
				t.Helper()
				var got []string
				p, err := work.apply(t.Context(), func(_ context.Context, batch []string) ([]string, error) {
					got = append(got, batch...)
					var results []string
					for _, s := range batch {
						results = append(results, words[s])
					}
					return results, nil
				}, noReport)
				if err != nil || !slices.Equal(got, want) || p.Failed != 0 || p.Done != 3 || p.Translated+p.Untranslated != 5 {
					t.Fatalf("requests = %q, want %q, progress=%+v err=%v", got, want, p, err)
				}
				return p
			}
			first := run("はい", "いいえ", "こんにちは", "おやすみ", "さようなら")
			if first.Retrying || first.Untranslated != 2 || len(first.FailureSample) != 2 || first.PartialFiles != 2 || !first.Samples[1].Failed || first.FailureSample[1].Path != "b.json" {
				t.Fatal(first)
			}
			part := map[string]string{
				"a.json": `{"n":1.00e+2,"n":false,"s":"예\n\u3044いえ\\C[0]안녕하세요"}`,
				"b.json": `["예","いいえ","おやすみ","おやすみ"]`,
				"c.json": `{"last":"잘 가요"}`,
			}
			expectFiles(t, first.Output, part)
			words["いいえ"] = "아니요"
			second := run("いいえ", "おやすみ")
			if !second.Retrying || second.RetryTotal != 2 || second.RetryDone != 2 || second.PartialFiles != 1 || second.Untranslated != 1 || second.Samples[1].Failed {
				t.Fatal(second)
			}
			words["おやすみ"] = "잘 자요"
			last := run("おやすみ")
			if last.Output == first.Output || last.Output == second.Output || first.Output == second.Output || last.RetryTotal != 1 || last.RetryDone != 1 || last.Translated != 5 || len(work.retry) != 0 {
				t.Fatal(last)
			}
			expectFiles(t, root, src)
			expectFiles(t, first.Output, part)
			expectFiles(t, second.Output, map[string]string{"b.json": `["예","아니요","おやすみ","おやすみ"]`})
			expectFiles(t, last.Output, map[string]string{
				"a.json": `{"n":1.00e+2,"n":false,"s":"예\n아니요\\C[0]안녕하세요"}`,
				"b.json": `["예","아니요","잘 자요","잘 자요"]`,
				"c.json": part["c.json"],
			})
		})
	}
}

func TestMisalignedBatchDoesNotShiftTargets(t *testing.T) {
	for _, engine := range []string{"local", "cloud"} {
		t.Run(engine, func(t *testing.T) {
			const src = `["はい","いいえ","ありがとう"]`
			root := fixtureFolder(t, map[string]string{"a.json": src})
			calls := 0
			p, err := runFolder(t.Context(), root, Options{Engine: engine}, false, func(_ context.Context, batch []string) ([]string, error) {
				calls++
				if slices.Contains(batch, "いいえ") {
					if len(batch) == 1 {
						return nil, errBadTranslation
					}
					return []string{"wrong slot"}, nil
				}
				return []string{map[string]string{"はい": "예", "ありがとう": "감사합니다"}[batch[0]]}, nil
			}, noReport)
			if err != nil || p.Done != 1 || p.PartialFiles != 1 {
				t.Fatal(p, err)
			}
			if engine == "local" {
				if calls != 5 || p.Untranslated != 1 {
					t.Fatal(calls, p)
				}
				expectFiles(t, p.Output, map[string]string{"a.json": `["예","いいえ","감사합니다"]`})
			} else {
				if calls != 1 || p.Untranslated != 3 {
					t.Fatal(calls, p)
				}
				expectFiles(t, p.Output, map[string]string{"a.json": src})
			}
		})
	}
}

func TestRetryKeepsMissingSourcesAndRejectsNewText(t *testing.T) {
	src := map[string]string{"a.json": `"こんにちは"`, "b.json": `"いいえ"`}
	root := fixtureFolder(t, src)
	work, err := scanFolder(t.Context(), root, Options{Engine: "web"}, noReport)
	if err != nil {
		t.Fatal(err)
	}
	write := func(name, value string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(root, name), []byte(value), 0600); err != nil {
			t.Fatal(err)
		}
	}
	write("b.json", `"別"`)
	first, err := work.apply(t.Context(), func(_ context.Context, b []string) ([]string, error) { return []string{""}, nil }, noReport)
	if err != nil || first.Failed != 1 || first.Untranslated != 1 || first.Translated != 0 {
		t.Fatal(first, err)
	}
	write("b.json", src["b.json"])
	write("a.json", `"違う"`)
	blocked, err := work.apply(t.Context(), func(_ context.Context, b []string) ([]string, error) {
		t.Fatal("unexpected retry", b)
		return nil, nil
	}, noReport)
	if err != nil || blocked.Untranslated != 1 || blocked.Failed != 2 || len(work.retry) != 1 {
		t.Fatal(blocked, err)
	}
	write("a.json", src["a.json"])
	last, err := work.apply(t.Context(), func(_ context.Context, b []string) ([]string, error) {
		if !slices.Equal(b, []string{"こんにちは"}) {
			t.Fatal(b)
		}
		return []string{"안녕하세요"}, nil
	}, noReport)
	if err != nil || last.Failed != 1 || last.Translated != 1 || last.Untranslated != 0 {
		t.Fatal(last, err)
	}
	expectFiles(t, last.Output, map[string]string{"a.json": `"안녕하세요"`})
	expectAbsent(t, filepath.Join(last.Output, "b.json"))
}

func TestRetryAfterInterruption(t *testing.T) {
	original := map[string]string{"a.json": `["はい","いいえ","こんにちは"]`}
	root := fixtureFolder(t, original)
	work, err := scanFolder(t.Context(), root, Options{Engine: "web"}, noReport)
	if err != nil {
		t.Fatal(err)
	}
	first, err := work.apply(t.Context(), func(_ context.Context, in []string) ([]string, error) { return []string{""}, nil }, noReport)
	if err != nil || first.Untranslated != 3 || first.Done != 1 {
		t.Fatal(first, err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	stop, err := work.apply(ctx, func(_ context.Context, in []string) ([]string, error) {
		if in[0] == "はい" {
			return []string{"예"}, nil
		}
		cancel()
		return nil, ctx.Err()
	}, noReport)
	if !errors.Is(err, context.Canceled) || stop.Translated != 1 || stop.Done != 0 {
		t.Fatal(stop, err)
	}
	var sent []string
	last, err := work.apply(t.Context(), func(_ context.Context, in []string) ([]string, error) {
		sent = append(sent, in...)
		return []string{"번역"}, nil
	}, noReport)
	if err != nil || last.Translated != 3 || last.RetryTotal != 2 || !slices.Equal(sent, []string{"いいえ", "こんにちは"}) {
		t.Fatal(last, sent, err)
	}
	expectFiles(t, first.Output, original)
	expectFiles(t, last.Output, map[string]string{"a.json": `["예","번역","번역"]`})
}

func TestMoreFailuresThanPreview(t *testing.T) {
	var vals []string
	for i := 0; i < 17; i++ {
		vals = append(vals, fmt.Sprintf(`"ことば%d"`, i))
	}
	root := fixtureFolder(t, map[string]string{"a.json": "[" + strings.Join(vals, ",") + "]"})
	work, err := scanFolder(t.Context(), root, Options{Engine: "local"}, noReport)
	if err != nil {
		t.Fatal(err)
	}
	first, err := work.apply(t.Context(), func(_ context.Context, in []string) ([]string, error) { return make([]string, len(in)), nil }, noReport)
	if err != nil || first.Untranslated != 17 || len(first.FailureSample) != 10 || len(work.retry) != 17 {
		t.Fatal(first, err)
	}
	last, err := work.apply(t.Context(), func(_ context.Context, in []string) ([]string, error) {
		out := make([]string, len(in))
		for i := range out {
			out[i] = "성공"
		}
		return out, nil
	}, noReport)
	if err != nil || last.Translated != 17 || last.RetryDone != 17 || last.Untranslated != 0 {
		t.Fatal(last, err)
	}
}

// Exercise the same scan / start / next / reply calls used by the UI.
// A new attempt must reject stale tabs and preserve earlier output.
func TestSessionRetryUsesFreshID(t *testing.T) {
	app := newApp()
	root := fixtureFolder(t, map[string]string{"file.json": `["はい","いいえ","はい"]`})
	send := func(c command) any {
		t.Helper()
		v, err := app.handle(c)
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	waitFor := func(phase string) view {
		t.Helper()
		for range 3000 {
			s := send(command{Action: "status"}).(view)
			if s.Phase == phase {
				return s
			}
			time.Sleep(time.Millisecond)
		}
		t.Fatal("expected", phase, send(command{Action: "status"}))
		return view{}
	}
	translate := func(id string, want, results []string) {
		t.Helper()
		send(command{Action: "start", ID: id})
		for range 3000 {
			req := send(command{Action: "next", ID: id}).(map[string]any)
			if ticket, ok := req["Ticket"].(string); ok && ticket != "" {
				if !slices.Equal(req["Texts"].([]string), want) {
					t.Fatal(req)
				}
				send(command{Action: "reply", ID: id, Ticket: ticket, Results: results})
				return
			}
			time.Sleep(time.Millisecond)
		}
		t.Fatal("no browser request")
	}
	send(command{Action: "scan", Root: root, Options: Options{Engine: "local"}})
	ready := waitFor("ready")
	translate(ready.ID, []string{"はい", "いいえ"}, []string{"예", ""})
	partial := waitFor("partial")
	if partial.ID == "" || partial.ID == ready.ID || partial.Untranslated != 1 || partial.Done != 1 {
		t.Fatal(partial)
	}
	if _, err := app.handle(command{Action: "start", ID: ready.ID}); err == nil {
		t.Fatal("stale id accepted")
	}
	translate(partial.ID, []string{"いいえ"}, []string{"아니요"})
	done := waitFor("done")
	if done.ID != "" || done.Translated != 2 || done.RetryDone != 1 || done.Untranslated != 0 {
		t.Fatal(done)
	}
	if _, err := app.handle(command{Action: "start", ID: partial.ID}); err == nil {
		t.Fatal("completed id accepted")
	}
	expectFiles(t, partial.Output, map[string]string{"file.json": `["예","いいえ","예"]`})
	expectFiles(t, done.Output, map[string]string{"file.json": `["예","아니요","예"]`})
}
