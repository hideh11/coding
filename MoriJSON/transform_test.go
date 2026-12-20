package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"reflect"
	"strings"
	"testing"
	"unicode/utf8"
)

func TestTransformSpans(t *testing.T) {
	raw := "\ufeff{\r\n" + ` "\u540D" : ["\u0020\u3053んにちは\u000a\uD83D\uDE00\t日本語","\\C[2]こんにちは\\C[0]","\\V[1] ${name} %1$s %02d {名前} {{名前}}", "\u002F"], "名前":9007199254740993, "名前":-0.0012300e+003 }` + "\n"
	want := strings.NewReplacer(`\u3053んにちは`, "안녕하세요", "こんにちは", "안녕하세요", "日本語", "일본어").Replace(raw)
	lookup := func(phrase string) (string, error) {
		switch phrase {
		case "こんにちは":
			return "안녕하세요", nil
		case "日本語":
			return "일본어", nil
		default:
			t.Fatalf("unexpected phrase %q", phrase)
			return "", nil
		}
	}
	out, count, err := transform([]byte(raw), Options{Kanji: true}, lookup)
	if err != nil || count != 2 || string(out) != want {
		t.Fatalf("count=%d err=%v\nwant %q\n got %q", count, err, want, out)
	}
}

func TestTransformSkipNestedKeys(t *testing.T) {
	raw := `{"ID":{"a":"秘密の場所","sub":["名前",{"label":"文字"}]},"id":true,"\u0069D":"ここ","x":["はい",{"ID":["名前"],"label":"いいえ"}],"secret":[1,2,3],"次":"テスト"}`
	opts := Options{Kanji: true, SkipKeys: []string{"iD", "SECRET"}}
	var seen []string
	out, count, err := transform([]byte(raw), opts, func(s string) (string, error) {
		seen = append(seen, s)
		return s, nil
	})
	if err != nil || count != 3 || string(out) != raw ||
		!reflect.DeepEqual(seen, []string{"はい", "いいえ", "テスト"}) {
		t.Fatalf("count=%d err=%v got %q out %q", count, err, seen, out)
	}
}

func TestTransformProtection(t *testing.T) {
	for _, pair := range [][2]string{
		{`\C[2]赤い\C[0]色\V[1]です。`, `\C[2]한\C[0]한\V[1]한`},
		{`<b title="名前 > 年齢">こんにちは</b> &amp; <i>世界</i>`, `<b title="名前 > 年齢">한</b> &amp; <i>한</i>`},
		{`名前は{name}、${user.id}さん。%sが%1$d回`, `한{name}、${user.id}한%s한%1$d한`},
		{"\t 全角　\r\n　改行\n\n", "\t 한　\r\n　한\n\n"},
		{`名前\n次の行\!\|\.\^`, `한\n한\!\|\.\^`},
		{`こんにちは https://example.org/日本語?q=猫#犬 またね`, `한 https://example.org/日本語?q=猫#犬 한`},
		{`読込 画像/日本語.png 完了`, `한 画像/日本語.png 한`},
		{`読込 画像\日本語.png 完了`, `한 画像\日本語.png 한`},
		{`読込 img/背景 完了`, `한 img/背景 한`},
		{`はい/いいえ`, `한/한`},
		{`設定/保存/終了`, `한/한/한`},
		{`..\素材\画像`, `..\素材\画像`},
		{`\\server\新規 画像\日本語`, `\\server\新規 画像\日本語`},
		{`背景\景色`, `背景\景色`},
		{`C:\顔グラ\新規 画像.PNG`, `C:\顔グラ\新規 画像.PNG`},
		{`音楽.ogg`, `音楽.ogg`},
		{`こんにちは\V[4] %1 %2 %s %1$s %02d %% %(user)s {0} {{名前}} ${name}`, `한\V[4] %1 %2 %s %1$s %02d %% %(user)s {0} {{名前}} ${name}`},
		{`おはよう<!--例文-->ございます`, `한<!--例文-->한`},
	} {
		raw, _ := json.Marshal(pair[0])
		out, _, err := transform(raw, Options{Kanji: true}, func(s string) (string, error) {
			return "한", nil
		})
		var got string
		if err != nil || json.Unmarshal(out, &got) != nil || got != pair[1] {
			t.Errorf("input %q, got %q, want %q, err=%v", pair[0], got, pair[1], err)
		}
	}
}

func TestTransformJapaneseDetection(t *testing.T) {
	src := []byte(`["テスト","みどり","ｶﾀｶﾅ","漢字","English","한국어","123","🚀","\uD841\uDF0E"]`)
	for mode, n := range map[bool]int{false: 3, true: 5} {
		out, count, err := transform(src, Options{Kanji: mode}, func(s string) (string, error) { return s, nil })
		if err != nil || count != n || !bytes.Equal(out, src) {
			t.Errorf("kanji=%v count=%d want=%d err=%v", mode, count, n, err)
		}
	}
}

func TestTransformRejectBeforeCallback(t *testing.T) {
	for _, input := range []string{
		`["こんにちは",]`, `["こんにちは","\uD800"]`, `["こんにちは","\uDC00"]`,
		`["こんにちは",{"\uD800\uD800":false}]`, `"こんにちは" "終"`,
		`["こんにちは","` + string([]byte{0xff}) + `"]`, "{}\x00", "",
	} {
		out, _, err := transform([]byte(input), Options{Kanji: true}, func(string) (string, error) {
			t.Fatalf("visited invalid document %q", input)
			return "", nil
		})
		if err == nil || out != nil {
			t.Errorf("expected rejection of %q", input)
		}
	}
}

func TestTransformFailureAndEscaping(t *testing.T) {
	failure := errors.New("test failure")
	for _, trans := range []string{"", "   ", string([]byte{0x80}), "fail"} {
		out, _, err := transform([]byte(`["あ","い"]`), Options{}, func(s string) (string, error) {
			if s == "あ" {
				return "성공", nil
			}
			if trans == "fail" {
				return "", failure
			}
			return trans, nil
		})
		if err == nil || out != nil || trans == "fail" && !errors.Is(err, failure) {
			t.Errorf("result %q err=%v", out, err)
		}
	}
	translated := "따옴표 \" 역슬래시 \\ 줄바꿈 \n <&> \x00"
	out, n, err := transform([]byte(`"あ"`), Options{}, func(string) (string, error) { return translated, nil })
	var got string
	if err != nil || n != 1 || json.Unmarshal(out, &got) != nil || got != translated {
		t.Errorf("got %q n=%d err=%v", out, n, err)
	}
}

func TestTransformLongValues(t *testing.T) {
	source := strings.Repeat("あ", 210) + "。" + strings.Repeat("か🚀", 801)
	src, _ := json.Marshal(source)
	var parts []string
	out, n, err := transform(src, Options{}, func(s string) (string, error) {
		if !utf8.ValidString(s) || len(s) > 1000 {
			t.Fatalf("invalid chunk of %d bytes", len(s))
		}
		parts = append(parts, s)
		return s, nil
	})
	if err != nil || n != 1 || !bytes.Equal(src, out) || len(parts) < 2 ||
		!strings.HasSuffix(parts[0], "。") || strings.Join(parts, "") != source {
		t.Fatalf("lossy split: count=%d, parts=%d, err=%v", n, len(parts), err)
	}
}

func FuzzTransform(f *testing.F) {
	for _, example := range []string{
		`"\u3053\u3093\u306b\u3061\u306f"`,
		`{"name":"\ud83d\ude00\t川\n天","名前":"\u003cstrong\u003e梅\u003c/strong\u003e"}`,
		`["あ","\uD800"]`, `["あ","\\uD800"]`, `[{"\u540d":"名前"},"日本語",1.50]`,
		`"\\C[2]赤い\\C[0]色\\V[1]です。"`, `"太陽/設定/保存"`,
	} {
		f.Add([]byte(example))
	}
	f.Fuzz(func(t *testing.T, src []byte) {
		opts := Options{Kanji: true, SkipKeys: []string{"name"}}
		unchanged, n, err := transform(src, opts, func(s string) (string, error) {
			if len(s) > 1000 || !utf8.ValidString(s) || !hasJapanese(s, true) {
				t.Fatalf("invalid translation request %q", s)
			}
			return s, nil
		})
		if err != nil {
			return
		}
		if !bytes.Equal(unchanged, src) {
			t.Fatal("no-op translation changed source bytes")
		}
		out, m, err := transform(src, opts, func(string) (string, error) {
			return "번역 \"\\\r\n", nil
		})
		if err != nil || m != n || !json.Valid(bytes.TrimPrefix(out, []byte{0xef, 0xbb, 0xbf})) {
			t.Fatalf("invalid output %q, err=%v", out, err)
		}
	})
}
