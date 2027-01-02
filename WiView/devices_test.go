package main

import (
	"context"
	"errors"
	"reflect"
	"strings"
	"testing"
)

const (
	testLANPhone  = "192.168.10.13:37843"
	testMDNSPhone = "adb-0123ABCDE-KnnOrd._adb-tls-connect._tcp"
)

func TestLocalPhoneEndpoints(t *testing.T) {
	for _, v := range []string{testLANPhone, "10.1.3.8:1", "172.16.0.13:65432", "172.31.0.4:65535"} {
		if !localAddress(v) || !validSerial(v) {
			t.Errorf("rejected %q", v)
		}
	}
	for _, v := range []string{testMDNSPhone, testMDNSPhone + ".", testMDNSPhone + ".local."} {
		if localAddress(v) || !validSerial(v) {
			t.Errorf("unexpected mDNS policy for %q", v)
		}
	}
	for _, v := range []string{"", "-a", "foo:123", "127.0.0.1:5037", "8.8.8.8:5555",
		"172.15.0.1:123", "172.32.0.1:123", "192.169.0.8:12", "169.254.1.2:13",
		"[::ffff:10.1.1.2]:234", "10.0.0.1:0005", "10.0.0.1:0", "10.0.0.1:65536",
		"10.0.0.8", "10.0.0.8:5555&x", testLANPhone + "\n", "tcp:" + testLANPhone,
		"adb-123._adb-tls-pairing._tcp", testMDNSPhone + ".evil", "x;echo._adb-tls-connect._tcp"} {
		if localAddress(v) || validSerial(v) {
			t.Errorf("accepted %q", v)
		}
	}
}

func TestPhoneRejectBeforeRunningADB(t *testing.T) {
	ctx := context.Background()
	never := func(context.Context, string, ...string) (string, error) {
		t.Fatal("invalid input reached adb")
		return "", nil
	}
	for _, v := range []string{"", "12345", "1234567", "12 345", "12345x", "１２３４５６", "123456\n"} {
		if pairPhone(ctx, never, testLANPhone, v) == nil {
			t.Error("invalid code accepted")
		}
	}
	if pairPhone(ctx, never, testMDNSPhone, "000012") == nil || disconnectPhone(ctx, never, "") == nil {
		t.Error("invalid adb target accepted")
	}
	if _, err := connectPhone(ctx, never, testMDNSPhone); err == nil {
		t.Error("mDNS serial accepted for manual connection")
	}
}

func TestPhonePairStdinAndPrivacy(t *testing.T) {
	ctx := context.Background()
	const code = "000012"
	for _, success := range []bool{true, false} {
		adb := func(_ context.Context, stdin string, args ...string) (string, error) {
			if stdin != code+"\n" || !reflect.DeepEqual(args, []string{"pair", testLANPhone}) {
				t.Fatal("code must be delivered once via stdin only")
			}
			if !success {
				return "private-output " + code, errors.New("private-output")
			}
			return "* daemon started successfully\r\nEnter pairing code: Successfully paired to " +
				testLANPhone + " [guid=adb-123-456]\r\n", nil
		}
		err := pairPhone(ctx, adb, testLANPhone, code)
		if (err == nil) != success {
			t.Errorf("unexpected pairing outcome: %v", err)
		}
		if err != nil && (strings.Contains(err.Error(), code) || strings.Contains(err.Error(), "private-output")) {
			t.Error("pairing error includes sensitive data")
		}
	}
}

func TestPhoneConnectWaitsForChosenTransport(t *testing.T) {
	checks := 0
	adb := func(_ context.Context, stdin string, args ...string) (string, error) {
		switch strings.Join(args, " ") {
		case "connect " + testLANPhone:
			return "* daemon started successfully\r\nalready connected to " + testLANPhone + "\r\n", nil
		case "-s " + testLANPhone + " get-state":
			checks++
			if checks == 1 {
				return "offline\r\n", nil
			}
			return "device\r\n", nil
		}
		t.Fatalf("unexpected adb invocation %q", args)
		return "", nil
	}
	serial, err := connectPhone(context.Background(), adb, testLANPhone)
	if err != nil || serial != testLANPhone || checks != 2 {
		t.Errorf("serial %q, err %v, checks %d", serial, err, checks)
	}
}

func TestPhoneConnectRejectsExitZeroFailure(t *testing.T) {
	for _, output := range []string{"failed to authenticate to " + testLANPhone, "connected to 192.168.1.10:33", "cannot connect"} {
		adb := func(_ context.Context, stdin string, args ...string) (string, error) {
			if args[0] != "connect" {
				t.Fatal("unexpected state query after connection failure")
			}
			return output, nil
		}
		if serial, err := connectPhone(context.Background(), adb, testLANPhone); err == nil || serial != "" {
			t.Errorf("accepted %q", output)
		}
	}
}

func TestPhoneListAndTargetedDisconnect(t *testing.T) {
	ctx := context.Background()
	adb := func(_ context.Context, stdin string, args ...string) (string, error) {
		switch strings.Join(args, " ") {
		case "devices -l":
			return "List of devices attached\r\n" +
				"USB12345 device product:foo transport_id:1\r\n" +
				"emulator-5554 device\r\n" +
				"192.168.1.5:34001 offline\r\n" +
				"192.168.1.6:34001 unauthorized\r\n" +
				testLANPhone + "  device model:Pixel_9_Pro transport_id:3\r\n" +
				testLANPhone + "  device model:Duplicate\r\n" +
				testMDNSPhone + "\tdevice model:SM-N971N transport_id:4\r\n", nil
		case "disconnect " + testMDNSPhone:
			return "disconnected " + testMDNSPhone + "\r\n", nil
		}
		t.Fatalf("unexpected adb invocation %q", args)
		return "", nil
	}
	got, err := listPhones(ctx, adb)
	want := []phone{{testLANPhone, "Pixel 9 Pro"}, {testMDNSPhone, "SM-N971N"}}
	if !reflect.DeepEqual(got, want) || err != nil {
		t.Fatalf("phones %v, err %v", got, err)
	}
	if err := disconnectPhone(ctx, adb, got[1].Serial); err != nil {
		t.Fatal(err)
	}
}
