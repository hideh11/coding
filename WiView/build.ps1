$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
$priorOs = $env:GOOS
$priorArch = $env:GOARCH
$priorCgo = $env:CGO_ENABLED
try {
    $env:GOOS = 'windows'
    $env:GOARCH = 'amd64'
    $env:CGO_ENABLED = '0'
    go test -buildvcs=false ./...
    if ($LASTEXITCODE -ne 0) { throw 'Tests failed.' }
    go build -buildvcs=false -trimpath -ldflags="-s -w -H=windowsgui" -o WiView-1.0.0.exe .
    if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
    Get-FileHash -Algorithm SHA256 .\WiView-1.0.0.exe
} finally {
    $env:GOOS = $priorOs
    $env:GOARCH = $priorArch
    $env:CGO_ENABLED = $priorCgo
    Pop-Location
}
