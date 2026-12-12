# 📋 Panduan Instalasi — Nilai Labkomku

Panduan ini untuk pemula: **belum pernah memakai Git/GitHub pun tidak apa-apa**. Ikuti urutannya:

| Bagian | Isi | Waktu |
|---|---|---|
| **A** | Pasang backend di Google Apps Script (database Google Sheets dibuat otomatis) | ± 10 menit |
| **B** | Isi alamat backend di `js/config.js` | 1 menit |
| **C** | Upload website ke GitHub Pages | ± 20 menit (pertama kali) |
| **D** | Mulai memakai aplikasi | — |
| **E** | Kalau ada masalah | — |

> **Arsitektur singkat:** halaman web (yang dibuka guru, siswa, dan wali kelas) ada di **GitHub Pages**. Data tersimpan di **Google Sheets** milik Anda, dan file tugas/materi tersimpan di **Google Drive** Anda. Penghubungnya adalah **Google Apps Script**.

---

## A. Backend — Google Apps Script

Berkas yang dipakai (diberikan terpisah, **bukan** di dalam ZIP):

- `Kode.gs` → seluruh kode backend
- `appsscript.json` → pengaturan zona waktu (opsional tapi disarankan)

### A1. Buat proyek
1. Buka **https://script.google.com** → klik **Proyek baru** (*New project*).
2. Klik judul "Proyek tanpa judul" di kiri atas → ganti menjadi **Nilai Labkomku**.
3. Di panel kiri ada file `Kode.gs` (atau `Code.gs`). Hapus semua isinya, lalu **tempel seluruh isi `Kode.gs`**. Tekan **Ctrl+S**.

### A2. Atur zona waktu (disarankan)
1. Klik ikon ⚙️ **Setelan proyek** (*Project Settings*) di kiri.
2. Centang **Tampilkan file manifes "appsscript.json" di editor**.
3. Kembali ke **Editor** (ikon `< >`), buka `appsscript.json`, ganti isinya dengan isi file `appsscript.json` yang diberikan. Simpan.

### A3. Jalankan setup — **SEKALI SAJA**
1. Di toolbar atas, pada dropdown nama fungsi pilih **`setupAppEnvironment`** → klik **▶ Jalankan** (*Run*).
2. Muncul **"Otorisasi diperlukan"** → **Tinjau izin** → pilih akun Google Anda.
3. Muncul layar "Google belum memverifikasi aplikasi ini" → klik **Lanjutan** (*Advanced*) → **Buka Nilai Labkomku (tidak aman)**.
   *Ini normal untuk skrip buatan sendiri — yang mengakses data hanya Anda.*
4. Klik **Izinkan** (*Allow*).
5. Lihat **Log eksekusi** di bawah. Harus muncul:
   ```
   ✅ Setup selesai!
      Spreadsheet : https://docs.google.com/...
      Folder Drive: https://drive.google.com/drive/folders/...
      Login awal  : username "guru", sandi "1234"
   ```
6. Cek Google Drive: ada folder **📁 Nilai Labkomku** berisi spreadsheet **🗃️ DB_NilaiLabkomku** dan folder **📂 Materi** & **📂 Tugas**.

> ⚠️ Kalau tidak sengaja menjalankan `setupAppEnvironment` lagi, **tidak apa-apa** — fungsi ini hanya memeriksa kelengkapan sheet, tidak membuat database ganda.

### A4. Deploy sebagai Web App
1. Klik **Terapkan** (*Deploy*) di kanan atas → **Deployment baru** (*New deployment*).
2. Klik ikon ⚙️ di samping "Pilih jenis" → pilih **Aplikasi web** (*Web app*).
3. Isi:

   | Kolom | Nilai |
   |---|---|
   | Deskripsi | `v1` |
   | Jalankan sebagai (*Execute as*) | **Saya** (*Me*) |
   | Yang memiliki akses (*Who has access*) | **Siapa saja** (*Anyone*) |

4. Klik **Terapkan** → **SALIN URL aplikasi web** (berakhiran `/exec`). Simpan di Notepad.
5. **Uji:** tempel URL itu di tab browser baru. Harus tampil tulisan seperti:
   ```
   {"success":true,"app":"Nilai Labkomku","version":"1.0.0",...}
   ```

> 💡 **Kalau nanti `Kode.gs` diubah:** Terapkan → **Kelola deployment** → ikon ✏️ → Versi: **Versi baru** → Terapkan. Dengan cara ini **URL tetap sama** sehingga link wali kelas tidak berubah. (Jangan membuat "Deployment baru" lagi — URL-nya akan berbeda.)

---

## B. Isi alamat backend di frontend

1. Ekstrak ZIP **`nilai-labkomku.zip`**. Hasilnya satu folder **`nilai-labkomku`**.
2. Buka `nilai-labkomku\js\config.js` dengan Notepad.
3. Ganti baris:
   ```js
   const GAS_URL = 'https://script.google.com/macros/s/GANTI_DENGAN_ID_DEPLOYMENT_ANDA/exec';
   ```
   dengan URL `/exec` dari langkah A4. Simpan.

> Bisa dicoba dulu di komputer sendiri: klik dua kali `index.html`. Kalau login berhasil, backend sudah tersambung.

---

## C. Upload ke GitHub Pages

> **Istilah singkat:** *repository (repo)* = folder proyek di GitHub · *commit* = menyimpan perubahan · *push* = mengirim ke GitHub · *branch* = cabang versi (kita pakai `main`).
>
> ❌ **Jangan pakai tombol "Add file → Upload files" di web GitHub.** Cara itu meratakan semua file ke satu folder sehingga `css/` dan `js/` hilang dan tampilan rusak. Selalu lewat terminal seperti di bawah.

### C1. Pasang Git
- **Windows:** unduh dari **https://git-scm.com/download/win**, pasang dengan pengaturan bawaan (klik *Next* terus). Setelah itu buka **PowerShell** dari menu Start.
- **Mac:** buka *Terminal*, ketik `git --version` — bila belum ada, macOS menawarkan pemasangan otomatis.

Cek:
```bash
git --version
```
Hasil normal: `git version 2.xx.x`

### C2. Buat akun GitHub
Daftar di **https://github.com**. Username akan menjadi bagian alamat situs: `https://USERNAME.github.io/...`

### C3. Isi identitas Git (sekali seumur komputer)
```bash
git config --global user.name "Nama Anda"
```
```bash
git config --global user.email "email-akun-github@contoh.com"
```
`user.name` bebas (hanya label riwayat), `user.email` sebaiknya sama dengan email akun GitHub.

### C4. Buat repository baru
Di github.com: tombol **+** (kanan atas) → **New repository**:
- **Repository name:** `nilai-labkomku`
- Pilih **Public** (wajib untuk GitHub Pages gratis — aman, karena file web tidak berisi data/sandi apa pun)
- **JANGAN** centang *Add a README*, *.gitignore*, atau *license*
- Klik **Create repository** — biarkan halaman berikutnya tetap terbuka.

### C5. Masuk ke folder yang BENAR & periksa isinya
Folder kerja Anda adalah **folder hasil ekstraksi ZIP: `nilai-labkomku`** — di folder inilah `git init` dijalankan. Jangan masuk lebih dalam, jangan naik satu level.

💡 Cara cepat (Windows): buka folder `nilai-labkomku` di File Explorer → klik address bar → ketik `powershell` → Enter.

Periksa isi folder:
```powershell
dir
```
Yang **harus** terlihat:
```
css/
js/
index.html
siswa.html
walas.html
README.md
PANDUAN-INSTALASI.md
```
- ✅ `index.html` ada **langsung** di daftar (bukan di dalam subfolder).
- ✅ Ada folder `css` dan `js`.
- ❌ Kalau yang terlihat hanya satu folder `nilai-labkomku`, Anda satu level terlalu tinggi → ketik `cd nilai-labkomku` lalu `dir` lagi.
- ❌ Tidak boleh ada `Kode.gs` di sini (itu untuk Apps Script saja).

Pastikan juga `js/config.js` sudah berisi URL `/exec` Anda (Bagian B).

### C6. Kirim ke GitHub — jalankan **satu per satu**
```bash
git init
```
Normal: `Initialized empty Git repository in ...`

```bash
git add .
```
⚠️ Ada **titik** di akhir. Normal: tidak ada tulisan apa pun.

```bash
git commit -m "Upload pertama"
```
Normal: daftar file seperti `create mode 100644 index.html`

```bash
git branch -M main
```

```bash
git remote add origin https://github.com/USERNAME/nilai-labkomku.git
```
Ganti `USERNAME` dengan username GitHub Anda.

```bash
git push -u origin main
```
Saat diminta:
- **Username:** username GitHub
- **Password:** **Personal Access Token** (lihat C7) — *bukan* sandi akun GitHub

> 💡 Saat menempel token, **layar terlihat kosong** — tidak ada huruf atau bintang. Itu normal. Di PowerShell tempel dengan **klik kanan**, lalu tekan Enter.

Tanda berhasil: `Writing objects: 100%` dan `* [new branch] main -> main`.

### C7. Membuat Personal Access Token (bila diminta)
Kalau muncul `Password authentication is not supported`:
1. Buka **https://github.com/settings/tokens**
2. **Generate new token** → **Generate new token (classic)**
3. *Note:* `git-push` · *Expiration:* `90 days` · centang ✅ **repo**
4. **Generate token** → **salin** token `ghp_...` (hanya tampil sekali — simpan di Notepad)
5. Jalankan lagi `git push -u origin main`, tempel token sebagai password.

> Masih kesulitan? Alternatif tanpa token manual: **GitHub Desktop** (https://desktop.github.com) → *Add Local Repository* → pilih folder `nilai-labkomku` → *Publish repository*.

### C8. Aktifkan GitHub Pages
1. Buka `https://github.com/USERNAME/nilai-labkomku` → pastikan `index.html`, folder `css` dan `js` terlihat di halaman depan repo.
2. Tab **Settings** → menu kiri **Pages**:

   | Kolom | Nilai |
   |---|---|
   | Source | **Deploy from a branch** |
   | Branch | **main** · **/ (root)** → **Save** |
   | Enforce HTTPS | ✅ centang |

3. Tunggu 1–2 menit, muat ulang halaman. Muncul: **"Your site is live at https://USERNAME.github.io/nilai-labkomku/"**

### Alamat-alamat aplikasi
| Untuk | Alamat |
|---|---|
| **Guru** | `https://USERNAME.github.io/nilai-labkomku/` |
| **Siswa** (jadikan beranda/pintasan di PC lab) | `https://USERNAME.github.io/nilai-labkomku/siswa.html` |
| **Wali kelas** | Salin dari menu **Pengaturan → Kelas & Wali Kelas** (setiap kelas punya link sendiri) |

### C9. Cara memperbarui (update) nanti
Dari folder `nilai-labkomku`:
```bash
git add .
```
```bash
git commit -m "Perbarui tampilan"
```
```bash
git push
```
Situs diperbarui otomatis dalam 1–2 menit. Bila masih tampil versi lama: **Ctrl+Shift+R**.

---

## D. Mulai memakai

1. Buka alamat **Guru** → login `guru` / `1234`.
2. **Pengaturan**
   - Isi nama Guru TIK, unggah foto & **logo sekolah**, nama sekolah, kota, nama Kepala Sekolah → **Simpan**.
   - **Ganti sandi** di kartu *Keamanan Login*.
   - Periksa **Tahun Ajaran & Periode** (STS/SAS Ganjil & Genap sudah dibuat) dan pilih periode aktif.
   - Tempel **nama wali kelas** 12 rombel → **Simpan** → tombol **Salin** untuk membagikan link ke masing-masing wali kelas.
3. **Data Siswa** → pilih kelas → klik sel pertama kolom **No** → **Ctrl+V** data dari Excel dengan urutan: `No · NIS · NISN · Nama · JK · No Duduk` → **Simpan**. Pilih **Semua Kelas** untuk menempel 12 rombel sekaligus (kolom pertama = Kelas).
4. **Peta Duduk** → tukar/seret kursi bila perlu → **Simpan**.
5. **Daftar TP** → tempel TP per level.
6. **Sesi Lab** → **Buat Sesi** → bagikan materi → siswa membuka halaman siswa di PC lab, memilih kelas & kursinya → kursi **menyala** di layar Anda.
7. **Bank Nilai** → tambah kolom nilai / tempel dari Quizizz. **Nilai Rapor** → *Isi otomatis per TP* → atur ASTS/ASAS/NR → **Simpan Susunan** → **Kirim ke Wali Kelas**.
8. Pantau di **Dashboard**: kehadiran, rata-rata nilai, tugas masuk, dan status "Nilai sudah diterima" dari wali kelas.

### Tahun ajaran baru (setiap Juli)
1. Menu **Kenaikan Kelas → Mulai Tahun Ajaran Baru** → isi mis. `2027/2028` → otomatis dibuat STS/SAS Ganjil & Genap, dan semua kelas tampil **kosong** untuk tahun baru.
2. Isi kelas dengan salah satu cara:
   - **Tempel (paling cepat):** menu **Data Siswa** → pilih kelas → tempel daftar dari Excel sekolah → **Simpan**. Siswa lama dikenali lewat **NISN** (lalu NIS) dan **dipindahkan**, bukan dibuat dobel. Muncul jendela cek: cocok ✓, siswa baru ＋, nama beda !, bentrok ✕.
   - **Per anak:** menu **Kenaikan Kelas** → pilih kelas asal → atur tujuan tiap anak (kelas baru, tinggal kelas, Lulus, Keluar) → **Proses**. Kelas 6 otomatis disarankan **Lulus**.
3. Nilai & rapor tahun lalu **tetap tersimpan**: lihat menu **Arsip Rapor** (pilih tahun ajaran, geser ‹ › antar kelas) dan **Perkembangan Siswa** (grafik per anak dari kelas 4 sampai lulus).
4. Link wali kelas tidak berubah, tetapi hanya menampilkan nilai **tahun ajaran berjalan**. Ganti nama wali kelas baru di **Pengaturan → Kelas & Wali Kelas** (nama walas lama tetap tercatat di arsip).

### Normalisasi & cek nilai sebelum kirim rapor
1. Susun kolom rapor di **Nilai Rapor**, lalu buka **Normalisasi & Cek** dan pilih level kelas.
2. Isi **KKTP** dan pilih cara normalisasi:
   - **Tanpa normalisasi**: nilai dikirim apa adanya, hanya diperiksa kewajarannya.
   - **Katrol proporsional**: nilai terendah dinaikkan ke KKTP dan nilai lain ikut naik sebanding, jadi peringkat tetap. Satu nilai yang sangat rendah ikut menaikkan nilai semua siswa.
   - **Naikkan ke KKTP**: hanya nilai di bawah KKTP yang dinaikkan ke KKTP.
   - **Geser rata-rata**: semua nilai ditambah angka yang sama sampai rata-rata mencapai target.
3. **Lingkup "Semua kelas bersama"** memakai satu patokan untuk seluruh rombel satu level, supaya adil antar kelas. Nilai tidak pernah diturunkan.
4. Periksa tabel **Perbandingan Antar Kelas** dan **Cek Kelayakan** per siswa. **Tindak** berarti ada nilai kosong atau belum tuntas. **Periksa** berarti dikatrol banyak, nilai antar-kolom berbeda jauh (mungkin salah input), ASAS jauh dari nilai harian, nilai jauh di bawah rata-rata kelas, atau kehadiran rendah.
5. Klik **Simpan Pengaturan**, lalu **Kirim ke Wali Kelas** (bisa dari halaman ini atau dari Nilai Rapor). Nilai di Bank Nilai tetap asli.

### Cek, urutkan & koreksi nilai rapor (Nilai Rapor)
Di **Pratinjau Daftar Nilai Rapor**:
- **Cari** nama / NIS / NISN untuk langsung menemukan siswa.
- **Urutkan**: No absen, Nama, NR tertinggi/terendah, setiap kolom (mis. ASAS tertinggi), atau *Yang dikoreksi dulu*. Nilai kosong selalu di bawah.
- **Koreksi**: klik angka lalu ketik nilai baru. Bila kolom Materi/ASTS/ASAS dikoreksi, NR ikut dihitung ulang; NR juga bisa dikoreksi langsung. Sel yang dikoreksi berwarna oranye (arahkan kursor untuk melihat nilai hitungan aslinya). Kosongkan sel (Delete) untuk kembali ke nilai hitungan. Klik **Simpan Koreksi**.
- Saat **Simpan Koreksi**, nilai sumbernya di **Bank Nilai ikut diperbarui**:
  - kolom dengan 1 sumber (mis. ASAS ← SAS) → nilai itu diganti;
  - kolom gabungan rata-rata (mis. Materi 1 = Tugas + Kuis) → semua nilai sumber digeser sama besar supaya rata-ratanya pas;
  - kolom "Tertinggi"/"Terakhir" → nilai sumber yang dipakai diganti.
- Yang **tetap hanya di rapor**: koreksi **NR** langsung, dan sel yang nilainya hasil normalisasi. Sel ini tetap oranye.
- Bila nilai sudah pernah dikirim, klik **Kirim ke Wali Kelas** lagi setelah menyimpan koreksi.
- Tombol **Salin** selalu menyalin urut No absen, walau tabel sedang diurutkan.

### Urutkan menurut nilai (Bank Nilai)
Di judul setiap kolom nilai ada tombol urut (ikon panah garis). Klik sekali: **nilai tertinggi di atas**. Klik lagi: **terendah di atas**. Klik ketiga kali: kembali ke urutan biasa. Nilai yang masih kosong selalu di paling bawah. Nilai tetap bisa diisi dan disimpan saat tabel sedang diurutkan. Untuk kembali cepat, klik tanda × pada label urutan atau pilih No absen / Tempat duduk / Nama.

### Kirim link nilai ke wali kelas lewat WhatsApp (nyaman dari HP)
1. Sekali saja: buka **Pengaturan → Profil Guru**, klik **Unggah tanda tangan**. Pakai foto tanda tangan di kertas putih yang dipotong rapat; latar putihnya dihapus otomatis. Klik **Simpan**. Tanda tangan muncul di halaman wali kelas, di PDF, dan di Arsip Rapor.
2. Kirim nilai seperti biasa (**Nilai Rapor → Kirim ke Wali Kelas**).
3. Buka menu **Kirim WA Walas**. Setiap kelas tampil sebagai kartu.
   - Ketik **No. WhatsApp wali kelas** (mis. 0812-3456-7890). Nomor tersimpan otomatis setelah selesai diketik, dan diingat untuk seterusnya. Bisa juga diisi dari tabel kelas di **Pengaturan**.
   - Tekan tombol hijau **Kirim WhatsApp**. WhatsApp terbuka dengan pesan siap kirim, tinggal tekan kirim. Kalau nomornya belum diisi, WhatsApp meminta Anda memilih kontak.
   - **Salin pesan** / **Salin link** untuk ditempel di grup atau aplikasi lain.
4. Isi pesan bisa diubah di **Ubah isi pesan**. Kata `{walas}`, `{kelas}`, `{mapel}`, `{periode}`, `{link}`, `{guru}`, `{sekolah}` diganti otomatis.
5. Di halaman wali kelas tersedia **Salin nilai (Materi 1 – ASAS)**, **Salin semua**, **Unduh Excel**, **Unduh PDF** (1 halaman A4, sudah bertanda tangan) dan **Cetak**.

> Tanda tangan tidak ikut di file Excel, karena Excel untuk ditempel ke aplikasi rapor. Untuk berkas resmi bertanda tangan, pakai **Unduh PDF**.

### Siswa keluar / pindah sekolah (kapan saja)
1. Buka **Data Siswa**, klik baris siswanya (untuk beberapa siswa: klik baris pertama lalu Shift+klik baris terakhir), lalu klik **Keluar / Pindah**.
2. Pilih alasan, isi tanggal dan keterangan (mis. sekolah tujuan), lalu klik **Tandai keluar**.
3. Siswa itu hilang dari daftar kelas, absensi, Bank Nilai, dan denah. Nilainya **tetap tersimpan** dan bisa dilihat di **Perkembangan Siswa**.
4. Semua siswa keluar tercatat di menu **Riwayat Siswa Pindah**. Dari sana Anda bisa mengubah keterangan, melihat nilainya, atau mengklik **Aktifkan** bila siswa kembali.
5. Tombol **Hapus** hanya untuk data salah ketik atau dobel, karena tombol itu menghapus data siswanya.

### Font judul (mis. Renfrew)
Menu **Pengaturan → Sekolah & Kop Rapor → Unggah font**, lalu pilih file `.ttf`/`.otf`/`.woff`. Nama sekolah di kop rapor, arsip, halaman wali kelas, halaman siswa, dan kartu kode kursi langsung memakai font itu. Font hanya diunduh sekali per komputer, jadi halaman tetap cepat. Untuk file Excel, font **Renfrew** harus ter-install di komputer yang membukanya. Excel tidak bisa membawa font sendiri.

### Nilai di halaman siswa
- Di **Bank Nilai** ada saklar **Siswa bisa melihat nilai**. Bawaannya **mati**, jadi tidak ada nilai apa pun yang muncul di halaman siswa.
- Kalau saklar dinyalakan, yang tampil **hanya kolom yang ikon matanya terbuka** (klik ikon 👁 di judul kolom untuk membuka/menutup).

### Kartu kode kursi (agar orang lain tidak bisa masuk sembarangan)
1. Menu **Sesi Lab → Kode Kursi → Buat kode baru**. Akan dibuat 33 kode 4 angka acak, satu untuk setiap meja (A1–F6). **Satu set kartu dipakai semua kelas.**
2. Klik **Lihat & cetak kartu**, cetak, gunting, lalu letakkan di setiap meja. Kumpulkan lagi setelah pelajaran.
3. Saat masuk, siswa wajib mengetik kode di kartu mejanya. Kalau salah **5 kali**, siswa terkunci 5 menit. Guru bisa langsung membuka kuncinya: buka sesi → klik kursi siswa itu di denah → **Buka kunci**.
4. Kalau ada kartu hilang atau kodenya bocor, klik **Buat kode baru**. Semua kartu lama langsung tidak berlaku, jadi cetak ulang semuanya.
5. Saklar **Wajib kode** bisa dimatikan sementara, misalnya saat kartu belum dicetak.

> 🔐 **Lupa sandi?** Buka spreadsheet **DB_NilaiLabkomku** → sheet **Users** → ubah kolom `password`. Jangan bagikan spreadsheet ini ke siapa pun.

---

## E. Kalau ada masalah

| Yang terlihat | Penyebab | Solusi |
|---|---|---|
| Kotak kuning "GAS_URL belum diisi" | `js/config.js` belum diisi | Isi URL `/exec` (Bagian B), lalu `git add .` → `git commit -m "isi config"` → `git push` |
| "Tidak dapat terhubung ke server" | URL salah, atau deploy belum *Anyone* | Cek URL di `config.js`; cek A4 (Who has access = **Anyone**) |
| Situs 404 di GitHub Pages | `index.html` tidak di root repo, atau Pages belum aktif | Lihat repo di browser: `index.html` harus langsung terlihat. Cek Settings → Pages: `main` / `(root)` |
| Halaman polos tanpa warna | Folder `css`/`js` tidak ikut / rata di root | Pastikan struktur `css/style.css` & `js/...` (jangan upload via web GitHub) |
| `fatal: not a git repository` | Belum `git init` / salah folder | `dir` dulu, pastikan terlihat `index.html`, lalu `git init` |
| `remote origin already exists` | `git remote add` sudah pernah | Lewati, lanjut `git push` |
| `src refspec main does not match any` | Belum ada commit | `git add .` lalu `git commit -m "Upload pertama"` |
| `Updates were rejected…` | Repo GitHub sudah berisi README | `git pull --rebase origin main` lalu `git push` |
| `LF will be replaced by CRLF` | Peringatan format baris Windows | Abaikan — bukan error |
| Data di Sheet diedit manual tapi aplikasi masih menampilkan data lama | Cache server (maks. 30 menit) | Di editor Apps Script jalankan fungsi **`bersihkanCache`**, lalu muat ulang |
| Fitur baru tidak muncul / error "Action tidak dikenal" | `Kode.gs` di Apps Script belum diperbarui | Tempel `Kode.gs` terbaru → **Kelola deployment** → ✏️ → **Versi baru** → Terapkan |
| "Sesi login berakhir" | Token login guru kedaluwarsa (7 hari) | Login lagi |
| Siswa: "Kamu sudah masuk dari komputer lain" | Siswa pindah PC | Di **Sesi Lab → Buka**, klik kursinya yang menyala → **Reset login** |
| Banyak siswa login bersamaan, ada yang lambat | Batas antrean Google Apps Script | Aplikasi otomatis mencoba ulang; tunggu beberapa detik |
| Upload tugas ditolak | File > 10 MB atau sesi sudah lewat batas waktu | Kecilkan file / perpanjang "Aktif sampai" di sesi |
| Materi tidak bisa dibuka siswa | Domain Google Workspace sekolah membatasi berbagi file | Pakai **Tambah link** dengan file yang dibagikan "Siapa saja yang memiliki link" |
| Versi lama masih tampil | Cache browser | **Ctrl+Shift+R** atau jendela Incognito |

---

## Glosarium
- **Repository (repo):** folder proyek di GitHub.
- **Commit:** menyimpan perubahan beserta catatannya.
- **Push:** mengirim commit ke GitHub.
- **Branch:** cabang versi proyek (`main`).
- **Personal Access Token:** "sandi khusus" GitHub untuk `git push` lewat terminal.
- **Web App / `/exec`:** alamat backend Apps Script yang dipanggil halaman web.
- **Deployment:** versi backend yang sedang aktif dipakai.

---
*Nilai Labkomku · Dirancang oleh @haryhidayat*
