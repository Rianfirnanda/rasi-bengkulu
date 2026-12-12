# RASI Bengkulu

RASI Bengkulu adalah aplikasi lokal untuk memahami isu dan menguji skenario kebijakan dengan bantuan banyak agen AI. Ajukan pertanyaan, misalnya tentang isu yang sedang ramai, lalu RASI mencari konteks di internet, membiarkan agen dengan kepentingan berbeda membahasnya, dan menyusun laporan lengkap dengan sumbernya. RASI juga bisa memproyeksikan angka dari tabel Excel memakai TimesFM. Hasil merupakan bahan pertimbangan, bukan ramalan yang pasti.

Aplikasi ini dirancang agar mudah dipakai pemangku kebijakan dan peneliti: cukup tulis pertanyaan di Beranda dan tekan **Diskusikan**. Pengaturan lanjutan tetap tersedia lewat **Atur detail**.

## Membuka aplikasi Windows

Unduh dan jalankan **RASI-Bengkulu-Setup.exe** untuk memasang aplikasi bagi pengguna Windows saat ini. Setelah selesai, buka **RASI Bengkulu** dari menu Start. Installer memerlukan Windows dan WebView2 Runtime. Claude Code atau Codex CLI perlu dipasang dan dihubungkan secara terpisah bila akan digunakan. Untuk membuat installer dari kode sumber, jalankan `Build-Installer.ps1` dengan Rust dan Cargo; hasilnya berada di folder `dist`.

Klik dua kali **RASI Bengkulu.exe** di folder proyek. Aplikasi akan terbuka di jendela sendiri. Tutup jendelanya untuk mengakhiri aplikasi. Windows memerlukan Microsoft Edge WebView2 Runtime; runtime ini sudah terpasang pada banyak komputer Windows.

Jika aplikasi belum dibuat atau kode baru saja diubah, jalankan `Build-RASI.ps1` menggunakan PowerShell dari folder ini. Proses tersebut memerlukan [Rust dan Cargo](https://www.rust-lang.org/tools/install), serta koneksi internet saat mengunduh dependensi pertama kali. Tutup RASI sebelum membuat ulang aplikasi. Setelah selesai, klik dua kali **RASI Bengkulu.exe**.

Simpan file aplikasi bersama folder `web/` dan `data/` agar riwayat serta pilihan akun Claude tetap tersedia. Jika memindahkan aplikasi, salin folder proyek bersama `data/`; folder `data/` berisi data pribadi dan tidak disertakan dalam Git. Komputer tujuan juga harus memiliki WebView2 Runtime dan login penyedia AI masing-masing.

## Bertanya tentang isu terbaru

Nyalakan **Cari konteks dari internet** di Beranda atau di jendela simulasi baru. Sebelum agen mulai berdiskusi, RASI mengumpulkan berita terbaru dari Google News dan ringkasan Wikipedia berbahasa Indonesia. Bila penyedia yang dipakai adalah Claude, Claude juga menelusuri web sendiri. Hasilnya diringkas menjadi fakta pokok beserta daftar sumber bernomor [S1], [S2], dan seterusnya. Semua agen membaca ringkasan ini, dan laporan merujuk nomor sumber tersebut. Klik nomor sumber untuk membukanya di peramban.

Contoh pertanyaan: "Apa dampak pergantian wakil presiden bagi kebijakan daerah dan masyarakat Bengkulu?" Bahan tambahan tidak wajib saat riset internet aktif, tetapi dokumen sendiri tetap bisa ditambahkan. Berita dari internet bisa keliru atau berat sebelah, jadi periksa sumbernya sebelum mengutip.

## Menggunakan simulasi

RASI bekerja dalam lima tahap, mirip mesin simulasi sosial berbasis banyak agen:

1. **Bahan dan graf pengetahuan.** Bila riset internet aktif, tahap ini diawali pencarian sumber. Unggah dokumen (PDF, Word .docx, TXT, MD, CSV) atau tempel teks. AI memetakan tokoh, lembaga, kelompok, tempat, kebijakan, peristiwa, dan hubungan di antaranya.
2. **Lingkungan.** Dari graf itu dibuat 2 sampai 30 agen dengan peran, sikap awal, dan latar masing-masing.
3. **Simulasi.** Agen beraktivitas di media sosial tiruan selama 1 sampai 10 putaran: mengunggah, membalas, menyebarkan ulang, menyukai, dan mengikuti. Setiap agen membawa ingatan tentang unggahannya dan tanggapan orang lain. Saat simulasi berjalan, Anda bisa **menyisipkan kejadian** baru yang akan dibaca agen di putaran berikutnya.
4. **Laporan.** Agen laporan menyusun ringkasan, prediksi, dinamika opini, aktor berpengaruh, risiko, rekomendasi, dan keterbatasan, dengan rujukan ke nomor unggahan.
5. **Interaksi.** Tanyai agen laporan atau ajak bicara agen mana pun. Riwayat obrolan ikut tersimpan.

Panel visual memiliki empat tampilan: **Pengetahuan** (graf entitas), **Jaringan** (siapa berinteraksi dengan siapa, ukuran lingkaran menunjukkan pengaruh), **Alur** (unggahan per agen per putaran), dan **Dinamika** (grafik aktivitas, sebaran sikap, agen berpengaruh, matriks tanggapan). Gunakan pemutar di bawah graf untuk melihat perkembangan putaran demi putaran.

Laporan dapat disalin, dicetak, atau diekspor sebagai Markdown dengan daftar sumber, CSV unggahan, CSV agen, dan JSON lengkap. Setiap laporan disertai kartu metode dan keterbatasan.

Untuk menghemat kuota, satu permintaan AI melayani hingga lima agen sekaligus. Perkiraan jumlah permintaan tampil sebelum simulasi dimulai. Isi bahan dikirim ke penyedia AI yang dipilih; pastikan Anda berhak membagikannya. Riwayat tersimpan sebagai JSON biasa di folder `data/runs`. Untuk menghapus satu simulasi atau proyeksi, arahkan kursor ke daftar **Terbaru** lalu klik ikon tong sampah, atau pakai tombol hapus di bilah atas simulasi yang sedang dibuka. Untuk menghapus semuanya sekaligus, buka **Pengaturan**, bagian **Riwayat dan data**. Satu simulasi dapat berjalan pada satu waktu. Simulasi dari versi lama tetap bisa dibuka.

## Proyeksi data dengan TimesFM

Halaman **Proyeksi data** memperkirakan angka ke depan dari data runtun waktu, misalnya harga beras bulanan, jumlah penduduk, atau inflasi triwulanan. Unggah file Excel (.xlsx, .xls) atau CSV, atau tempel tabel langsung. RASI mengenali kolom tanggal (termasuk format Indonesia seperti "Januari 2024" dan "Triwulan III 2023") serta angka berformat "1.234,5". Pilih hingga delapan kolom nilai, tentukan jangka proyeksi, lalu tekan **Buat proyeksi**.

Hasilnya berupa grafik data dan proyeksi dengan rentang 80%, tabel angka, uji akurasi pada periode terakhir yang disembunyikan (dibandingkan metode statistik sederhana), serta penjelasan bahasa awam dari AI bila diminta. Proyeksi bisa dilampirkan ke simulasi lewat **Simulasikan dampaknya**, sehingga agen ikut membahas angka tersebut.

Mesin proyeksi:

- **TimesFM 2.5** (Google Research, bobot berlisensi Apache 2.0). Pasang dari **Pengaturan**, sekali saja. RASI menyiapkan Python terpisah di `%LOCALAPPDATA%\RASI` dan mengunduh model sekitar 1 GB. Butuh Python 3.10 atau lebih baru dan koneksi internet saat pemasangan; setelah itu proyeksi berjalan di komputer sendiri tanpa internet.
- **TimesFM 3.0**. Bobotnya hanya boleh dipakai untuk riset nonkomersial. RASI meminta konfirmasi sebelum memasangnya.
- **Metode statistik dasar** (Holt-Winters). Selalu tersedia dan dipakai otomatis bila TimesFM belum dipasang.

Proyeksi hanya membaca pola masa lalu dan tidak mengetahui kejadian baru seperti bencana atau perubahan kebijakan.

## Penyedia AI

### Codex dan ChatGPT

Pasang [Codex CLI resmi](https://developers.openai.com/codex/cli/) pada komputer yang menjalankan RASI Bengkulu, lalu masuk menggunakan akun Anda melalui alur resmi Codex. Pilih Codex sebagai penyedia di aplikasi. Ketersediaan model dan pemakaian bergantung pada akun serta batas paket. Integrasi ini menjalankan program Codex yang terpasang secara lokal; ini berbeda dari integrasi masuk langsung **Sign in with ChatGPT** di dalam aplikasi.

### API kustom

Buka **Pengaturan** di bilah samping untuk memakai layanan apa pun yang kompatibel dengan OpenAI, misalnya DeepSeek, OpenRouter, Groq, OpenAI, Gemini, atau Ollama lokal. Isi alamat API, nama model, dan kunci, lalu tekan **Simpan dan uji**. Kunci disimpan di `data/settings.json` pada komputer ini saja dan tidak ikut ke Git. Variabel lingkungan `DEEPSEEK_API_KEY` lama tetap dikenali bila pengaturan belum diisi.

### Claude Pro

RASI menggunakan program [Claude Code resmi](https://code.claude.com/docs/en/overview) yang berjalan pada komputer Anda. RASI mencari `claude` di PATH dan, pada Windows, juga mencari binary resmi yang tersedia di Cindy. Masuklah ke Claude Code dengan akun Claude Pro Anda melalui alur resmi Anthropic, lalu pilih **Claude Pro / Claude Code** di RASI. Anda dapat memeriksa status masuk dengan menjalankan `claude auth status` di terminal yang dapat menemukan perintah `claude`. RASI menggunakan konfigurasi masuk bawaan Claude Code; akun yang dipilih khusus dalam Cindy tidak otomatis menjadi akun yang dipilih RASI. Jangan memasukkan kata sandi atau token Claude ke RASI atau ke chat.

Untuk menggunakan profil Claude Code tertentu, simpan alamat direktori profil sebagai satu baris dalam `data/claude-profile.txt`; folder `data/` tidak disertakan di Git. Sebagai pilihan sementara, atur variabel lingkungan `RASI_CLAUDE_CONFIG_DIR` sebelum memulai RASI. Contoh PowerShell: `$env:RASI_CLAUDE_CONFIG_DIR = 'C:\path\ke\profil-claude'`, lalu jalankan `cargo run` pada terminal yang sama. Variabel lingkungan diutamakan jika keduanya tersedia. Nilai ini hanya memilih direktori untuk proses Claude Code; jangan memasukkan token atau kata sandi ke file tersebut. Jika keduanya tidak diatur, Claude Code menggunakan konfigurasi normalnya. Pastikan profil yang dipilih milik akun yang ingin Anda gunakan.

Claude Code menggunakan jatah dan batas akun Anda. Akses dapat ditolak karena kebijakan organisasi, status akun, atau batas pemakaian; keberhasilan login saja tidak menjamin simulasi dapat dijalankan. Jika muncul `oauth_not_allowed_for_organization`, periksa kebijakan organisasi dengan admin atau hubungi dukungan Anthropic.

Anthropic memiliki ketentuan khusus tentang penggunaan Claude Code dalam produk dan kredensial langganan. Penggunaan simulasi otomatis perlu dipastikan sesuai ketentuan yang berlaku; lihat [ketentuan Claude Code](https://code.claude.com/docs/en/legal-and-compliance).

## Tentang

RASI Bengkulu dikembangkan oleh **Rian Firnanda Irsyadani**. Profil dan karya lainnya ada di [rianfirnanda.vercel.app](https://rianfirnanda.vercel.app). Halaman **Tentang** di dalam aplikasi memuat profil pengembang dan versi aplikasi.

## Keterbatasan

- Keluaran AI dapat keliru, tidak lengkap, atau mencerminkan bias pada masukan dan model. Periksa sumber dan gunakan penilaian manusia sebelum mengambil keputusan.
- Riset internet bergantung pada berita yang tersedia saat itu dan dapat memuat informasi yang belum terverifikasi.
- Proyeksi TimesFM adalah perkiraan statistik dan makin tidak pasti untuk jangka yang panjang.
- Koneksi dan batas penggunaan setiap penyedia perlu diuji dengan akun pengguna yang bersangkutan; tersedianya pilihan penyedia tidak menjamin semua akun memiliki akses.
