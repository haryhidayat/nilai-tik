# PRD FINAL — Nilai Labkomku

**Sistem Penilaian, Sesi Lab, Absensi & Jurnal Mengajar TIK berbasis Google Apps Script**

| Item | Keterangan |
|---|---|
| Nama Produk | Nilai Labkomku |
| Pemilik Produk | Guru TIK (pengguna tunggal pengelola) |
| Platform | Google Apps Script Web App + Google Sheets (database) + Google Drive (berkas) |
| Versi Dokumen | 1.0 — Final |
| Kredit | Dirancang oleh @haryhidayat |

---

## 1. Judul & Ringkasan Eksekutif

**Nilai Labkomku** adalah aplikasi web untuk Guru TIK yang mengajar **12 rombel** (kelas 4, 5, 6 × 4 rombel). Aplikasi menyatukan seluruh pekerjaan guru di laboratorium komputer dalam satu tempat:

- **Data kelas & siswa** (NIS, NISN, Nama, JK, Nomor Duduk) yang bisa di-*copy-paste* langsung dari/ke Excel.
- **Peta duduk** per kelas sesuai denah lab (A1–F6, 33 kursi) yang **menyala** saat siswa masuk sesi.
- **Sesi pembelajaran**: guru membagikan materi ke PC siswa, siswa masuk memilih nomor duduk & nama, lalu mengunggah tugas.
- **Absensi** (H/S/I/A + tombol "Hadir Semua") dengan statistik kehadiran.
- **Jurnal mengajar** (tanggal, jam, materi, catatan).
- **Bank nilai berbasis spreadsheet** (dari tugas upload, Quizizz, atau input manual) yang dikaitkan ke **TP per level**.
- **Kelola Nilai Rapor**: guru memilih nilai mana yang menjadi kolom "Materi 1…n", ASTS, ASAS, dan NR (rumus rata-rata atau bobot).
- **Kirim nilai ke Wali Kelas** melalui link ber-token per kelas, dalam format "Daftar Nilai Rapor" sekolah, yang bisa disalin seperti spreadsheet dan dikonfirmasi "sudah diterima".
- **Unduh Excel** untuk seluruh laporan.

Prinsip utama: **semua tabel berperilaku seperti spreadsheet** — bisa diblok, di-*copy* (Ctrl+C) dan di-*paste* (Ctrl+V) dari/ke Excel atau Google Sheets.

---

## 2. Latar Belakang & Tujuan Produk

### 2.1 Masalah
1. Nilai, absensi, jurnal, dan denah duduk tersebar di banyak file Excel terpisah per kelas.
2. Menyusun "Daftar Nilai Rapor" untuk 12 wali kelas dilakukan manual dan berulang tiap periode (STS/SAS, Ganjil/Genap).
3. Pengumpulan tugas digital siswa di lab tidak terpusat dan sulit dinilai.
4. Tidak ada bukti/konfirmasi bahwa wali kelas sudah menerima nilai.
5. Kehadiran siswa di lab tidak terekap dalam statistik.

### 2.2 Tujuan
| # | Tujuan | Indikator Keberhasilan |
|---|---|---|
| T1 | Satu pusat data nilai TIK untuk 12 rombel | Semua nilai periode berjalan tersimpan di satu spreadsheet database |
| T2 | Input data secepat Excel | Data siswa/nilai 1 kelas (±33 baris) bisa ditempel sekali paste |
| T3 | Distribusi nilai ke wali kelas otomatis | Wali kelas menerima nilai via link tanpa kirim file manual |
| T4 | Sesi lab terkendali | Guru melihat siapa yang sudah login di denah secara langsung |
| T5 | Rekap kehadiran & jurnal siap laporan | Statistik kehadiran dan jurnal bisa diunduh sebagai Excel |

### 2.3 Di Luar Cakupan (versi ini)
- Mode gelap.
- Notifikasi email otomatis.
- Foto pada jurnal.
- Login siswa dengan akun/sandi pribadi.
- Akses multi-guru (hanya satu akun guru pengelola).

---

## 3. Target Pengguna & Matriks Hak Akses (RBAC)

### 3.1 Peran
| Peran | Siapa | Cara Masuk |
|---|---|---|
| **Guru (Admin)** | Guru TIK | Username + sandi aplikasi (default sandi `1234`) |
| **Siswa** | Siswa kelas 4–6 (putra & putri digabung per rombel) | Halaman siswa → pilih kelas dari sesi aktif → klik nomor duduk di denah → konfirmasi nama. Hanya saat sesi aktif. |
| **Wali Kelas** | 12 wali kelas | Link unik per kelas: `…/exec?walas=<TOKEN>`. Tanpa login. |

### 3.2 Matriks Hak Akses
| Fitur | Guru | Siswa | Wali Kelas |
|---|---|---|---|
| Dashboard & statistik | ✅ Penuh | ❌ | ❌ |
| Pengaturan (logo, nama guru, sekolah, TA, periode) | ✅ | ❌ | ❌ |
| Kelola Kelas & Wali Kelas, buat/reset token | ✅ | ❌ | ❌ |
| Data Siswa (CRUD, paste massal) | ✅ | ❌ | ❌ |
| Peta Duduk (atur nomor duduk) | ✅ | 👁 Lihat denah kelasnya saat login | ❌ |
| Daftar TP per level | ✅ | ❌ | ❌ |
| Sesi Pembelajaran (buka/tutup, share materi) | ✅ | 👁 Lihat & unduh materi sesi aktif | ❌ |
| Upload Tugas | ✅ Lihat & nilai | ✅ Unggah milik sendiri (≤10 MB) | ❌ |
| Lihat nilai tugas | ✅ | 👁 Hanya jika guru menyalakan "Tampilkan ke siswa" | ❌ |
| Absensi | ✅ Isi & rekap | ❌ | ❌ |
| Jurnal Mengajar | ✅ | ❌ | ❌ |
| Bank Nilai (spreadsheet nilai) | ✅ | ❌ | ❌ |
| Kelola Nilai Rapor & Kirim ke Walas | ✅ | ❌ | ❌ |
| Halaman Daftar Nilai Rapor | ✅ Pratinjau | ❌ | 👁 Lihat & salin kelas sendiri, klik "Sudah Diterima" |
| Unduh Excel | ✅ | ❌ | ✅ Kelas sendiri |

---

## 4. Arsitektur Data (Google Sheets & Google Drive) serta Integrasi Workspace

### 4.1 Gambaran Arsitektur
```
[Browser Guru]   [Browser PC Siswa ×33]   [Browser Wali Kelas]
        \                 |                        /
         \_____ Google Apps Script Web App (doGet) ___/
                    |  google.script.run (JSON)
        +-----------+-------------+
        |                         |
 Google Sheets (DB_NilaiLabkomku) Google Drive (folder Nilai Labkomku)
                                  ├── Logo/
                                  ├── Materi/<TA>/<Kelas>/<Sesi>/
                                  └── Tugas/<TA>/<Kelas>/<Sesi>/
```

Deploy: **Execute as: Me (pemilik)**, **Who has access: Anyone**. Semua otorisasi peran dilakukan di server (token guru, token wali kelas, validasi sesi siswa).

### 4.2 Struktur Spreadsheet Database (`DB_NilaiLabkomku`)

Konvensi: baris 1 = header, ID memakai format teks (mis. `SIS-0001`), tanggal disimpan ISO `yyyy-MM-dd`, waktu `yyyy-MM-dd HH:mm:ss`, zona waktu `Asia/Jakarta`.

#### 1) `Pengaturan` (key–value)
| key | contoh value |
|---|---|
| nama_aplikasi | Nilai Labkomku |
| nama_sekolah | SDIT AL-MULTAZAM |
| kota_ttd | Kuningan |
| nama_guru | (nama Guru TIK) |
| nip_guru | (opsional) |
| nama_kepsek | (nama Kepala Sekolah) |
| nip_kepsek | (opsional) |
| mata_pelajaran | TIK / Informatika |
| logo_file_id | (ID file logo di Drive) |
| foto_guru_file_id | (opsional) |
| id_tahun_ajaran_aktif | TA-2026 |
| id_periode_aktif | PER-2026-1-STS |
| rumus_nr_default | RATA2 |
| maks_upload_mb | 10 |
| kredit | Dirancang oleh @haryhidayat |

#### 2) `Users`
| username | password | nama | peran | aktif |
|---|---|---|---|---|
| guru | 1234 | (nama Guru TIK) | GURU | TRUE |

> Sandi disimpan **apa adanya (tanpa hash)** sesuai permintaan pengguna agar bisa diubah langsung di spreadsheet. **Konsekuensi:** siapa pun yang memiliki akses ke file spreadsheet dapat membaca sandi; file DB **tidak boleh dibagikan**.

#### 3) `TahunAjaran`
| id_ta | label | aktif |
|---|---|---|
| TA-2026 | 2026/2027 | TRUE |

#### 4) `Periode`
| id_periode | id_ta | semester | jenis | label | ada_nr | tgl_ttd | aktif |
|---|---|---|---|---|---|---|---|
| PER-2026-1-STS | TA-2026 | Ganjil | STS | STS Ganjil 2026/2027 | FALSE | 2026-09-20 | FALSE |
| PER-2026-1-SAS | TA-2026 | Ganjil | SAS | SAS Ganjil 2026/2027 | TRUE | 2026-12-12 | TRUE |
| PER-2026-2-STS | TA-2026 | Genap | STS | STS Genap 2026/2027 | FALSE | | FALSE |
| PER-2026-2-SAS | TA-2026 | Genap | SAS | SAS Genap 2026/2027 | TRUE | | FALSE |

> **Aturan bisnis:** periode berjenis **STS tidak memiliki NR** (kolom ASAS & NR tidak ditampilkan). NR hanya ada pada periode **SAS**.

#### 5) `Kelas` (12 baris)
| id_kelas | level | rombel | nama_kelas | nama_walas | token_walas | aktif |
|---|---|---|---|---|---|---|
| K4-ABUDZAR | 4 | ABU DZAR | 4 Abu Dzar | … | (acak 24 karakter) | TRUE |
| K4-JAFAR | 4 | JA'FAR | 4 Ja'far | … | … | TRUE |
| K4-KHALID | 4 | KHALID | 4 Khalid | … | … | TRUE |
| K4-UBAY | 4 | UBAY | 4 Ubay | … | … | TRUE |
| K5-ABBAS | 5 | ABBAS | 5 Abbas | … | … | TRUE |
| K5-HAMZAH | 5 | HAMZAH | 5 Hamzah | … | … | TRUE |
| K5-MUADZ | 5 | MUADZ | 5 Muadz | … | … | TRUE |
| K5-ZAID | 5 | ZAID | 5 Zaid | … | … | TRUE |
| K6-ABDULLAH | 6 | ABDULLAH | 6 Abdullah | … | … | TRUE |
| K6-AMRU | 6 | AMRU | 6 Amru | … | … | TRUE |
| K6-MUSHAB | 6 | MUSH'AB | 6 Mush'ab | … | … | TRUE |
| K6-SALMAN | 6 | SALMAN | 6 Salman | … | … | TRUE |

#### 6) `Siswa`
| id_siswa | id_kelas | no_absen | nis | nisn | nama | jk | no_duduk | aktif |
|---|---|---|---|---|---|---|---|---|
| SIS-0001 | K4-ABUDZAR | 1 | 2401 | 0151234567 | … | L | A1 | TRUE |

- `jk`: `L` / `P`. `no_duduk`: salah satu dari 33 kode kursi (lihat 4.3), **unik per kelas**.
- NIS/NISN disimpan sebagai **teks** (menjaga angka 0 di depan).

#### 7) `TP` (Tujuan Pembelajaran per level)
| id_tp | level | semester | kode | deskripsi | urutan | aktif |
|---|---|---|---|---|---|---|
| TP-4-01 | 4 | Ganjil | TP 4.1 | Mengenal perangkat keras komputer | 1 | TRUE |

#### 8) `Penilaian` (header kolom nilai di Bank Nilai)
| id_penilaian | id_periode | level | id_kelas | judul | jenis | sumber | id_tp | tanggal | nilai_maks | tampil_ke_siswa | id_sesi |
|---|---|---|---|---|---|---|---|---|---|---|---|
| PN-0001 | PER-2026-1-SAS | 4 | *(kosong = semua rombel level 4)* | Tugas Mengetik | TUGAS | UPLOAD | TP-4-01 | 2026-08-12 | 100 | FALSE | SES-0003 |

- `jenis`: `TUGAS` · `KUIS` · `PRAKTIK` · `ULANGAN` · `ASTS` · `ASAS` · `LAINNYA`
- `sumber`: `UPLOAD` (dari pengumpulan tugas) · `MANUAL` · `QUIZIZZ` (paste dari ekspor Quizizz)
- `tampil_ke_siswa`: guru bebas menyalakan/mematikan kapan saja.

#### 9) `Nilai` (format panjang: satu baris = satu nilai siswa)
| id_penilaian | id_siswa | nilai | catatan | diperbarui |
|---|---|---|---|---|

#### 10) `SusunanRapor` (hasil menu Kelola Nilai)
| id_susunan | id_periode | level | urutan | label_kolom | tipe | id_tp | sumber_penilaian | metode_gabung | bobot |
|---|---|---|---|---|---|---|---|---|---|
| SR-001 | PER-2026-1-SAS | 4 | 1 | Materi 1 | MATERI | TP-4-01 | PN-0001,PN-0004 | RATA2 | 1 |
| SR-006 | PER-2026-1-SAS | 4 | 6 | ASTS | ASTS | | PN-0010 | AMBIL | 1 |
| SR-007 | PER-2026-1-SAS | 4 | 7 | ASAS | ASAS | | PN-0015 | AMBIL | 1 |

- Jumlah kolom `MATERI` **fleksibel** (1…n) per level & periode; susunan bisa disalin dari periode lain.
- `metode_gabung` bila satu kolom berasal dari beberapa penilaian: `RATA2` (default) · `MAKS` · `TERAKHIR`.

#### 11) `RumusNR`
| id_periode | level | metode | bobot_materi | bobot_asts | bobot_asas | pembulatan |
|---|---|---|---|---|---|---|
| PER-2026-1-SAS | 4 | RATA2 | | | | BULAT |

- `RATA2` (**default**): NR = rata-rata seluruh kolom (Materi 1…n, ASTS, ASAS), dibulatkan. *Contoh dari format sekolah: 70,70,80,80,70,80,80 → 75,7 → **76**.*
- `BOBOT`: NR = (rata-rata Materi × b1 + ASTS × b2 + ASAS × b3) / (b1+b2+b3), contoh 50/25/25.

#### 12) `KirimNilai` (riwayat pengiriman ke wali kelas)
| id_kirim | id_periode | id_kelas | versi | waktu_kirim | data_json | status | waktu_terima |
|---|---|---|---|---|---|---|---|
| KR-0001 | PER-2026-1-SAS | K4-ABUDZAR | 1 | 2026-12-10 09:00 | (snapshot tabel) | DITERIMA | 2026-12-10 10:12 |

- Menyimpan **snapshot** agar wali kelas melihat nilai yang memang dikirim (bukan draf yang sedang diedit guru).
- `status`: `TERKIRIM` → `DITERIMA`. Kirim ulang membuat `versi` baru dan status kembali `TERKIRIM`.

#### 13) `Sesi`
| id_sesi | id_kelas | tanggal | judul | deskripsi | status | mulai | aktif_sampai | izinkan_upload | id_penilaian | dibuat |
|---|---|---|---|---|---|---|---|---|---|---|
| SES-0003 | K4-ABUDZAR | 2026-08-12 | Mengetik 10 Jari | … | AKTIF | 2026-08-12 07:30 | 2026-08-19 23:59 | TRUE | PN-0001 | … |

- `status`: `DRAF` · `AKTIF` · `DITUTUP`. Sesi otomatis dianggap tutup setelah `aktif_sampai`; guru juga bisa mengaktifkan/menutup manual.

#### 14) `MateriSesi`
| id_materi | id_sesi | tipe | nama | file_id / url | urutan |
|---|---|---|---|---|---|
| | | FILE / LINK | | | |

#### 15) `LoginSesi` (kursi menyala)
| id_sesi | id_siswa | no_duduk | waktu_login | kunci_perangkat | aktif |
|---|---|---|---|---|---|

#### 16) `Pengumpulan` (tugas siswa)
| id_kumpul | id_sesi | id_penilaian | id_siswa | file_id | nama_file | ukuran_kb | waktu_kumpul | terlambat | nilai | komentar | dinilai |
|---|---|---|---|---|---|---|---|---|---|---|---|

- Nilai tugas yang diisi di sini otomatis tersinkron ke sheet `Nilai` (id_penilaian terkait).

#### 17) `Absensi`
| tanggal | id_kelas | id_siswa | status | id_sesi | keterangan |
|---|---|---|---|---|---|
| | | | H / S / I / A | | |

#### 18) `Jurnal`
| id_jurnal | tanggal | id_kelas | jam_mulai | jam_selesai | materi | id_tp | catatan |
|---|---|---|---|---|---|---|---|

- `catatan` opsional; **tanpa foto**.

#### 19) `Log` (opsional, audit ringan)
| waktu | aktor | aksi | detail |

### 4.3 Denah Lab (konfigurasi tetap, 33 kursi)

Tampilan dari sudut pandang guru (meja guru & pintu di bagian bawah):

```
  Blok Kiri          Blok Tengah          Blok Kanan
 ┌────┬────┐        ┌────┬────┐          ┌────┬────┐
 │ F6 │ E6 │        │    │    │          │ B6 │    │
 │ F5 │ E5 │        │ D5 │ C5 │          │ B5 │ A5 │
 │ F4 │ E4 │        │ D4 │ C4 │          │ B4 │ A4 │
 │ F3 │ E3 │        │ D3 │ C3 │          │ B3 │ A3 │
 │ F2 │ E2 │        │ D2 │ C2 │          │ B2 │ A2 │
 │ F1 │ E1 │        │ D1 │ C1 │          │ B1 │ A1 │
 └────┴────┘        └────┴────┘          └────┴────┘
                                                Pintu
          MEJA GURU
```

| Kolom | Kursi | Jumlah |
|---|---|---|
| A | A1–A5 | 5 |
| B | B1–B6 | 6 |
| C | C1–C5 | 5 |
| D | D1–D5 | 5 |
| E | E1–E6 | 6 |
| F | F1–F6 | 6 |
| **Total** | | **33** |

Disimpan sebagai konstanta di kode (`SEAT_LAYOUT`) beserta posisi grid-nya, sehingga denah selalu digambar persis seperti di atas.

### 4.4 Google Drive
| Folder | Isi | Akses |
|---|---|---|
| `Nilai Labkomku/Logo` | Logo sekolah, foto guru | Pemilik; disajikan sebagai base64/thumbnail |
| `Nilai Labkomku/Materi/<TA>/<Kelas>/<Sesi>` | Materi yang dibagikan | File di-share "Anyone with link – Viewer" agar PC siswa bisa membuka |
| `Nilai Labkomku/Tugas/<TA>/<Kelas>/<Sesi>` | Unggahan siswa, nama file `NoDuduk_Nama_Judul.ext` | Hanya pemilik (guru) |

### 4.5 Integrasi Workspace
- **Google Sheets**: database utama.
- **Google Drive**: logo, materi, dan tugas siswa.
- **Gmail**: **tidak dipakai** (distribusi lewat halaman/link).
- **Unduh Excel**: dibuat di browser (pustaka SheetJS) dari data tabel yang sedang tampil, berformat `.xlsx`.

---

## 5. Persyaratan Fungsional (User Stories & Acceptance Criteria)

Kode: **G** = Guru, **S** = Siswa, **W** = Wali Kelas.

### F-01 Login Guru
**Sebagai** guru, **saya ingin** masuk dengan username & sandi **agar** hanya saya yang mengelola data.
- AC1: Login dicocokkan dengan sheet `Users` (sandi teks biasa, default `1234`).
- AC2: Berhasil login → server membuat token sesi (CacheService, 6 jam) disimpan di `localStorage`; semua panggilan guru menyertakan token.
- AC3: Ada menu **Ganti Sandi** di Pengaturan; sandi juga dapat diubah langsung dari spreadsheet.
- AC4: Tombol **Keluar** menghapus token.

### F-02 Pengaturan Aplikasi
- AC1: Guru dapat mengunggah **logo** (PNG/JPG ≤ 2 MB) yang tampil di sidebar, halaman siswa, dan kop Daftar Nilai Rapor.
- AC2: Guru mengisi **Nama Guru TIK**, nama sekolah, mata pelajaran, kota tanda tangan, nama Kepala Sekolah.
- AC3: Guru mengatur **Tahun Ajaran** dan **Periode** (STS Ganjil, SAS Ganjil, STS Genap, SAS Genap) serta memilih periode **aktif**.
- AC4: Footer setiap halaman menampilkan **"Dirancang oleh @haryhidayat"**.

### F-03 Kelola Kelas & Wali Kelas
- AC1: Tabel 12 rombel tampil dalam format spreadsheet; kolom **Nama Wali Kelas** dapat diisi/ditempel massal.
- AC2: Tombol **Buat/Reset Token** per kelas; tombol **Salin Link Walas** menyalin URL `…/exec?walas=<TOKEN>`.
- AC3: Reset token membuat link lama tidak berlaku.

### F-04 Data Siswa (spreadsheet siap paste)
**Sebagai** guru, **saya ingin** menempel data siswa dari Excel **agar** input 33 siswa cukup sekali paste.
- AC1: Kolom: No, NIS, NISN, Nama Siswa, JK, Nomor Duduk.
- AC2: Blok sel di Excel → Ctrl+C → klik sel di aplikasi → Ctrl+V: data terisi sesuai posisi sel (format TSV); baris baru dibuat otomatis.
- AC3: Validasi sebelum simpan: JK hanya L/P; Nomor Duduk harus salah satu dari 33 kode dan **tidak boleh ganda dalam satu kelas**; NIS/NISN diperlakukan sebagai teks. Sel bermasalah ditandai merah dengan keterangan.
- AC4: Filter kelas; mode **"Semua Kelas"** menampilkan kolom Kelas sehingga data 12 rombel bisa ditempel sekaligus.
- AC5: Ctrl+C dari aplikasi menghasilkan teks yang bisa ditempel kembali ke Excel.
- AC6: Tombol **Simpan** (batch), **Tambah Baris**, **Hapus Baris**, **Unduh Excel**.

### F-05 Peta Duduk
- AC1: Denah per kelas digambar sesuai 4.3 (blok kiri F/E, tengah D/C, kanan B/A, meja guru & pintu).
- AC2: Setiap kursi menampilkan kode kursi + nama siswa (warna berbeda L/P); kursi kosong tampil abu-abu.
- AC3: Guru dapat memindahkan siswa dengan **seret-lepas** atau memilih dari daftar; perubahan menyimpan `no_duduk`.
- AC4: Dalam mode sesi aktif, kursi siswa yang sudah login **menyala** (hijau) beserta jam login; diperbarui otomatis setiap ±10 detik.
- AC5: Denah bisa dicetak.

### F-06 Daftar TP per Level
- AC1: Tab Level 4 / 5 / 6; tabel spreadsheet: Kode TP, Deskripsi, Semester, Urutan, Aktif.
- AC2: Bisa paste massal dari dokumen TP/ATP.
- AC3: TP yang sudah dipakai penilaian tidak bisa dihapus (hanya dinonaktifkan).

### F-07 Sesi Pembelajaran (share materi ke PC siswa)
**Sebagai** guru, **saya ingin** membuka sesi untuk satu kelas dan membagikan materi **agar** siswa langsung membukanya dari PC lab.
- AC1: Form sesi: kelas, judul, deskripsi, TP (opsional), materi (unggah file atau tempel link), **izinkan upload tugas** (ya/tidak), **aktif sampai** (tanggal & jam).
- AC2: Tombol **Aktifkan** / **Tutup** manual; sesi otomatis tertutup setelah `aktif_sampai`.
- AC3: Jika upload tugas diizinkan, sistem otomatis membuat **kolom Penilaian** (jenis TUGAS, sumber UPLOAD) yang terhubung ke sesi.
- AC4: Layar **Monitor Sesi** menampilkan: denah menyala, jumlah login/total siswa, daftar tugas masuk, tombol **Reset Login** per siswa.

### F-08 Masuk Siswa ke Sesi
**Sebagai** siswa, **saya ingin** masuk dengan memilih nomor duduk dan nama **agar** cepat tanpa kata sandi.
- AC1: Halaman siswa (`…/exec?siswa`) hanya menampilkan kelas yang **sedang punya sesi aktif**; jika tidak ada, muncul pesan "Belum ada sesi aktif".
- AC2: Siswa memilih kelas → denah tampil → klik kursinya → muncul nama sesuai data guru → **Konfirmasi**.
- AC3: Satu siswa hanya bisa login di **satu perangkat** per sesi; percobaan kedua ditolak dengan pesan "Hubungi guru". Guru dapat me-reset. *(Asumsi — lihat 9.)*
- AC4: Setelah masuk, siswa melihat: judul sesi, materi (unduh/buka), form unggah tugas, status pengumpulan, dan nilai **hanya jika** `tampil_ke_siswa` = ya.
- AC5: Login siswa otomatis tercatat di `LoginSesi` dan kursinya menyala di layar guru.

### F-09 Upload Tugas Siswa
- AC1: Format yang diterima: dokumen Office, PDF, gambar, ZIP, dan file proyek (mis. `.sb3`); **maksimal 10 MB**; ditolak dengan pesan jelas bila lebih.
- AC2: File tersimpan di folder Drive sesi dengan nama `NoDuduk_Nama_Judul.ext`.
- AC3: Siswa boleh mengganti unggahan selama sesi aktif (versi terakhir yang dipakai).
- AC4: Upload setelah `aktif_sampai` ditolak, kecuali guru mengaktifkan ulang sesi.
- AC5: Indikator proses unggah (progress) dan pesan berhasil.

### F-10 Penilaian Tugas oleh Guru
- AC1: Daftar Pengumpulan per sesi berbentuk spreadsheet: No Duduk, Nama, Waktu Kumpul, Status (Tepat/Terlambat/Belum), tombol Buka File, **Nilai**, Komentar.
- AC2: Nilai bisa diketik atau di-paste satu kolom sekaligus.
- AC3: Nilai otomatis masuk ke Bank Nilai (kolom penilaian sesi tersebut).
- AC4: Saklar **Tampilkan nilai ke siswa** per penilaian.

### F-11 Absensi
- AC1: Pilih kelas & tanggal (default hari ini; terhubung ke sesi bila ada).
- AC2: Tombol **Hadir Semua** mengisi H untuk semua, lalu guru mengubah yang S/I/A.
- AC3: Opsi **isi otomatis dari login sesi** (yang login = H) sebagai saran yang bisa diubah guru.
- AC4: Rekap per siswa (jumlah H/S/I/A, % hadir) dan per kelas; **statistik kehadiran** tampil di dashboard.
- AC5: Rekap absensi bisa disalin dan diunduh Excel (bentuk matriks siswa × tanggal).

### F-12 Jurnal Mengajar
- AC1: Kolom: Tanggal, Kelas, Jam Mulai, Jam Selesai, Materi, TP (opsional), Catatan (opsional). **Tanpa foto.**
- AC2: Tampilan spreadsheet; bisa paste massal; filter per kelas/bulan.
- AC3: Unduh Excel.

### F-13 Bank Nilai (spreadsheet nilai)
**Sebagai** guru, **saya ingin** mencatat semua nilai seperti di Excel, termasuk dari Quizizz.
- AC1: Pilih kelas & periode → tabel: No, Nama, lalu **satu kolom per Penilaian** (judul + kode TP di header).
- AC2: **Tambah Kolom Nilai**: judul, jenis, sumber, TP, tanggal, untuk satu rombel atau seluruh level.
- AC3: Paste nilai dari Quizizz/Excel: tempel satu kolom nilai, atau **tempel dua kolom (Nama, Nilai)** lalu sistem mencocokkan nama siswa (pencocokan longgar huruf besar/kecil & spasi) dan menampilkan baris yang tidak cocok untuk dipilih manual.
- AC4: Validasi angka 0–100 (atau `nilai_maks`); sel kosong = belum dinilai.
- AC5: Header kolom menampilkan saklar **Tampil ke siswa**.

### F-14 Kelola Nilai Rapor
**Sebagai** guru, **saya ingin** memilih nilai mana yang menjadi kolom rapor **agar** susunannya fleksibel.
- AC1: Pilih periode & level → daftar kolom rapor yang dapat ditambah/dihapus/diurutkan: **Materi 1…n** (jumlah bebas), **ASTS**, dan **ASAS** (ASAS hanya pada periode SAS).
- AC2: Setiap kolom Materi: pilih TP dan **centang satu atau lebih penilaian** sumbernya + metode gabung (rata-rata default).
- AC3: Rumus NR dapat dipilih: **Rata-rata (default)** atau **Bobot** (isi persen materi/ASTS/ASAS), pembulatan ke bilangan bulat.
- AC4: **Periode STS: kolom NR tidak ada** (format hanya Materi + ASTS).
- AC5: Pratinjau langsung tabel Daftar Nilai Rapor per rombel, termasuk baris **Jumlah, Rata-Rata, Nilai Tertinggi, Nilai Terendah**.
- AC6: Tombol **Salin susunan dari periode/level lain**.

### F-15 Kirim Nilai ke Wali Kelas
- AC1: Dari pratinjau, guru memilih satu atau beberapa rombel → **Kirim**. Sistem menyimpan snapshot ke `KirimNilai`.
- AC2: Kirim ulang membuat versi baru; wali kelas melihat penanda "Diperbarui".
- AC3: Dashboard menampilkan status per kelas: **Belum dikirim / Terkirim / Diterima (jam)**.

### F-16 Halaman Wali Kelas (Daftar Nilai Rapor)
**Sebagai** wali kelas, **saya ingin** melihat dan menyalin nilai TIK kelas saya **agar** bisa ditempel ke rapor.
- AC1: Diakses via `…/exec?walas=<TOKEN>`; token salah/direset → pesan "Link tidak berlaku". Hanya kelas pemilik token yang tampil.
- AC2: Tata letak mengikuti format sekolah:
  - Kop: logo, **DAFTAR NILAI RAPOR**, **SDIT AL-MULTAZAM**, **SEMESTER {GANJIL/GENAP} TAHUN AJARAN {TA}**.
  - Mata Pelajaran, Kelas, **Nama Wali Kelas**.
  - Tabel: No, NIS, NISN, Nama Siswa, **Asesmen Sumatif Lingkup Materi** (Materi 1…n), **Asesmen Sumatif Akhir Semester** (ASTS, ASAS), **NR** — mengikuti aturan periode.
  - Baris ringkasan: Jumlah, Rata-Rata, Nilai Tertinggi, Nilai Terendah.
  - Kaki: "Mengetahui, Kepala Sekolah" (kiri) dan "{Kota}, {tanggal}, Guru Bidang Studi" (kanan) dengan nama.
- AC3: Wali kelas dapat **memblok sel bebas** (seperti Excel) lalu Ctrl+C, serta tombol **Salin per kolom** (ikon di header) dan **Salin Semua** (hasil TSV siap paste ke Excel/Google Sheets/aplikasi rapor).
- AC4: Tombol **Unduh Excel** dan **Cetak**.
- AC5: Tombol **✔ Nilai sudah saya terima** → status `DITERIMA` + waktu tercatat dan tampil di dashboard guru.
- AC6: Wali kelas **tidak dapat mengubah** nilai.

### F-17 Dashboard Guru
- AC1: **Kartu ringkasan**: total siswa, sesi aktif hari ini, tugas belum dinilai, kelas yang nilainya sudah diterima walas.
- AC2: **Grafik kehadiran** per kelas (persentase hadir per minggu).
- AC3: **Rata-rata nilai** per kelas dan per TP.
- AC4: **Tugas masuk vs belum mengumpulkan** per sesi.
- AC5: **Status wali kelas** (belum dikirim / terkirim / diterima) untuk 12 kelas.
- AC6: Panel kanan: **profil Guru TIK** (foto, nama, mapel), **sesi aktif saat ini** (dengan pintasan ke Monitor Sesi), **daftar tugas belum dinilai**.
- AC7: Filter Tahun Ajaran & Periode berlaku untuk seluruh dashboard.

### F-18 Menu "Semua Kelas"
- AC1: Kisi 12 kartu kelas (dikelompokkan per level): jumlah siswa (L/P), % kehadiran, rata-rata nilai, status kirim nilai, nama wali kelas.
- AC2: Klik kartu membuka halaman kelas dengan tab: Siswa · Peta Duduk · Absensi · Jurnal · Nilai · Rapor.

### F-19 Perilaku Spreadsheet (berlaku di semua tabel)
- AC1: Pilih sel/rentang dengan klik-seret atau Shift+panah; Ctrl+A memilih semua.
- AC2: Ctrl+C menyalin rentang sebagai TSV; Ctrl+V menempel TSV dari Excel/Sheets mulai dari sel aktif.
- AC3: Navigasi panah/Tab/Enter; ketik langsung untuk mengubah sel; Delete mengosongkan rentang.
- AC4: Undo (Ctrl+Z) minimal untuk perubahan yang belum disimpan.
- AC5: Penanda perubahan belum disimpan + tombol **Simpan** batch; peringatan saat meninggalkan halaman dengan perubahan belum disimpan.
- AC6: Tabel hanya-baca (halaman wali kelas) tetap mendukung pemilihan rentang & salin.

---

## 6. Persyaratan Non-Fungsional & Keterbatasan Spesifik GAS

### 6.1 Kinerja & Kapasitas
| Aspek | Target |
|---|---|
| Data | 12 kelas × ±33 siswa ≈ 400 siswa; ±50 penilaian/periode → ±20.000 baris `Nilai`/tahun (aman untuk Sheets) |
| Login sesi bersamaan | ±33 siswa dalam 1–2 menit, 1–2 sesi per hari |
| Waktu muat halaman | < 3 detik untuk tabel 1 kelas |
| Simpan tabel | Batch satu panggilan (`setValues`), bukan per sel |

### 6.2 Keterbatasan GAS & Mitigasi
| Keterbatasan | Dampak | Mitigasi |
|---|---|---|
| Batas eksekusi bersamaan web app (±30 per pemilik skrip) | 33 siswa login serentak bisa ada yang gagal | Panggilan login sangat ringan; **retry otomatis** dengan jeda acak di klien (3×); data denah & siswa diambil dari CacheService |
| Tidak ada koneksi real-time (websocket) | Kursi menyala tidak instan | Polling ringan tiap ±10 detik dari layar guru ke cache, bukan langsung ke Sheet |
| Tulis bersamaan ke Sheet | Data bentrok | `LockService` untuk penulisan `LoginSesi`, `Pengumpulan`, `Nilai` |
| Batas ukuran payload `google.script.run` | Upload besar gagal | Batas 10 MB, kirim base64 sekali panggilan; validasi ukuran di klien sebelum kirim |
| Waktu eksekusi maks 6 menit | Proses massal lama | Operasi per kelas/periode; paste massal disimpan batch |
| Kuota harian Drive/URL Fetch | Kecil untuk skala ini | Tidak ada pemakaian UrlFetch; Drive hanya untuk upload |
| HtmlService di dalam iframe Google | Clipboard API dibatasi | Gunakan event `copy`/`paste` bawaan browser (Ctrl+C/V) + fallback `textarea` tersembunyi untuk tombol Salin |

### 6.3 Keamanan
- Semua fungsi server guru memeriksa token sesi; fungsi wali kelas memeriksa token walas & membatasi ke `id_kelas` miliknya; fungsi siswa memeriksa sesi aktif & `id_siswa` yang login.
- Token wali kelas acak (≥24 karakter), bisa di-reset.
- **Sandi guru disimpan tanpa hash atas permintaan pengguna** — risiko diterima; mitigasi: file DB tidak dibagikan, link aplikasi tidak menampilkan isi Sheet.
- ID spreadsheet & folder Drive disimpan di **Script Properties**, bukan di kode frontend.
- Input dibersihkan (escape HTML) sebelum ditampilkan.

### 6.4 Kegunaan & Tampilan
- Bahasa Indonesia; format tanggal `dd MMMM yyyy`.
- Responsif: utama desktop (PC lab & laptop), halaman wali kelas tetap terbaca di HP.
- Tanpa mode gelap.

---

## 7. Spesifikasi Antarmuka (Frontend) & Alur Kerja Client-Server

### 7.1 Gaya Visual (mengacu referensi dashboard hijau)
| Elemen | Spesifikasi |
|---|---|
| Tata letak | 3 kolom: **sidebar kiri hijau** (logo + nama aplikasi + menu), **konten tengah** abu sangat muda, **panel kanan** hijau pucat |
| Warna utama | Hijau `#45BE7A`; hijau tua `#1E7A46`; hijau pucat `#DDF1E4`; navy aksen `#1F2A44`; latar `#F3F5F7`; putih kartu |
| Status | Hadir/terkirim hijau, Sakit biru, Izin kuning, Alpa merah, Diterima hijau tua |
| Bentuk | Kartu sudut membulat 16–20 px, bayangan lembut; menu aktif berbentuk "pil" putih menempel ke konten |
| Huruf | Poppins / Inter |
| Kartu statistik | Gradasi hijau & navy dengan sparkline kecil (seperti kartu bawah referensi) |
| Banner sapaan | "Assalamu'alaikum, {Nama Guru}" + tanggal hari ini + ilustrasi sederhana |
| Footer | "Dirancang oleh @haryhidayat" |

### 7.2 Peta Halaman
**Guru (SPA, satu URL, navigasi tanpa muat ulang):**
1. Login
2. Dashboard
3. Semua Kelas → Detail Kelas (tab Siswa · Peta Duduk · Absensi · Jurnal · Nilai · Rapor)
4. Data Siswa
5. Peta Duduk
6. Sesi Pembelajaran (daftar sesi, buat sesi, Monitor Sesi)
7. Tugas Masuk (penilaian tugas)
8. Absensi
9. Jurnal Mengajar
10. Daftar TP
11. Bank Nilai
12. Kelola Nilai Rapor (susunan kolom, rumus NR, pratinjau, kirim)
13. Status Wali Kelas
14. Pengaturan (profil guru & logo, sekolah, tahun ajaran & periode, kelas & wali kelas & token, ganti sandi)

**Siswa:** Pilih Kelas (sesi aktif) → Denah (pilih kursi) → Konfirmasi Nama → Ruang Sesi (materi, unggah tugas, nilai bila ditampilkan).

**Wali Kelas:** Daftar Nilai Rapor (format sekolah) dengan tombol Salin Kolom, Salin Semua, Unduh Excel, Cetak, ✔ Sudah Diterima.

### 7.3 Routing `doGet(e)`
| Parameter | Halaman |
|---|---|
| (kosong) | Aplikasi guru (login → dashboard) |
| `?siswa` | Halaman siswa |
| `?walas=<TOKEN>` | Halaman wali kelas |

### 7.4 Struktur Berkas Proyek GAS
```
Kode.gs          — doGet, routing, util (respon, lock, cache, auth)
Setup.gs         — setupAwal(): buat Spreadsheet, sheet + header, data 12 kelas, folder Drive, Script Properties
Auth.gs          — loginGuru, cekToken, logout, gantiSandi
Master.gs        — Pengaturan, TahunAjaran, Periode, Kelas, Siswa, TP
Sesi.gs          — sesi, materi, loginSiswa, upload tugas, monitor
Absensi.gs / Jurnal.gs
Nilai.gs         — Penilaian, Nilai, paste & pencocokan nama
Rapor.gs         — SusunanRapor, RumusNR, hitungRapor, kirimNilai, walas
Dashboard.gs     — agregasi statistik
Index.html / Siswa.html / Walas.html
Stylesheet.html / JavaScript.html / Grid.html (komponen tabel ala spreadsheet)
```

### 7.5 Fungsi Server Utama (kontrak)
| Fungsi | Peran | Input → Output |
|---|---|---|
| `loginGuru(u,p)` | publik | → `{ok, token, profil}` |
| `getBootstrap(token)` | guru | → pengaturan, periode aktif, kelas, ringkasan |
| `getSiswa(token,idKelas)` / `saveSiswaBatch(token,rows)` | guru | baris TSV/array → hasil validasi per baris |
| `saveSeat(token,idKelas,map)` | guru | `{id_siswa: no_duduk}` |
| `saveTP(token,level,rows)` | guru | |
| `createSesi / setStatusSesi / getMonitorSesi` | guru | monitor → `{login:[{no_duduk,waktu}], kumpul:[…]}` |
| `getSesiAktif()` | siswa | → kelas dengan sesi aktif |
| `getDenahSesi(idSesi)` | siswa | → kursi + nama (tanpa NIS/NISN) |
| `loginSiswa(idSesi,noDuduk,kunciPerangkat)` | siswa | → `{ok, siswaToken}` / ditolak |
| `uploadTugas(siswaToken,{nama,mime,base64})` | siswa | ≤10 MB → `{ok, waktu}` |
| `saveAbsensi(token,idKelas,tanggal,rows)` | guru | |
| `saveJurnal(token,rows)` | guru | |
| `getBankNilai / addPenilaian / saveNilaiBatch / matchNamaPaste` | guru | |
| `getSusunanRapor / saveSusunanRapor / saveRumusNR / previewRapor` | guru | → tabel rapor terhitung |
| `kirimNilai(token,idPeriode,[idKelas])` | guru | → snapshot tersimpan |
| `getRaporWalas(walasToken)` | walas | → snapshot terakhir + kop |
| `konfirmasiTerima(walasToken,idKirim)` | walas | → status DITERIMA |
| `getDashboard(token,idPeriode)` | guru | → data grafik & kartu |

### 7.6 Alur Utama
**A. Sesi lab**
```
Guru buat sesi → Aktifkan → buka Monitor (polling 10 dtk)
Siswa buka ?siswa → pilih kelas → klik kursi → konfirmasi → LoginSesi tercatat → kursi menyala
Siswa buka materi → unggah tugas → Pengumpulan + Drive
Guru menilai di Tugas Masuk → Nilai tersinkron ke Bank Nilai
Guru isi Absensi (Hadir Semua / dari login) → Jurnal
Sesi ditutup manual atau otomatis di 'aktif_sampai'
```

**B. Nilai rapor**
```
Bank Nilai (tugas, Quizizz, manual, ASTS, ASAS)
→ Kelola Nilai Rapor: susun Materi 1..n (pilih TP + penilaian), ASTS, ASAS, rumus NR
→ Pratinjau per rombel → Kirim (snapshot)
→ Wali kelas buka link token → salin / unduh → ✔ Sudah Diterima
→ Dashboard guru: status Diterima
```

### 7.7 Pustaka Frontend
- Komponen tabel ala spreadsheet: buatan sendiri (`Grid.html`) atau Jspreadsheet CE (lisensi MIT).
- Grafik: Chart.js.
- Ekspor Excel: SheetJS (xlsx).
- Ikon: Lucide / Material Symbols.

---

## 8. Rencana Deployment & Pengujian

### 8.1 Deployment
1. Buat proyek Apps Script baru → tempel semua berkas.
2. Jalankan **`setupAwal()`** sekali: membuat Spreadsheet `DB_NilaiLabkomku` + 19 sheet + header, mengisi 12 kelas, membuat struktur folder Drive, menyimpan ID ke Script Properties, membuat user `guru / 1234`.
3. **Deploy → New deployment → Web app**: Execute as **Me**, Who has access **Anyone**.
4. Login guru → Pengaturan: unggah logo, isi nama guru, sekolah, kepala sekolah, tahun ajaran, periode.
5. Isi nama wali kelas → buat token → bagikan 12 link ke wali kelas.
6. Paste data siswa → atur peta duduk → isi Daftar TP.
7. Untuk pembaruan kode: **Manage deployments → Edit → New version** (URL tetap sama, link walas tidak berubah).
8. Pasang URL `?siswa` sebagai halaman beranda/pintasan di PC lab.

### 8.2 Rencana Pengujian
| # | Skenario | Hasil yang Diharapkan |
|---|---|---|
| U1 | Paste 33 baris siswa dari Excel | Semua masuk; nomor duduk ganda / JK salah ditandai merah |
| U2 | Paste NISN berawalan 0 | Angka 0 tetap ada |
| U3 | Login 33 siswa hampir bersamaan (uji dengan banyak tab/PC) | Semua berhasil (dengan retry), denah menyala ≤ 15 detik |
| U4 | Siswa login di 2 PC | PC kedua ditolak; guru bisa reset |
| U5 | Upload 9 MB dan 11 MB | 9 MB berhasil; 11 MB ditolak dengan pesan |
| U6 | Upload setelah `aktif_sampai` | Ditolak |
| U7 | Hadir Semua → ubah 2 siswa jadi S & A | Rekap & statistik sesuai |
| U8 | Paste nilai Quizizz (Nama, Nilai) dengan ejaan nama sedikit beda | Tercocokkan; yang gagal tampil untuk dipilih manual |
| U9 | Susun 5 kolom Materi + ASTS + ASAS, rumus rata-rata | NR sama dengan contoh format sekolah (mis. 75,7 → 76) |
| U10 | Ganti rumus ke bobot 50/25/25 | NR terhitung ulang benar |
| U11 | Periode STS | Kolom ASAS & NR tidak tampil |
| U12 | Buka link walas kelas lain / token lama | Hanya kelasnya sendiri; token lama ditolak |
| U13 | Walas blok sel & salin kolom → paste ke Excel | Struktur baris/kolom utuh |
| U14 | Walas klik "Sudah Diterima" | Status di dashboard guru berubah + jam |
| U15 | Unduh Excel tiap laporan | File `.xlsx` terbuka benar di Excel |
| U16 | Akses fungsi guru tanpa token | Ditolak |
| U17 | Tampil nilai ke siswa ON/OFF | Siswa hanya melihat nilai saat ON |

### 8.3 Tahapan Pengembangan yang Disarankan
1. **Tahap 1 — Fondasi:** Setup, login, pengaturan, kelas & wali kelas, data siswa (grid paste), peta duduk, TP.
2. **Tahap 2 — Sesi Lab:** sesi & materi, login siswa & denah menyala, upload & penilaian tugas, absensi, jurnal.
3. **Tahap 3 — Nilai & Rapor:** bank nilai (paste Quizizz), kelola nilai rapor, rumus NR, kirim & halaman wali kelas.
4. **Tahap 4 — Dashboard & Excel:** grafik, kartu, panel kanan, unduh Excel, penyempurnaan UI.

---

## 9. Asumsi & Catatan Terbuka
1. **Login ganda siswa** dicegah per sesi (satu siswa = satu perangkat) dengan tombol reset oleh guru — mohon konfirmasi bila ingin dibebaskan.
2. Jumlah kursi tetap 33; bila siswa satu rombel > 33, perlu kursi tambahan (dapat ditambahkan di konfigurasi denah).
3. Nilai ASTS & ASAS diinput sebagai kolom Penilaian berjenis ASTS/ASAS di Bank Nilai (bisa di-paste).
4. Pembulatan NR: bilangan bulat terdekat (0,5 ke atas).
5. Semester Genap memakai susunan rapor terpisah (bisa disalin dari Ganjil).

---

### 🎨 Tahapan Khusus: Penentuan Visual UI/UX

1. **Unggah Referensi:** Silakan unggah referensi gambaran aplikasi, skema warna, dan karakteristik UI/UX yang diinginkan untuk website ini. *(Sudah diterima: dashboard hijau bergaya sidebar + panel kanan — diterapkan di bagian 7.1.)*
2. **Jika Belum Ada Gambaran:**
   - **COPY** seluruh teks dokumen PRD FINAL di atas.
   - Buka **Google Stitch**, lalu **PASTE** hasil PRD tadi ke dalamnya.
   - Cek dan unduh hasil visualisasi UI/UX yang dibuat Google Stitch.
   - Unggah kembali file gambar hasil UI/UX tersebut ke percakapan ini untuk dibedah dan diterapkan model desainnya.
