package main

import (
	"context"
	"errors"
	"net/netip"
	"regexp"
	"strings"
	"time"
	"unicode"
)

type phone struct {
	Serial string `json:"serial"`
	Model  string `json:"model"`
}

// Manual connections are restricted to canonical RFC 1918 IPv4 endpoints.
// In particular, never let adb resolve user-supplied names or assume port 5555.
func localAddress(address string) bool {
	ap, err := netip.ParseAddrPort(address)
	return err == nil && ap.Addr().Is4() && ap.Addr().IsPrivate() &&
		ap.Port() != 0 && ap.String() == address
}

var (
	pairingCode = regexp.MustCompile(`^[0-9]{6}$`)
	mdnsSerial  = regexp.MustCompile(`^adb-[a-zA-Z0-9_-]{1,59}\._adb-tls-connect\._tcp(\.local)?\.?$`)
)

// Only use mDNS serials already reported by adb devices, never for manual
// pairing or connecting. This check also rules out an empty "disconnect" target.
func validSerial(serial string) bool {
	return localAddress(serial) || mdnsSerial.MatchString(serial)
}

func pairPhone(ctx context.Context, adb adbFunc, address, code string) error {
	if !localAddress(address) {
		return errors.New("페어링 팝업에 표시된 사설 IPv4 주소와 포트를 입력하세요. 예시 192.168.0.12:37121")
	}
	if !pairingCode.MatchString(code) {
		return errors.New("휴대폰에 표시된 페어링 코드 6자리를 입력하세요.")
	}
	// Pass the one-time code only via stdin. Never expose adb output as it
	// can contain both user-supplied input and the device GUID.
	out, err := adb(ctx, code+"\n", "pair", address)
	if ctx.Err() != nil {
		return errors.New("페어링 확인이 중단되었습니다. 휴대폰의 페어링된 기기 목록을 확인하세요.")
	}
	// When stdin is piped, the prompt and result can share a line.
	success := "Successfully paired to " + address
	for _, line := range strings.Split(out, "\n") {
		line = strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(line), "Enter pairing code:"))
		if err == nil && (line == success || strings.HasPrefix(line, success+" [guid=")) {
			return nil
		}
	}
	return errors.New("페어링에 실패했습니다. 같은 Wi-Fi에 연결한 뒤 페어링 팝업을 열어 둔 채 새 포트와 코드를 입력하세요.")
}

func connectPhone(ctx context.Context, adb adbFunc, address string) (string, error) {
	if !localAddress(address) {
		return "", errors.New("무선 디버깅 기본 화면의 사설 IPv4 주소와 포트를 입력하세요. 예시 192.168.0.12:39531")
	}
	out, err := adb(ctx, "", "connect", address)
	if ctx.Err() != nil {
		return "", errors.New("연결 확인이 중단되었습니다. Wi-Fi와 무선 디버깅 상태를 확인하세요.")
	}
	// ADB can exit with status 0 even on an authentication or network failure.
	if strings.Contains(out, "failed to authenticate") || strings.Contains(out, "unauthorized") {
		return "", errors.New("휴대폰에서 이 PC의 페어링을 확인하세요. 등록되어 있지 않으면 먼저 페어링하세요.")
	}
	reply := lastADBLine(out)
	if err != nil || (reply != "connected to "+address && reply != "already connected to "+address) {
		return "", errors.New("연결할 수 없습니다. 같은 Wi-Fi인지 확인하고 무선 디버깅 기본 화면의 연결 포트를 사용하세요. 페어링 팝업의 포트와 다릅니다.")
	}
	// A freshly connected transport can remain offline briefly.
	for attempt := 0; attempt < 4; attempt++ {
		if attempt > 0 {
			select {
			case <-ctx.Done():
				return "", errors.New("기기 상태 확인이 중단되었습니다. 다시 연결하세요.")
			case <-time.After(250 * time.Millisecond):
			}
		}
		state, err := adb(ctx, "", "-s", address, "get-state")
		if err == nil && lastADBLine(state) == "device" {
			return address, nil
		}
	}
	return "", errors.New("휴대폰이 아직 온라인 상태가 아닙니다. 잠금을 해제하고 연결된 기기 목록을 새로고침하세요.")
}

// adb may print daemon startup messages before the actual response.
func lastADBLine(out string) string {
	out = strings.TrimSpace(out)
	return strings.TrimSpace(out[strings.LastIndexByte(out, '\n')+1:])
}

func listPhones(ctx context.Context, adb adbFunc) ([]phone, error) {
	out, err := adb(ctx, "", "devices", "-l")
	if err != nil {
		return nil, errors.New("연결된 기기를 조회하지 못했습니다. ADB 실행 상태를 확인하고 다시 시도하세요.")
	}
	phones := []phone{}
	seen := make(map[string]bool)
	for _, line := range strings.Split(out, "\n") {
		fields := strings.Fields(line)
		if len(fields) < 2 || fields[1] != "device" || !validSerial(fields[0]) || seen[fields[0]] {
			continue
		}
		seen[fields[0]] = true
		model := "Android 기기"
		for _, field := range fields[2:] {
			name, ok := strings.CutPrefix(field, "model:")
			if !ok || len(name) > 96 {
				continue
			}
			// Treat device metadata as untrusted display text.
			name = strings.Map(func(r rune) rune {
				switch {
				case unicode.IsLetter(r), unicode.IsDigit(r), strings.ContainsRune("-.+()", r):
					return r
				case r == '_':
					return ' '
				}
				return -1
			}, name)
			if name = strings.TrimSpace(name); name != "" {
				model = name
			}
			break
		}
		phones = append(phones, phone{Serial: fields[0], Model: model})
	}
	return phones, nil
}

func disconnectPhone(ctx context.Context, adb adbFunc, serial string) error {
	if !validSerial(serial) {
		return errors.New("연결을 끊을 휴대폰을 선택하세요.")
	}
	out, err := adb(ctx, "", "disconnect", serial)
	if err != nil || lastADBLine(out) != "disconnected "+serial {
		return errors.New("연결 해제를 확인하지 못했습니다. 연결된 기기 목록을 새로고침하거나 휴대폰에서 무선 디버깅을 끄세요.")
	}
	return nil
}
