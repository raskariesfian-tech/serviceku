# Menjalankan ServisKu dengan penyimpanan lokal

ServisKu menyimpan akun dan data servis di `localStorage` browser pada perangkat ini. Tidak ada API, server database, atau sinkronisasi antarperangkat. Jika cache/data browser dihapus, perangkat rusak, atau browser berganti, data dapat hilang. Gunakan perangkat pribadi dan buat cadangan secara berkala.

## Menjalankan aplikasi

File yang dibutuhkan adalah `index.html`, `styles.css`, dan `app.js`. Buka melalui HTTPS atau `localhost` agar fitur hash kata sandi browser tersedia.

Anda juga dapat meng-host file statis di GitHub Pages:

1. Push isi proyek ke repository GitHub.
2. Buka **Settings → Pages**.
3. Pilih deployment dari branch, lalu pilih branch `main` dan folder `/ (root)`.
4. Buka URL HTTPS yang diberikan GitHub Pages.

GitHub Pages hanya menyajikan file aplikasi. Akun dan data tetap tersimpan di browser/perangkat yang digunakan, bukan di repository GitHub.

## Akun dan penyimpanan

- Buat akun lokal melalui halaman login. Kata sandi di-hash di browser sebelum disimpan.
- Data servis setiap akun disimpan terpisah di browser ini. Sesi login juga diingat di perangkat ini.
- Nota garansi dapat diunduh dari tiap data servis sebagai file PNG.
- Data tidak bisa dibuka otomatis dari perangkat atau browser lain.
- Browser developer tools dapat mengakses penyimpanan lokal; ini bukan sistem keamanan untuk komputer bersama. Kata sandi tidak disimpan sebagai teks biasa, tetapi data servis lokal tidak terenkripsi.
- Data lama dari versi sebelumnya akan ditawarkan untuk dipindahkan ke akun lokal saat masuk. Data lama baru dihapus setelah penyimpanan baru berhasil.

Unduhan nota PNG hanya berisi satu data servis dan bukan cadangan seluruh akun. Versi ini belum memiliki tombol ekspor/cadangan semua data. Jangan hapus data situs atau browser jika belum menyiapkan cadangan sendiri; GitHub Pages tidak menyimpan salinan data akun.
