<div align="center">

<img src="assets/rasi-logo.svg" width="88" alt="Logo RASI Bengkulu">

# RASI Bengkulu

Simulasi kebijakan dengan banyak agen AI, riset isu terbaru, dan proyeksi data dalam satu aplikasi desktop.

[![Rilis](https://img.shields.io/github/v/release/Rianfirnanda/rasi-bengkulu?label=rilis&color=0a84ff)](https://github.com/Rianfirnanda/rasi-bengkulu/releases/latest)
![Platform](https://img.shields.io/badge/platform-Windows-555)
![Rust](https://img.shields.io/badge/dibuat%20dengan-Rust-b7410e)

<img src="docs/demo.gif" width="860" alt="Cuplikan RASI Bengkulu">

[Tonton video panduan lengkap](https://github.com/Rianfirnanda/rasi-bengkulu/releases/download/v0.3.1/RASI-Bengkulu-Panduan.mp4)

</div>

## Fitur

- **Tanya isu terbaru.** Konteks dikumpulkan dari berita dan Wikipedia, lalu setiap agen ikut membahasnya. Laporan merujuk sumber bernomor.
- **Simulasi sosial.** Agen dengan peran dan sikap berbeda berdiskusi di media sosial tiruan selama beberapa putaran.
- **Laporan prediksi.** Ringkasan, dinamika opini, risiko, dan rekomendasi, siap dicetak atau diekspor.
- **Proyeksi data.** Unggah Excel atau CSV dan dapatkan perkiraan angka ke depan dengan TimesFM.
- **Lokal dan privat.** Riwayat, pengaturan, dan kunci API tersimpan di komputer Anda.

## Pratinjau

| Beranda | Simulasi |
| :---: | :---: |
| <img src="docs/preview-beranda.png" alt="Beranda"> | <img src="docs/preview-simulasi.png" alt="Simulasi"> |
| **Proyeksi data** | **Laporan** |
| <img src="docs/preview-proyeksi.png" alt="Proyeksi data"> | <img src="docs/preview-laporan.png" alt="Laporan"> |

## Instalasi

Unduh **RASI-Bengkulu-Setup.exe** dari [rilis terbaru](https://github.com/Rianfirnanda/rasi-bengkulu/releases/latest), jalankan, lalu buka RASI Bengkulu dari menu Start. Membutuhkan Windows 10 atau 11 dengan WebView2 Runtime.

Setelah terpasang, RASI memperbarui dirinya sendiri. Versi baru diunduh di latar belakang dan terpasang saat aplikasi ditutup. Riwayat dan pengaturan tidak ikut berubah.

## Mesin AI

| Penyedia | Cara pakai |
| --- | --- |
| Claude Pro / Max | Pasang [Claude Code](https://code.claude.com/docs/en/overview) dan masuk dengan akun Anda. |
| ChatGPT Plus / Pro | Pasang [Codex CLI](https://developers.openai.com/codex/cli/) dan masuk dengan akun Anda. |
| API kustom | Layanan apa pun yang kompatibel dengan OpenAI, diatur di **Pengaturan**. |

Pemakaian mengikuti batas dan ketentuan akun masing-masing, termasuk [ketentuan Claude Code](https://code.claude.com/docs/en/legal-and-compliance).

## Proyeksi dengan TimesFM

[TimesFM](https://github.com/google-research/timesfm) dipasang sekali dari **Pengaturan** (sekitar 1 GB, butuh Python 3.10 atau lebih baru) dan setelah itu berjalan tanpa internet. Versi 2.5 berlisensi Apache 2.0. Versi 3.0 hanya untuk riset nonkomersial. Tanpa TimesFM, RASI memakai metode Holt-Winters.

## Membangun dari sumber

```powershell
.\Build-RASI.ps1        # aplikasi
.\Build-Installer.ps1   # installer di folder dist
```

Membutuhkan [Rust](https://www.rust-lang.org/tools/install). Data pengguna berada di folder `data/` dan tidak disertakan di Git.

Installer resmi dibangun oleh GitHub Actions setiap kali tag versi seperti `v0.3.2` didorong. Versi di `Cargo.toml` harus sama dengan tag. Catatan rilis diambil dari `docs/rilis/<tag>.md`.

## Catatan

Hasil RASI adalah bahan pertimbangan, bukan kepastian. Keluaran AI dan berita dari internet bisa keliru, jadi periksa sumbernya sebelum mengambil keputusan.

## Pengembang

Dikembangkan oleh **Rian Firnanda Irsyadani**. [rianfirnanda.vercel.app](https://rianfirnanda.vercel.app)
