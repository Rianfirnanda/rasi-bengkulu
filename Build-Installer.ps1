$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
cargo build --release --bin rasi-bengkulu
if ($LASTEXITCODE -ne 0) { throw 'Build aplikasi gagal.' }
cargo build --release --features installer --bin rasi-installer
if ($LASTEXITCODE -ne 0) { throw 'Build installer gagal.' }
New-Item -ItemType Directory -Force -Path dist | Out-Null
Copy-Item 'target/release/rasi-installer.exe' 'dist/RASI-Bengkulu-Setup.exe' -Force
Write-Host 'Installer: dist/RASI-Bengkulu-Setup.exe'
