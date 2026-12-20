package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Never re-marshal a document. Even a round trip with json.Number can discard
// duplicate keys, indentation, or escape spellings. Only patch translated spans.
func transform(src []byte, opts Options, visit func(string) (string, error)) ([]byte, int, error) {
	body := bytes.TrimPrefix(src, []byte{0xef, 0xbb, 0xbf})
	if !utf8.Valid(body) {
		return nil, 0, errors.New("UTF-8 형식이 아닙니다")
	}
	if !json.Valid(body) {
		var raw json.RawMessage
		err := json.Unmarshal(body, &raw)
		var syntax *json.SyntaxError
		if errors.As(err, &syntax) {
			return nil, 0, fmt.Errorf("JSON 문법 오류 (%d번째 바이트)", syntax.Offset)
		}
		return nil, 0, errors.New("JSON 문법 오류")
	}
	// encoding/json silently substitutes U+FFFD for orphaned surrogate escapes.
	// Detect these before the first call to a translation provider.
	if !pairedSurrogates(body) {
		return nil, 0, errors.New("JSON의 유니코드 이스케이프 쌍이 올바르지 않습니다")
	}

	skipKeys := map[string]bool{}
	for _, key := range opts.SkipKeys {
		skipKeys[strings.ToLower(key)] = true
	}

	var result bytes.Buffer
	count, copied, excludedDepth := 0, 0, 0
	skipNext := false
	for i := 0; i < len(src); i++ {
		switch src[i] {
		case '{', '[':
			if skipNext || excludedDepth > 0 {
				excludedDepth++
			}
			skipNext = false
		case '}', ']':
			if excludedDepth > 0 {
				excludedDepth--
			}
			skipNext = false
		case ',':
			skipNext = false
		case '"':
			start := i + 1
			// All strings have already been validated, including skipped keys.
			escaped := false
			for i++; src[i] != '"'; i++ {
				if src[i] == '\\' {
					escaped = true
					i++
				}
			}
			if excludedDepth > 0 || skipNext {
				skipNext = false
				continue
			}
			after := bytes.TrimLeft(src[i+1:], " \t\r\n")
			isKey := len(after) != 0 && after[0] == ':'
			if isKey && len(skipKeys) == 0 {
				continue
			}
			var plain string
			if escaped {
				if err := json.Unmarshal(src[start-1:i+1], &plain); err != nil {
					return nil, count, err
				}
			} else {
				plain = string(src[start:i])
			}
			if isKey {
				skipNext = skipKeys[strings.ToLower(plain)]
				continue
			}
			if !hasJapanese(plain, opts.Kanji) || looksLikeFile(plain) {
				continue
			}

			// Map each successive decoded byte offset to an offset in the
			// original literal, preserving every untouched escape in between.
			raw, decoded := start, 0
			offset := func(n int) int {
				if !escaped {
					return start + n
				}
				for decoded < n {
					if src[raw] != '\\' {
						raw++
						decoded++
					} else if src[raw+1] != 'u' {
						raw += 2
						decoded++
					} else {
						_, width := utf8.DecodeRuneInString(plain[decoded:])
						raw += 6
						if width == 4 {
							raw += 6 // UTF-16 surrogate pair
						}
						decoded += width
					}
				}
				return raw
			}
			selected := false
			err := eachPhrase(plain, opts.Kanji, func(a, b int) error {
				if !selected {
					count++
					selected = true
				}
				source := plain[a:b]
				target, err := visit(source)
				if err != nil {
					return err
				}
				if target == source {
					return nil
				}
				if strings.TrimSpace(target) == "" || !utf8.ValidString(target) {
					return errors.New("번역 결과가 비어 있거나 잘못된 UTF-8입니다")
				}
				encoded, err := json.Marshal(target)
				if err != nil {
					return err
				}
				result.Write(src[copied:offset(a)])
				result.Write(encoded[1 : len(encoded)-1])
				copied = offset(b)
				return nil
			})
			if err != nil {
				return nil, count, err
			}
		}
	}
	if copied == 0 {
		return src, count, nil
	}
	result.Write(src[copied:])
	return result.Bytes(), count, nil
}

// The caller has verified JSON syntax. Only D800..DFFF need special handling.
func pairedSurrogates(body []byte) bool {
	for i := 0; i < len(body); i++ {
		if body[i] != '\\' {
			continue
		}
		i++
		if body[i] != 'u' || body[i+1]|32 != 'd' {
			continue
		}
		switch body[i+2] | 32 {
		case '8', '9', 'a', 'b':
			if i+10 >= len(body) || body[i+5] != '\\' || body[i+6] != 'u' ||
				body[i+7]|32 != 'd' || body[i+8]|32 < 'c' || body[i+8]|32 > 'f' {
				return false
			}
			i += 10
		case 'c', 'd', 'e', 'f':
			return false
		}
	}
	return true
}

func hasJapanese(s string, kanji bool) bool {
	for _, r := range s {
		if r < utf8.RuneSelf {
			continue
		}
		if unicode.Is(unicode.Hiragana, r) || unicode.Is(unicode.Katakana, r) ||
			(kanji && unicode.Is(unicode.Han, r)) {
			return true
		}
	}
	return false
}

// Data and markup are copied locally, outside translation requests.
const assetSuffix = `(?i:\.(?:avif|bmp|gif|ico|jpe?g|png|svg|tiff?|webp|wav|flac|m4a|aac|ogg|mp3|mp4|avi|webm|mkv|ttf|woff2?|otf|rpgmvp|rpgmvo|rpgmvm|rvdata2?|rxdata|json|csv|txt|ya?ml|xml|html?|css|js|lua|dll|exe|zip|pdf))\b`

var fileEnding = regexp.MustCompile(assetSuffix + "$")
var pathPrefix = regexp.MustCompile(`^(?:[a-zA-Z]:[\\/]|\\\\[^\\/]+[\\/]|(?:\.{1,2}|~)[\\/]|/[^/]|[A-Za-z0-9_.-]+/[^/\s]+$|[\p{L}\p{N}_.-]+\\[\p{Han}\p{Hiragana}\p{Katakana}])`)

func looksLikeFile(s string) bool {
	s = strings.TrimSpace(s)
	if strings.ContainsAny(s, "\r\n<>\"|{}") {
		return false
	}
	if pathPrefix.MatchString(s) {
		return true
	}
	return fileEnding.MatchString(s) && !strings.ContainsAny(s, "。！？[]")
}

const assetName = `[\p{L}\p{N}_.@~+%-]+`

var protectedText = regexp.MustCompile(strings.Join([]string{
	`[\x00-\x1f\x7f\x{0085}\x{2028}\x{2029}]`,
	`(?i:https?://|ftp://|www\.|mailto:)[^\s\p{Z}<>"'、。！？「」【】]+`,
	`(?:[A-Za-z]:)?[\\/]{0,2}(?:` + assetName + `[\\/])*` + assetName + assetSuffix,
	`(?:[a-zA-Z_][\w.-]*|\.{1,2}|~)(?:/` + assetName + `)+`,
	`/`, // Preserve the separator in choices such as はい/いいえ.
	`\\+(?:[a-zA-Z]+(?:\[[^\]\r\n]*\])*|[{}$.!|><^%])?`,
	`(?:\$|%|#|@)?\{\{?[^{}\r\n]*\}\}?`,
	`%(?:%|[A-Za-z_][A-Za-z0-9_]*%|(?:\d+\$|\([^)\r\n]+\))?[-+#0 ]*\d*(?:\.\d+)?(?:hh?|ll?|[jztL])?[diuoxXfFeEgGaAcCsSpn]|\d+)`,
	`<!--(?s:.*?)-->|<(?:[^<>"']|"[^"]*"|'[^']*')+>`,
	`&(?:#[0-9]+|#[xX][0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);`,
}, "|"))

func eachPhrase(s string, kanji bool, apply func(int, int) error) error {
	for pos := 0; pos < len(s); {
		end, next := len(s), len(s)
		if span := protectedText.FindStringIndex(s[pos:]); span != nil {
			end, next = pos+span[0], pos+span[1]
		}
		for pos < end {
			cut := pos + phraseLength(s[pos:end])
			text := strings.TrimLeftFunc(s[pos:cut], unicode.IsSpace)
			start := cut - len(text)
			text = strings.TrimRightFunc(text, unicode.IsSpace)
			if hasJapanese(text, kanji) {
				if err := apply(start, start+len(text)); err != nil {
					return err
				}
			}
			pos = cut
		}
		pos = next
	}
	return nil
}

func phraseLength(s string) int {
	const maxBytes = 1000
	if len(s) <= maxBytes {
		return len(s)
	}
	i, sentence, word := 0, 0, 0
	for i < maxBytes {
		r, width := utf8.DecodeRuneInString(s[i:])
		if i+width > maxBytes {
			break
		}
		i += width
		if strings.ContainsRune("。！？!?", r) {
			sentence = i
		} else if unicode.IsSpace(r) || strings.ContainsRune("、，,", r) {
			word = i
		}
	}
	if sentence >= maxBytes/3 {
		return sentence
	}
	if word >= maxBytes/3 {
		return word
	}
	return i
}
