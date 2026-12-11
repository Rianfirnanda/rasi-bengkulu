$ErrorActionPreference = 'Stop'

Push-Location -LiteralPath $PSScriptRoot
try {
    if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
        throw 'Rust dan Cargo belum ditemukan. Pasang Rust terlebih dahulu: https://www.rust-lang.org/tools/install'
    }

    Write-Host 'Membangun aplikasi RASI Bengkulu...'
    & cargo build --release --bin rasi-bengkulu
    if ($LASTEXITCODE -ne 0) {
        throw 'Pembuatan aplikasi gagal. Periksa pesan Cargo di atas.'
    }

    $binary = Join-Path $PSScriptRoot 'target\release\rasi-bengkulu.exe'
    $destination = Join-Path $PSScriptRoot 'RASI Bengkulu.exe'
    Copy-Item -LiteralPath $binary -Destination $destination -Force
    Write-Host "Aplikasi siap: $destination"
} finally {
    Pop-Location
}
