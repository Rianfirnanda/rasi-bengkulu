<div align="center">

<img src="assets/rasi-logo.svg" width="88" alt="Logo Civis Lab">

# Civis Lab

Laboratorium warga untuk menguji kebijakan: simulasi banyak agen AI, riset isu terbaru, dan proyeksi data dalam satu aplikasi desktop.

[![Rilis](https://img.shields.io/github/v/release/Rianfirnanda/civis-lab?label=rilis&color=0a84ff)](https://github.com/Rianfirnanda/civis-lab/releases/latest)
![Platform](https://img.shields.io/badge/platform-Windows-555)
![Rust](https://img.shields.io/badge/dibuat%20dengan-Rust-b7410e)

<img src="docs/demo.gif" width="860" alt="Cuplikan Civis Lab">

[Tonton video panduan lengkap](https://github.com/Rianfirnanda/civis-lab/releases/download/v0.3.1/RASI-Bengkulu-Panduan.mp4)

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

## Tentang nama

**Civis** berasal dari bahasa Latin dan berarti warga negara. Dari akar yang sama lahir kata *civic*, *civil*, dan sipil. **Lab** adalah laboratorium, tempat sesuatu diuji sebelum dipakai sungguhan.

Civis Lab adalah laboratorium warga: sebuah kebijakan diuji lebih dulu pada warga tiruan, sebelum menyentuh warga yang sesungguhnya. Aplikasi ini sebelumnya bernama RASI Bengkulu.

## Instalasi

Unduh **Civis-Lab-Setup.exe** dari [rilis terbaru](https://github.com/Rianfirnanda/civis-lab/releases/latest), jalankan, lalu buka Civis Lab dari menu Start. Membutuhkan Windows 10 atau 11 dengan WebView2 Runtime.

Setelah terpasang, Civis Lab memperbarui dirinya sendiri. Versi baru diunduh di latar belakang dan langsung dipasang ketika tidak ada simulasi yang berjalan. Aplikasi tertutup beberapa detik lalu terbuka lagi, dengan riwayat dan pengaturan tetap utuh.

Pengguna RASI Bengkulu 0.3.2 ikut pindah ke Civis Lab lewat pembaruan otomatis. Riwayat, pengaturan, dan pintasan menu Start dipindahkan dengan sendirinya. Versi 0.3.1 atau lebih lama perlu memasang installer terbaru sekali secara manual.

## Mesin AI

| Penyedia | Cara pakai |
| --- | --- |
| Claude Pro / Max | Pasang [Claude Code](https://code.claude.com/docs/en/overview) dan masuk dengan akun Anda. |
| ChatGPT Plus / Pro | Pasang [Codex CLI](https://developers.openai.com/codex/cli/) dan masuk dengan akun Anda. |
| API kustom | Layanan apa pun yang kompatibel dengan OpenAI, diatur di **Pengaturan**. |

Model dan tingkat effort untuk Claude dan ChatGPT bisa dipilih di **Pengaturan**. Effort lebih tinggi menghasilkan jawaban yang lebih matang, tetapi lebih lama dan lebih cepat menghabiskan kuota. Pemakaian mengikuti batas dan ketentuan akun masing-masing, termasuk [ketentuan Claude Code](https://code.claude.com/docs/en/legal-and-compliance).

## Proyeksi dengan TimesFM

[TimesFM](https://github.com/google-research/timesfm) dipasang sekali dari **Pengaturan** (sekitar 1 GB, butuh Python 3.10 atau lebih baru) dan setelah itu berjalan tanpa internet. Versi 2.5 berlisensi Apache 2.0. Versi 3.0 hanya untuk riset nonkomersial. Tanpa TimesFM, Civis Lab memakai metode Holt-Winters.

## Membangun dari sumber

```powershell
.\Build-App.ps1         # aplikasi
.\Build-Installer.ps1   # installer di folder dist
```

Membutuhkan [Rust](https://www.rust-lang.org/tools/install). Data pengguna berada di folder `data/` dan tidak disertakan di Git.

Installer resmi dibangun oleh GitHub Actions setiap kali tag versi seperti `v0.4.0` didorong. Versi di `Cargo.toml` harus sama dengan tag. Catatan rilis diambil dari `docs/rilis/<tag>.md`.

## Catatan

Hasil Civis Lab adalah bahan pertimbangan, bukan kepastian. Keluaran AI dan berita dari internet bisa keliru, jadi periksa sumbernya sebelum mengambil keputusan.

## Pengembang

Dikembangkan oleh **Rian Firnanda Irsyadani**. [rianfirnanda.vercel.app](https://rianfirnanda.vercel.app)
