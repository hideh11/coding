@echo off
setlocal
cd /d "%~dp0"
where go >nul 2>&1
if errorlevel 1 (
  echo Please install Go 1.25.5 or later from https://go.dev/dl/
  exit /b 1
)
set "GOOS=windows"
set "GOARCH=amd64"
set "CGO_ENABLED=0"
go test -buildvcs=false -count=1 ./...
if errorlevel 1 exit /b 1
go build -buildvcs=false -trimpath -ldflags="-s -w -H=windowsgui" -o MoriJSON.exe .
if errorlevel 1 exit /b 1
echo Built MoriJSON.exe
