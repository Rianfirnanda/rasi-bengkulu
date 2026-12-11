# RASI Bengkulu

RASI Bengkulu adalah aplikasi lokal untuk mengeksplorasi skenario kebijakan dengan bantuan beberapa agen AI. Masukkan konteks dan pertanyaan, pilih jumlah agen serta putaran, lalu baca proses dan laporan simulasinya. Hasil merupakan bahan pertimbangan berdasarkan masukan dan model yang digunakan, bukan ramalan yang pasti.

## Membuka aplikasi Windows

Unduh dan jalankan **RASI-Bengkulu-Setup.exe** untuk memasang aplikasi bagi pengguna Windows saat ini. Setelah selesai, buka **RASI Bengkulu** dari menu Start. Installer memerlukan Windows dan WebView2 Runtime. Claude Code atau Codex CLI perlu dipasang dan dihubungkan secara terpisah bila akan digunakan. Untuk membuat installer dari kode sumber, jalankan `Build-Installer.ps1` dengan Rust dan Cargo; hasilnya berada di folder `dist`.

Klik dua kali **RASI Bengkulu.exe** di folder proyek. Aplikasi akan terbuka di jendela sendiri. Tutup jendelanya untuk mengakhiri aplikasi. Windows memerlukan Microsoft Edge WebView2 Runtime; runtime ini sudah terpasang pada banyak komputer Windows.

Jika aplikasi belum dibuat atau kode baru saja diubah, jalankan `Build-RASI.ps1` menggunakan PowerShell dari folder ini. Proses tersebut memerlukan [Rust dan Cargo](https://www.rust-lang.org/tools/install), serta koneksi internet saat mengunduh dependensi pertama kali. Tutup RASI sebelum membuat ulang aplikasi. Setelah selesai, klik dua kali **RASI Bengkulu.exe**.

Simpan file aplikasi bersama folder `web/` dan `data/` agar riwayat serta pilihan akun Claude tetap tersedia. Jika memindahkan aplikasi, salin folder proyek bersama `data/`; folder `data/` berisi data pribadi dan tidak disertakan dalam Git. Komputer tujuan juga harus memiliki WebView2 Runtime dan login penyedia AI masing-masing.

## Menggunakan simulasi

Isi judul, konteks, dan pertanyaan yang ingin disimulasikan. Pilih penyedia AI, jumlah agen, dan jumlah putaran, lalu mulai simulasi. Riwayat, konteks, dan hasil tersimpan sebagai file JSON biasa di folder `data/runs`, tanpa enkripsi khusus dari aplikasi. Siapa pun yang dapat membaca folder tersebut dapat membaca isinya. Simpan atau cadangkan folder tersebut jika ingin memindahkan hasil. Versi ini menerima konteks dalam bentuk teks; unggah dokumen belum tersedia. Satu simulasi dapat dijalankan pada satu waktu.

Peta diskusi dapat memperlihatkan urutan berbicara atau tanggapan langsung antaragen. Pada simulasi baru, setiap agen setelah tanggapan pertama ditugaskan untuk menanggapi pendapat agen lain; panah menunjukkan arah dari pendapat awal ke agen yang menanggapinya. Gunakan pilihan putaran atau pilih agen pada peta untuk menyaring linimasa. Simulasi lama tetap dapat dilihat berdasarkan urutan berbicara, karena data tanggapan langsung belum tercatat saat itu. Peta ini menggambarkan diskusi yang disimulasikan, bukan hubungan faktual antarorang atau peta pengetahuan.

Gunakan **Putar ulang** atau geser posisi pemutaran untuk mengikuti tanggapan yang sudah tersimpan. Pemutaran ulang tidak menjalankan simulasi baru. Tombol tema pada bilah samping mengganti mode terang dan gelap; pilihan disimpan pada perangkat ini.

Pada peta, pilih titik bernomor untuk membaca tanggapan yang tercatat. Seret agen untuk mengubah susunan, gunakan tombol tambah dan kurang untuk memperbesar atau memperkecil, dan pilih **Atur ulang peta** untuk kembali ke susunan awal. Susunan sementara berlaku selama simulasi tersebut sedang dibuka dan tidak mengubah data simulasi.

Pilih agen dan putaran secukupnya. Setiap putaran dapat memerlukan beberapa permintaan AI, sehingga simulasi lebih besar dapat memakan waktu dan menggunakan lebih banyak kuota atau biaya. Isi konteks dan pertanyaan akan dikirim ke penyedia AI yang dipilih; pastikan Anda berhak membagikan isinya.

## Penyedia AI

### Codex dan ChatGPT

Pasang [Codex CLI resmi](https://developers.openai.com/codex/cli/) pada komputer yang menjalankan RASI Bengkulu, lalu masuk menggunakan akun Anda melalui alur resmi Codex. Pilih Codex sebagai penyedia di aplikasi. Ketersediaan model dan pemakaian bergantung pada akun serta batas paket. Integrasi ini menjalankan program Codex yang terpasang secara lokal; ini berbeda dari integrasi masuk langsung **Sign in with ChatGPT** di dalam aplikasi.

### DeepSeek API

Untuk menggunakan DeepSeek, siapkan API key sendiri melalui [DeepSeek Platform](https://api-docs.deepseek.com/), kemudian atur sebagai variabel lingkungan `DEEPSEEK_API_KEY` pada komputer yang menjalankan aplikasi sebelum menjalankan `cargo run`. Pemakaian mengikuti tarif dan saldo API DeepSeek. Jangan memasukkan kunci ke source code, repository, atau chat.

### Claude Pro

RASI menggunakan program [Claude Code resmi](https://code.claude.com/docs/en/overview) yang berjalan pada komputer Anda. RASI mencari `claude` di PATH dan, pada Windows, juga mencari binary resmi yang tersedia di Cindy. Masuklah ke Claude Code dengan akun Claude Pro Anda melalui alur resmi Anthropic, lalu pilih **Claude Pro / Claude Code** di RASI. Anda dapat memeriksa status masuk dengan menjalankan `claude auth status` di terminal yang dapat menemukan perintah `claude`. RASI menggunakan konfigurasi masuk bawaan Claude Code; akun yang dipilih khusus dalam Cindy tidak otomatis menjadi akun yang dipilih RASI. Jangan memasukkan kata sandi atau token Claude ke RASI atau ke chat.

Untuk menggunakan profil Claude Code tertentu, simpan alamat direktori profil sebagai satu baris dalam `data/claude-profile.txt`; folder `data/` tidak disertakan di Git. Sebagai pilihan sementara, atur variabel lingkungan `RASI_CLAUDE_CONFIG_DIR` sebelum memulai RASI. Contoh PowerShell: `$env:RASI_CLAUDE_CONFIG_DIR = 'C:\path\ke\profil-claude'`, lalu jalankan `cargo run` pada terminal yang sama. Variabel lingkungan diutamakan jika keduanya tersedia. Nilai ini hanya memilih direktori untuk proses Claude Code; jangan memasukkan token atau kata sandi ke file tersebut. Jika keduanya tidak diatur, Claude Code menggunakan konfigurasi normalnya. Pastikan profil yang dipilih milik akun yang ingin Anda gunakan.

Claude Code menggunakan jatah dan batas akun Anda. Akses dapat ditolak karena kebijakan organisasi, status akun, atau batas pemakaian; keberhasilan login saja tidak menjamin simulasi dapat dijalankan. Jika muncul `oauth_not_allowed_for_organization`, periksa kebijakan organisasi dengan admin atau hubungi dukungan Anthropic.

Anthropic memiliki ketentuan khusus tentang penggunaan Claude Code dalam produk dan kredensial langganan. Penggunaan simulasi otomatis perlu dipastikan sesuai ketentuan yang berlaku; lihat [ketentuan Claude Code](https://code.claude.com/docs/en/legal-and-compliance).

## Keterbatasan

- Keluaran AI dapat keliru, tidak lengkap, atau mencerminkan bias pada masukan dan model. Periksa sumber dan gunakan penilaian manusia sebelum mengambil keputusan.
- Simulasi ini tidak menjamin kesetaraan hasil atau perilaku dengan MiroFish.
- Koneksi dan batas penggunaan setiap penyedia perlu diuji dengan akun pengguna yang bersangkutan; tersedianya pilihan penyedia tidak menjamin semua akun memiliki akses.
