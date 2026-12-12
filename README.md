# Nilai Labkomku

Sistem penilaian & sesi lab komputer untuk Guru TIK (kelas 4, 5, 6 — 12 rombel).
Semua tabel berperilaku seperti spreadsheet: blok, **Ctrl+C / Ctrl+V** dari dan ke Excel.

**Fitur:** Dashboard · Semua Kelas · Data Siswa (NIS, NISN, Nama, JK, No Duduk) · Peta Duduk 33 kursi (A1–F6) ·
Sesi Lab (bagikan materi, kursi menyala saat siswa masuk, upload tugas ≤ 10 MB) · Absensi H/S/I/A + statistik ·
Jurnal Mengajar · Daftar TP per level · Bank Nilai (tempel dari Quizizz) · Nilai Rapor (Materi 1…n, ASTS, ASAS, NR rata-rata/bobot) ·
Halaman Wali Kelas (salin per kolom, unduh Excel, konfirmasi "sudah diterima") · Unduh Excel di semua laporan ·
Tahun ajaran baru: tempel cerdas (cocok NISN/NIS), Kenaikan Kelas per anak, Arsip Rapor per tahun, grafik Perkembangan Siswa.
Keamanan siswa: kartu kode kursi 4 angka (bisa dibuat ulang, kunci setelah 5x salah) dan saklar "Siswa bisa melihat nilai" (bawaan mati).

## Struktur

```
index.html      ← aplikasi Guru
siswa.html      ← halaman Siswa (PC lab)
walas.html      ← halaman Wali Kelas (?t=TOKEN)
css/style.css
js/config.js    ← ISI GAS_URL di sini
js/core.js · grid.js · denah.js · rapor.js · app.js · pages-data.js · pages-nilai.js · siswa.js · walas.js
backend/Kode.gs + appsscript.json   ← untuk Google Apps Script (tidak ikut ke GitHub Pages)
docs/PRD-Nilai-Labkomku.md
```

## Instalasi

Lihat **[PANDUAN-INSTALASI.md](PANDUAN-INSTALASI.md)**.

---
Dirancang oleh @haryhidayat
- **Kirim WA Walas** — halaman khusus HP: satu ketukan mengirim link Daftar Nilai + panduan singkat ke WhatsApp wali kelas; nomor WA tersimpan per kelas, isi pesan bisa diubah.
- **Tanda tangan guru (scan)** tampil di halaman wali kelas, Arsip, dan **Unduh PDF** (1 halaman A4).
