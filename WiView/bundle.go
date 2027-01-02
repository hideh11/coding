package main

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const zipName = "scrcpy-win64-v5.2.zip"
const zipURL = "https://github.com/Genymobile/scrcpy/releases/download/v5.2/" + zipName
const zipHash = "f5f70ed1f7fa09577f1b6d79743623bfd52f325c5e4d3c37eec6771d8234e0fa"
const zipSize = 11573683

var (
	errStorage  = errors.New("도구를 저장할 수 없습니다. 사용자 폴더의 쓰기 권한과 여유 공간을 확인해 주세요.")
	errChecksum = errors.New("공식 파일의 SHA-256과 일치하지 않습니다. scrcpy-win64-v5.2.zip을 다시 받아 주세요.")
	errDownload = errors.New("GitHub에서 도구를 받지 못했습니다. 인터넷 연결을 확인하거나 공식 ZIP을 WiView 실행 파일 옆에 놓고 다시 시도하세요.")
)

func validArchive(b []byte) bool {
	return len(b) == zipSize && fmt.Sprintf("%x", sha256.Sum256(b)) == zipHash
}

func readLocal(path string) ([]byte, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	b, err := io.ReadAll(io.LimitReader(f, zipSize+1))
	if err != nil || !validArchive(b) {
		return nil, errChecksum
	}
	return b, nil
}

type progressFunc func(string, int)

func obtain(ctx context.Context, exeDir, cache string, progress progressFunc) ([]byte, error) {
	saved := filepath.Join(cache, zipName)
	progress("실행 도구 확인 중", 0)
	if b, err := readLocal(saved); err == nil {
		return b, nil
	}
	b, err := readLocal(filepath.Join(exeDir, zipName))
	if err != nil && !os.IsNotExist(err) {
		return nil, errChecksum
	}
	if err != nil {
		progress("scrcpy 5.2 다운로드 중", 0)
		client := &http.Client{Timeout: 105 * time.Second, CheckRedirect: func(r *http.Request, via []*http.Request) error {
			if r.URL.Scheme != "https" || len(via) > 6 {
				return errDownload
			}
			return nil
		}}
		req, _ := http.NewRequestWithContext(ctx, "GET", zipURL, nil)
		res, err := client.Do(req)
		if err != nil {
			return nil, errDownload
		}
		defer res.Body.Close()
		if res.StatusCode != http.StatusOK {
			return nil, errDownload
		}
		var buf bytes.Buffer
		buf.Grow(zipSize)
		rd := io.LimitReader(res.Body, zipSize+1)
		chunk := make([]byte, 64*1024)
		for {
			n, err := rd.Read(chunk)
			buf.Write(chunk[:n])
			progress("scrcpy 5.2 다운로드 중", buf.Len()*100/zipSize)
			if err == io.EOF {
				break
			}
			if err != nil {
				return nil, errDownload
			}
		}
		b = buf.Bytes()
		if !validArchive(b) {
			return nil, errChecksum
		}
	}
	// Write only a verified archive. A concurrent instance may have cached it first.
	tmp, err := os.CreateTemp(cache, "pack-*.tmp")
	if err != nil {
		return nil, errStorage
	}
	defer os.Remove(tmp.Name())
	_, err = tmp.Write(b)
	if tmp.Close() != nil || err != nil {
		return nil, errStorage
	}
	if err = os.Rename(tmp.Name(), saved); err != nil {
		if _, checkErr := readLocal(saved); checkErr != nil {
			return nil, errStorage
		}
	}
	return b, nil
}

// Unpack verified bytes into a fresh per-session directory. No executable
// from a previous launch or from the downloads folder is used directly.
func unpack(b []byte, dir string) error {
	if !validArchive(b) {
		return errChecksum
	}
	z, err := zip.NewReader(bytes.NewReader(b), int64(len(b)))
	if err != nil {
		return errChecksum
	}
	needed := map[string]bool{"scrcpy.exe": true, "scrcpy-server": true, "adb.exe": true}
	for _, f := range z.File {
		if f.FileInfo().IsDir() {
			continue
		}
		name, ok := strings.CutPrefix(f.Name, "scrcpy-win64-v5.2/")
		if !ok || !f.Mode().IsRegular() || !filepath.IsLocal(name) || strings.ContainsAny(name, "/\\:") {
			return errChecksum
		}
		if strings.HasSuffix(name, ".vbs") || strings.HasSuffix(name, ".bat") {
			continue
		}
		in, err := f.Open()
		if err != nil {
			return errChecksum
		}
		out, err := os.OpenFile(filepath.Join(dir, name), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0700)
		if err != nil {
			in.Close()
			return errStorage
		}
		_, err = io.Copy(out, in)
		in.Close()
		if out.Close() != nil || err != nil {
			return errStorage
		}
		delete(needed, name)
	}
	if len(needed) > 0 {
		return errChecksum
	}
	return nil
}

func prepare(ctx context.Context, progress progressFunc) (*engine, error) {
	base, err := os.UserCacheDir()
	if err != nil {
		return nil, errStorage
	}
	cache := filepath.Join(base, "WiView")
	if os.MkdirAll(cache, 0700) != nil {
		return nil, errStorage
	}
	exe, err := os.Executable()
	if err != nil {
		return nil, errStorage
	}
	b, err := obtain(ctx, filepath.Dir(exe), cache, progress)
	if err != nil {
		return nil, err
	}
	progress("무결성 확인 및 압축 해제 중", 100)
	dir, err := os.MkdirTemp(cache, "session-")
	if err != nil {
		return nil, errStorage
	}
	if err = unpack(b, dir); err != nil {
		os.RemoveAll(dir)
		return nil, err
	}
	progress("무선 연결 준비 중", 100)
	e, err := newEngine(dir)
	if err != nil {
		os.RemoveAll(dir)
		return nil, err
	}
	c, cancel := context.WithTimeout(ctx, 18*time.Second)
	defer cancel()
	if _, err = e.adb(c, "", "start-server"); err != nil {
		e.close()
		return nil, errors.New("ADB를 시작할 수 없습니다. 보안 프로그램 차단 여부를 확인한 후 다시 시도하세요.")
	}
	return e, nil
}
