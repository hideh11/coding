package main

import (
	"context"
	"errors"
	"unicode/utf8"
)

// Keep only confirmed translations in plan.cache. Failed source text is
// remembered separately, so returning it unchanged never counts as success.
type translationPass struct {
	work      *plan
	progress  *Progress
	failed    map[string]string
	translate translateFunc
	update    func(bool)
}

func (work *plan) startProgress() Progress {
	p := work.scan.clone()
	p.Translated = len(work.cache)
	p.Retrying = len(work.retry) > 0
	for s := range work.retry {
		if _, ok := work.cache[s]; !ok {
			p.RetryTotal++
		}
	}
	return p
}

func batchSize(engine string, pending []string) int {
	switch engine {
	case "local":
		return min(8, len(pending))
	case "cloud":
		size := utf8.RuneCountInString(pending[0])
		count := 1
		for count < len(pending) && count < 100 {
			size += utf8.RuneCountInString(pending[count])
			if size > 4000 {
				break
			}
			count++
		}
		return count
	}
	return 1
}

// The next reply must have exactly one slot per source. Never guess which
// original a translation belongs to when a slot is missing. Local requests
// can be split without re-billing an external translation provider.
func (pass *translationPass) request(ctx context.Context, batch []string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if pass.translate == nil {
		return errors.New("번역기가 설정되지 않았습니다.")
	}
	results, err := pass.translate(ctx, batch)
	if ctx.Err() != nil {
		return ctx.Err()
	}
	if err != nil && !errors.Is(err, errBadTranslation) {
		// Cancellation, unavailable sessions, transport, quota and
		// credential failures need user action, not thousands of retries.
		return err
	}
	if err != nil || len(results) != len(batch) {
		if len(batch) > 1 && pass.work.opts.Engine == "local" {
			at := len(batch) / 2
			if err := pass.request(ctx, batch[:at]); err != nil {
				return err
			}
			return pass.request(ctx, batch[at:])
		}
		results = make([]string, len(batch))
	}
	p := pass.progress
	for i, s := range batch {
		if target := cleanTranslation(results[i]); target != "" {
			pass.work.cache[s] = target
		} else {
			pass.keepOriginal(s, p.Current)
		}
		if p.Retrying {
			p.RetryDone++
		}
	}
	pass.update(false)
	return nil
}

func (pass *translationPass) keepOriginal(s, path string) {
	pass.failed[s] = path
	p := pass.progress
	p.Untranslated++
	if len(p.FailureSample) < 10 {
		p.FailureSample = append(p.FailureSample, Sample{Path: path, Source: s, Failed: true})
	}
}
