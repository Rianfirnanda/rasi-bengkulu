$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
cargo build --release --bin civis-lab
if ($LASTEXITCODE -ne 0) { throw 'Build aplikasi gagal.' }
cargo build --release --features installer --bin civis-installer
if ($LASTEXITCODE -ne 0) { throw 'Build installer gagal.' }
New-Item -ItemType Directory -Force -Path dist | Out-Null
Copy-Item 'target/release/civis-installer.exe' 'dist/Civis-Lab-Setup.exe' -Force
Write-Host 'Installer: dist/Civis-Lab-Setup.exe'
