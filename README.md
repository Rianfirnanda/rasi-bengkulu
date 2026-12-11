# RASI Bengkulu

RASI Bengkulu adalah aplikasi lokal untuk mengeksplorasi skenario kebijakan dengan bantuan beberapa agen AI. Masukkan konteks dan pertanyaan, pilih jumlah agen serta putaran, lalu baca proses dan laporan simulasinya. Hasil merupakan bahan pertimbangan berdasarkan masukan dan model yang digunakan, bukan ramalan yang pasti.

## Membuka aplikasi Windows

Unduh dan jalankan **RASI-Bengkulu-Setup.exe** untuk memasang aplikasi bagi pengguna Windows saat ini. Setelah selesai, buka **RASI Bengkulu** dari menu Start. Installer memerlukan Windows dan WebView2 Runtime. Claude Code atau Codex CLI perlu dipasang dan dihubungkan secara terpisah bila akan digunakan. Untuk membuat installer dari kode sumber, jalankan `Build-Installer.ps1` dengan Rust dan Cargo; hasilnya berada di folder `dist`.

Klik dua kali **RASI Bengkulu.exe** di folder proyek. Aplikasi akan terbuka di jendela sendiri. Tutup jendelanya untuk mengakhiri aplikasi. Windows memerlukan Microsoft Edge WebView2 Runtime; runtime ini sudah terpasang pada banyak komputer Windows.

Jika aplikasi belum dibuat atau kode baru saja diubah, jalankan `Build-RASI.ps1` menggunakan PowerShell dari folder ini. Proses tersebut memerlukan [Rust dan Cargo](https://www.rust-lang.org/tools/install), serta koneksi internet saat mengunduh dependensi pertama kali. Tutup RASI sebelum membuat ulang aplikasi. Setelah selesai, klik dua kali **RASI Bengkulu.exe**.

Simpan file aplikasi bersama folder `web/` dan `data/` agar riwayat serta pilihan akun Claude tetap tersedia. Jika memindahkan aplikasi, salin folder proyek bersama `data/`; folder `data/` berisi data pribadi dan tidak disertakan dalam Git. Komputer tujuan juga harus memiliki WebView2 Runtime dan login penyedia AI masing-masing.

## Menggunakan simulasi

RASI bekerja dalam lima tahap, mirip mesin simulasi sosial berbasis banyak agen:

1. **Graf pengetahuan.** Unggah dokumen (PDF, Word .docx, TXT, MD, CSV) atau tempel teks. AI memetakan tokoh, lembaga, kelompok, tempat, kebijakan, peristiwa, dan hubungan di antaranya.
2. **Lingkungan.** Dari graf itu dibuat 2 sampai 30 agen dengan peran, sikap awal, dan latar masing-masing.
3. **Simulasi.** Agen beraktivitas di media sosial tiruan selama 1 sampai 10 putaran: mengunggah, membalas, menyebarkan ulang, menyukai, dan mengikuti. Setiap agen membawa ingatan tentang unggahannya dan tanggapan orang lain. Saat simulasi berjalan, Anda bisa **menyisipkan kejadian** baru yang akan dibaca agen di putaran berikutnya.
4. **Laporan.** Agen laporan menyusun ringkasan, prediksi, dinamika opini, aktor berpengaruh, risiko, rekomendasi, dan keterbatasan, dengan rujukan ke nomor unggahan.
5. **Interaksi.** Tanyai agen laporan atau ajak bicara agen mana pun. Riwayat obrolan ikut tersimpan.

Panel visual memiliki empat tampilan: **Pengetahuan** (graf entitas), **Jaringan** (siapa berinteraksi dengan siapa, ukuran lingkaran menunjukkan pengaruh), **Alur** (unggahan per agen per putaran), dan **Dinamika** (grafik aktivitas, sebaran sikap, agen berpengaruh, matriks tanggapan). Gunakan pemutar di bawah graf untuk melihat perkembangan putaran demi putaran.

Untuk menghemat kuota, satu permintaan AI melayani hingga lima agen sekaligus. Perkiraan jumlah permintaan tampil sebelum simulasi dimulai. Isi bahan dikirim ke penyedia AI yang dipilih; pastikan Anda berhak membagikannya. Riwayat tersimpan sebagai JSON biasa di folder `data/runs`. Satu simulasi dapat berjalan pada satu waktu. Simulasi dari versi lama tetap bisa dibuka.

## Penyedia AI

### Codex dan ChatGPT

Pasang [Codex CLI resmi](https://developers.openai.com/codex/cli/) pada komputer yang menjalankan RASI Bengkulu, lalu masuk menggunakan akun Anda melalui alur resmi Codex. Pilih Codex sebagai penyedia di aplikasi. Ketersediaan model dan pemakaian bergantung pada akun serta batas paket. Integrasi ini menjalankan program Codex yang terpasang secara lokal; ini berbeda dari integrasi masuk langsung **Sign in with ChatGPT** di dalam aplikasi.

### API kustom

Klik ikon pengaturan di kanan atas untuk memakai layanan apa pun yang kompatibel dengan OpenAI, misalnya DeepSeek, OpenRouter, Groq, OpenAI, Gemini, atau Ollama lokal. Isi alamat API, nama model, dan kunci, lalu tekan **Simpan dan uji**. Kunci disimpan di `data/settings.json` pada komputer ini saja dan tidak ikut ke Git. Variabel lingkungan `DEEPSEEK_API_KEY` lama tetap dikenali bila pengaturan belum diisi.

### Claude Pro

RASI menggunakan program [Claude Code resmi](https://code.claude.com/docs/en/overview) yang berjalan pada komputer Anda. RASI mencari `claude` di PATH dan, pada Windows, juga mencari binary resmi yang tersedia di Cindy. Masuklah ke Claude Code dengan akun Claude Pro Anda melalui alur resmi Anthropic, lalu pilih **Claude Pro / Claude Code** di RASI. Anda dapat memeriksa status masuk dengan menjalankan `claude auth status` di terminal yang dapat menemukan perintah `claude`. RASI menggunakan konfigurasi masuk bawaan Claude Code; akun yang dipilih khusus dalam Cindy tidak otomatis menjadi akun yang dipilih RASI. Jangan memasukkan kata sandi atau token Claude ke RASI atau ke chat.

Untuk menggunakan profil Claude Code tertentu, simpan alamat direktori profil sebagai satu baris dalam `data/claude-profile.txt`; folder `data/` tidak disertakan di Git. Sebagai pilihan sementara, atur variabel lingkungan `RASI_CLAUDE_CONFIG_DIR` sebelum memulai RASI. Contoh PowerShell: `$env:RASI_CLAUDE_CONFIG_DIR = 'C:\path\ke\profil-claude'`, lalu jalankan `cargo run` pada terminal yang sama. Variabel lingkungan diutamakan jika keduanya tersedia. Nilai ini hanya memilih direktori untuk proses Claude Code; jangan memasukkan token atau kata sandi ke file tersebut. Jika keduanya tidak diatur, Claude Code menggunakan konfigurasi normalnya. Pastikan profil yang dipilih milik akun yang ingin Anda gunakan.

Claude Code menggunakan jatah dan batas akun Anda. Akses dapat ditolak karena kebijakan organisasi, status akun, atau batas pemakaian; keberhasilan login saja tidak menjamin simulasi dapat dijalankan. Jika muncul `oauth_not_allowed_for_organization`, periksa kebijakan organisasi dengan admin atau hubungi dukungan Anthropic.

Anthropic memiliki ketentuan khusus tentang penggunaan Claude Code dalam produk dan kredensial langganan. Penggunaan simulasi otomatis perlu dipastikan sesuai ketentuan yang berlaku; lihat [ketentuan Claude Code](https://code.claude.com/docs/en/legal-and-compliance).

## Keterbatasan

- Keluaran AI dapat keliru, tidak lengkap, atau mencerminkan bias pada masukan dan model. Periksa sumber dan gunakan penilaian manusia sebelum mengambil keputusan.
- Koneksi dan batas penggunaan setiap penyedia perlu diuji dengan akun pengguna yang bersangkutan; tersedianya pilihan penyedia tidak menjamin semua akun memiliki akses.
