# Website Laporan Belajar Bimbel

Website laporan perkembangan belajar siswa untuk Genza, Science Society, dan Bimbel RB Bu Anik.

- **Tampilan (GitHub Pages):** `index.html` + `config.js`
- **Server dan database (Google Apps Script + Google Sheets):** `apps-script/Code.gs`
- **Spreadsheet awal:** `spreadsheet/Database_Laporan_Belajar_Bimbel.xlsx`

Tanpa server, website berjalan sebagai **mode demo** (data contoh, tidak tersimpan). Ikuti langkah di bawah agar data tersimpan di spreadsheet Anda.

## 1. Siapkan spreadsheet
1. Buka Google Drive > **New > File upload** > pilih `spreadsheet/Database_Laporan_Belajar_Bimbel.xlsx`.
2. Klik dua kali file itu > **Open with Google Sheets** > **File > Save as Google Sheets**.
   (Sheet `Data_*` dan `Teks_Halaman` dipakai website. Sheet lain tetap untuk rumus dan rekap Anda.)

## 2. Pasang server (Apps Script)
1. Di spreadsheet tadi: **Extensions > Apps Script**.
2. Hapus isi `Code.gs` bawaan, tempel seluruh isi `apps-script/Code.gs`.
3. Cari bagian `CFG.TUTOR_AWAL` di bagian atas. **Ganti `user`, `pass`, dan `kode` (6 angka)** dengan milik Anda.
4. Pilih fungsi **`setup`** di menu atas > **Run**. Setujui izin akses yang diminta (satu kali).
   Setup membuat sheet yang diperlukan, kunci rahasia, dan akses tutor.
5. Setelah berhasil, hapus kembali sandi di `CFG.TUTOR_AWAL` dari kode (sandi sudah tersimpan sebagai hash).
6. (Opsional) Klik ikon roda gigi **Project Settings** > centang **Show "appsscript.json"** dan samakan isinya dengan `apps-script/appsscript.json`.

## 3. Terbitkan sebagai Web App
1. **Deploy > New deployment > jenis: Web app**.
2. *Execute as*: **Me**. *Who has access*: **Anyone**.
   (Siapa pun dapat membuka alamatnya, tetapi semua data tetap menuntut login dan token.)
3. **Deploy**, lalu salin **Web app URL** (berakhiran `/exec`).
4. Setiap kali Anda mengubah `Code.gs`: **Deploy > Manage deployments > Edit > Version: New version**.

## 4. Sambungkan tampilan
Buka `config.js`, isi:
```js
window.APP_CONFIG = { API_URL: "https://script.google.com/macros/s/XXXX/exec" };
```

## 5. Terbitkan di GitHub Pages
1. Buat repositori baru di GitHub, unggah isi folder ini (`index.html`, `config.js`, `.nojekyll`, `apps-script/`, `spreadsheet/`, `README.md`).
2. **Settings > Pages > Source: Deploy from a branch > main / (root)**.
3. Alamat website: `https://NAMA-ANDA.github.io/NAMA-REPO/`.
   GitHub Pages gratis memerlukan repositori publik. Tidak ada rahasia di repositori; semua data ada di spreadsheet Anda.

## 6. Pemakaian
- **Siswa:** buka alamat website, masuk dengan username dan sandi dari tutor.
- **Tutor:** di halaman awal, tahan ikon sapaan 3 detik (atau tekan Alt+Shift+T), isi nama pengguna, sandi, dan kode tutor.
- Pertama kali: tab **Pengaturan & Ekspor** > **Muat Data Contoh** untuk mencoba, lalu **Hapus Semua Data Contoh**.
- Ubah redaksi halaman awal: langsung di sheet `Teks_Halaman` (kolom B), atau lewat tab **Teks Halaman**. Website menyegarkan diri tiap 30 detik.
- Data bisa juga diedit langsung di sheet `Data_*`. Jangan ubah kolom `Salt` dan `Hash Sandi` di `Data_Siswa`.

## Keamanan
- Sandi disimpan sebagai hash + salt + pepper rahasia (tidak bisa dibaca kembali). Lupa sandi siswa: tutor menggantinya di **Siswa & Akun > Ganti akun**.
- Server hanya mengirim data milik siswa yang login. Data siswa lain tidak pernah sampai ke browsernya.
- Login gagal 5 kali dikunci 15 menit. Token siswa berlaku 12 jam, tutor 3 jam.
- Simpan dari dua tempat sekaligus (mis. tutor dan edit manual di sheet) dapat bentrok. Website mendeteksinya dan memuat ulang data; ulangi perubahan yang gagal.
- Kuota Google Apps Script berlaku (cukup untuk puluhan siswa; ratusan siswa dengan banyak login bersamaan dapat melambat).
