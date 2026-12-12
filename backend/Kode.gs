/**
 * ============================================================
 *  NILAI LABKOMKU — Backend REST API (Google Apps Script)
 *  Dirancang oleh @haryhidayat
 * ============================================================
 *  - doGet / doPost selalu mengembalikan JSON (ContentService)
 *  - Frontend (GitHub Pages) memanggil via fetch() POST
 *    dengan header "text/plain;charset=utf-8" (tanpa preflight CORS)
 *  - Semua ID (spreadsheet & folder) disimpan di Script Properties
 *  - Jalankan setupAppEnvironment() SEKALI saat pertama install
 * ============================================================
 */

const APP_NAME = 'Nilai Labkomku';
const APP_VERSION = '1.5.0';
const SCHEMA_VER = '4'; // naikkan bila SHEETS berubah → header & sheet baru dibuat otomatis
const TZ = 'Asia/Jakarta';
const MAX_UPLOAD_MB = 10;

const CONFIG = {
  get SPREADSHEET_ID() { return PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID'); },
  get ROOT_FOLDER_ID() { return PropertiesService.getScriptProperties().getProperty('ROOT_FOLDER_ID'); },
  get MATERI_FOLDER()  { return PropertiesService.getScriptProperties().getProperty('MATERI_FOLDER'); },
  get TUGAS_FOLDER()   { return PropertiesService.getScriptProperties().getProperty('TUGAS_FOLDER'); }
};

/** Skema seluruh sheet (urutan kolom = urutan header). */
const SHEETS = {
  Pengaturan:   ['key', 'value'],
  Users:        ['username', 'password', 'nama', 'peran', 'aktif'],
  TahunAjaran:  ['id_ta', 'label', 'aktif'],
  Periode:      ['id_periode', 'id_ta', 'semester', 'jenis', 'label', 'ada_nr', 'tgl_ttd', 'aktif'],
  Kelas:        ['id_kelas', 'level', 'rombel', 'nama_kelas', 'nama_walas', 'token_walas', 'aktif', 'no_wa_walas'],
  Siswa:        ['id_siswa', 'id_kelas', 'no_absen', 'nis', 'nisn', 'nama', 'jk', 'no_duduk', 'aktif', 'status', 'tgl_keluar', 'alasan_keluar', 'ket_keluar'],
  RiwayatKelas: ['id_ta', 'id_siswa', 'id_kelas', 'no_absen', 'no_duduk', 'diperbarui'],
  TP:           ['id_tp', 'level', 'semester', 'kode', 'deskripsi', 'urutan', 'aktif'],
  Penilaian:    ['id_penilaian', 'id_periode', 'level', 'id_kelas', 'judul', 'jenis', 'sumber', 'id_tp', 'tanggal', 'nilai_maks', 'tampil_ke_siswa', 'id_sesi'],
  Nilai:        ['id_penilaian', 'id_siswa', 'nilai', 'catatan', 'diperbarui'],
  SusunanRapor: ['id_susunan', 'id_periode', 'level', 'urutan', 'label_kolom', 'tipe', 'id_tp', 'sumber_penilaian', 'metode_gabung', 'bobot'],
  RumusNR:      ['id_periode', 'level', 'metode', 'bobot_materi', 'bobot_asts', 'bobot_asas', 'pembulatan'],
  KirimNilai:   ['id_kirim', 'id_periode', 'id_kelas', 'versi', 'waktu_kirim', 'data_json', 'status', 'waktu_terima'],
  Sesi:         ['id_sesi', 'id_kelas', 'tanggal', 'judul', 'deskripsi', 'status', 'mulai', 'aktif_sampai', 'izinkan_upload', 'id_penilaian', 'dibuat'],
  MateriSesi:   ['id_materi', 'id_sesi', 'tipe', 'nama', 'url', 'file_id', 'urutan'],
  LoginSesi:    ['id_sesi', 'id_siswa', 'no_duduk', 'waktu_login', 'kunci_perangkat', 'aktif'],
  Pengumpulan:  ['id_kumpul', 'id_sesi', 'id_penilaian', 'id_siswa', 'file_id', 'url', 'nama_file', 'ukuran_kb', 'waktu_kumpul', 'terlambat', 'nilai', 'komentar', 'dinilai'],
  Absensi:      ['tanggal', 'id_kelas', 'id_siswa', 'status', 'id_sesi', 'keterangan'],
  Jurnal:       ['id_jurnal', 'tanggal', 'id_kelas', 'jam_mulai', 'jam_selesai', 'materi', 'id_tp', 'catatan'],
  Log:          ['waktu', 'aktor', 'aksi', 'detail']
};

/** Tabel master yang boleh disimpan lewat action generik saveRows. */
const EDITABLE = ['Kelas', 'Siswa', 'TP', 'TahunAjaran', 'Periode', 'Jurnal', 'Penilaian'];

/** Denah lab: 33 kursi. */
const SEATS = ['A1','A2','A3','A4','A5','B1','B2','B3','B4','B5','B6','C1','C2','C3','C4','C5',
               'D1','D2','D3','D4','D5','E1','E2','E3','E4','E5','E6','F1','F2','F3','F4','F5','F6'];

// ============================================================
//  ENTRY POINTS
// ============================================================

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'ping';
    if (action === 'ping') return buildResponse({ success: true, app: APP_NAME, version: APP_VERSION, time: now_() });
    return buildResponse(route_(action, e.parameter || {}));
  } catch (err) {
    return buildResponse(fail_(err));
  }
}

function doPost(e) {
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return buildResponse(route_(payload.action, payload.data || {}, payload));
  } catch (err) {
    return buildResponse(fail_(err));
  }
}

/** Router: action → fungsi. Guru wajib token; siswa & walas punya validasi sendiri. */
function route_(action, d, raw) {
  raw = raw || {};
  const publik = {
    login: () => apiLogin_(d),
    sesiAktif: () => apiSesiAktif_(),
    denahSesi: () => apiDenahSesi_(d),
    loginSiswa: () => apiLoginSiswa_(d),
    siswaInfo: () => apiSiswaInfo_(d),
    uploadTugas: () => apiUploadTugas_(d),
    walas: () => apiWalas_(d),
    terimaNilai: () => apiTerimaNilai_(d),
    fontJudul: () => apiFontJudul_()
  };
  if (publik[action]) return publik[action]();

  const guru = {
    bootstrap: () => apiBootstrap_(),
    logout: () => apiLogout_(raw.token),
    gantiSandi: () => apiGantiSandi_(d),
    saveSettings: () => apiSaveSettings_(d),
    uploadFont: () => apiUploadFont_(d),
    saveRows: () => apiSaveRows_(d),
    resetToken: () => apiResetToken_(d),
    getNilai: () => apiGetNilai_(d),
    saveNilai: () => apiSaveNilai_(d),
    toggleTampil: () => apiToggleTampil_(d),
    getAbsensi: () => apiGetAbsensi_(d),
    saveAbsensi: () => apiSaveAbsensi_(d),
    getJurnal: () => ok_(readTable_('Jurnal')),
    getSesi: () => apiGetSesi_(),
    saveSesi: () => apiSaveSesi_(d),
    deleteSesi: () => apiDeleteSesi_(d),
    uploadMateri: () => apiUploadMateri_(d),
    deleteMateri: () => apiDeleteMateri_(d),
    monitorSesi: () => apiMonitorSesi_(d),
    resetLogin: () => apiResetLogin_(d),
    nilaiTugas: () => apiNilaiTugas_(d),
    saveSusunan: () => apiSaveSusunan_(d),
    kirimNilai: () => apiKirimNilai_(d),
    getKiriman: () => apiGetKiriman_(),
    getArsip: () => apiGetArsip_(d),
    riwayatNilai: () => apiRiwayatNilai_(d),
    kodeKursi: () => apiKodeKursi_(d),
    dashboard: () => apiDashboard_(d)
  };
  if (!guru[action]) return { success: false, message: 'Action tidak dikenal: ' + action };
  const user = checkToken_(raw.token);
  if (!user) return { success: false, code: 'AUTH', message: 'Sesi login berakhir. Silakan masuk lagi.' };
  return guru[action]();
}

// ============================================================
//  AUTH GURU
// ============================================================

function apiLogin_(d) {
  const users = readTable_('Users');
  const u = users.find(x => String(x.username).trim().toLowerCase() === String(d.username || '').trim().toLowerCase()
    && String(x.password) === String(d.password || '') && bool_(x.aktif));
  if (!u) return { success: false, message: 'Username atau sandi salah.' };
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().slice(0, 8);
  const exp = Date.now() + 7 * 24 * 3600 * 1000; // 7 hari
  PropertiesService.getScriptProperties().setProperty('tok_' + token, String(exp));
  CacheService.getScriptCache().put('tok_' + token, u.username, 21600);
  cleanupTokens_();
  const boot = apiBootstrap_();
  return { success: true, token: token, user: { username: u.username, nama: u.nama }, data: boot.data };
}

function checkToken_(token) {
  if (!token) return null;
  const cache = CacheService.getScriptCache();
  const c = cache.get('tok_' + token);
  if (c) return c;
  const exp = Number(PropertiesService.getScriptProperties().getProperty('tok_' + token) || 0);
  if (exp > Date.now()) { cache.put('tok_' + token, 'guru', 21600); return 'guru'; }
  return null;
}

function apiLogout_(token) {
  if (token) {
    PropertiesService.getScriptProperties().deleteProperty('tok_' + token);
    CacheService.getScriptCache().remove('tok_' + token);
  }
  return ok_(true);
}

function cleanupTokens_() {
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  Object.keys(all).forEach(k => { if (k.indexOf('tok_') === 0 && Number(all[k]) < Date.now()) props.deleteProperty(k); });
}

function apiGantiSandi_(d) {
  return withLock_(() => {
    const users = readTable_('Users');
    const u = users[0];
    if (!u || String(u.password) !== String(d.lama || '')) return { success: false, message: 'Sandi lama salah.' };
    if (!d.baru || String(d.baru).length < 4) return { success: false, message: 'Sandi baru minimal 4 karakter.' };
    u.password = String(d.baru);
    if (d.username) u.username = String(d.username).trim();
    writeTable_('Users', users);
    return ok_(true, 'Sandi berhasil diganti.');
  });
}

// ============================================================
//  BOOTSTRAP & PENGATURAN
// ============================================================

/** Satu panggilan berisi semua data master — di-cache agar instan. */
function apiBootstrap_() {
  const cached = cacheGetBig_('boot');
  if (cached) return ok_(cached);
  ensureSchema_();
  backfillRiwayat_();
  const data = {
    settings: readSettings_(),
    tahunAjaran: readTable_('TahunAjaran'),
    periode: readTable_('Periode'),
    kelas: readTable_('Kelas'),
    siswa: readTable_('Siswa'),
    tp: readTable_('TP'),
    penilaian: readTable_('Penilaian'),
    susunan: readTable_('SusunanRapor'),
    rumus: readTable_('RumusNR'),
    riwayat: readTable_('RiwayatKelas').map(r => [r.id_ta, r.id_siswa, r.id_kelas, r.no_absen]),
    seats: SEATS,
    serverTime: now_()
  };
  cachePutBig_('boot', data, 1800);
  return ok_(data);
}

function readSettings_() {
  const s = {};
  readTable_('Pengaturan').forEach(r => { s[r.key] = r.value; });
  return s;
}

function apiSaveSettings_(d) {
  return withLock_(() => {
    const cur = readSettings_();
    Object.keys(d || {}).forEach(k => {
      let v = d[k] == null ? '' : String(d[k]);
      if (v.length > 49000) throw new Error('Nilai "' + k + '" terlalu besar (gambar maks ±35 KB).');
      cur[k] = v;
    });
    writeTable_('Pengaturan', Object.keys(cur).map(k => ({ key: k, value: cur[k] })));
    invalidate_();
    return ok_(cur, 'Pengaturan tersimpan.');
  });
}

// ============================================================
//  SIMPAN GENERIK (master data)
// ============================================================

function apiSaveRows_(d) {
  const table = d.table;
  if (EDITABLE.indexOf(table) < 0) return { success: false, message: 'Tabel tidak boleh diubah: ' + table };
  return withLock_(() => {
    const key = SHEETS[table][0];
    const rows = (d.rows || []).map(r => {
      const o = Object.assign({}, r);
      if (!o[key]) o[key] = genId_(table.slice(0, 3).toUpperCase());
      return o;
    });
    const deletes = d.deletes || [];

    if (table === 'Siswa') validateSiswa_(rows, deletes);
    if (table === 'Kelas') rows.forEach(r => { if (!r.token_walas) r.token_walas = genToken_(); });

    let all = readTable_(table);
    if (deletes.length) all = all.filter(r => deletes.indexOf(String(r[key])) < 0);
    const idx = {};
    all.forEach((r, i) => { idx[r[key]] = i; });
    rows.forEach(r => {
      if (idx[r[key]] != null) all[idx[r[key]]] = Object.assign(all[idx[r[key]]], r);
      else { idx[r[key]] = all.length; all.push(r); }
    });
    writeTable_(table, all);

    if (table === 'Penilaian' && deletes.length) {
      const nilai = readTable_('Nilai').filter(n => deletes.indexOf(String(n.id_penilaian)) < 0);
      writeTable_('Nilai', nilai);
    }
    if (table === 'Siswa') syncRiwayat_(rows, deletes);
    if (table === 'Penilaian') cacheRemoveBig_('nilaiVisible');
    if (table === 'Siswa' && deletes.length) cacheRemovePrefix_('denah_');
    invalidate_();
    return ok_(rows, 'Tersimpan.');
  });
}

function validateSiswa_(rows, deletes) {
  // Bandingkan hanya dengan siswa yang punya kelas di tahun ajaran aktif
  const full = {};
  readTable_('Siswa').forEach(s => { full[s.id_siswa] = s; });
  const map = {};
  siswaTA_().filter(s => deletes.indexOf(String(s.id_siswa)) < 0).forEach(s => { map[s.id_siswa] = s; });
  rows.forEach(r => { map[r.id_siswa] = Object.assign({}, map[r.id_siswa] || full[r.id_siswa] || {}, r); });
  const seen = {};
  Object.keys(map).forEach(id => {
    const s = map[id];
    if (s.jk && ['L', 'P'].indexOf(String(s.jk).toUpperCase()) < 0) throw new Error('JK harus L/P: ' + s.nama);
    if (!s.no_duduk || !bool_(s.aktif, true)) return;
    const seat = String(s.no_duduk).toUpperCase();
    if (SEATS.indexOf(seat) < 0) throw new Error('Nomor duduk tidak dikenal: ' + seat + ' (' + s.nama + ')');
    const k = s.id_kelas + '|' + seat;
    if (seen[k]) throw new Error('Nomor duduk ' + seat + ' dipakai dua siswa: ' + seen[k] + ' & ' + s.nama);
    seen[k] = s.nama;
  });
  rows.forEach(r => { if (r.no_duduk) r.no_duduk = String(r.no_duduk).toUpperCase(); if (r.jk) r.jk = String(r.jk).toUpperCase(); });
}

function apiResetToken_(d) {
  return withLock_(() => {
    const kelas = readTable_('Kelas');
    const k = kelas.find(x => x.id_kelas === d.id_kelas);
    if (!k) return { success: false, message: 'Kelas tidak ditemukan.' };
    k.token_walas = genToken_();
    writeTable_('Kelas', kelas);
    invalidate_();
    return ok_(k, 'Token baru dibuat. Link lama tidak berlaku.');
  });
}

// ============================================================
//  NILAI (Bank Nilai)
// ============================================================

function apiGetNilai_(d) {
  const pen = readTable_('Penilaian').filter(p => !d.id_periode || p.id_periode === d.id_periode);
  const ids = {};
  pen.forEach(p => { ids[p.id_penilaian] = 1; });
  const nilai = readTable_('Nilai').filter(n => ids[n.id_penilaian]).map(n => [n.id_penilaian, n.id_siswa, n.nilai]);
  return ok_({ id_periode: d.id_periode, nilai: nilai });
}

/** rows: [{id_penilaian,id_siswa,nilai}] — nilai kosong = hapus. */
function apiSaveNilai_(d) {
  return withLock_(() => {
    upsertNilai_(d.rows || []);
    CacheService.getScriptCache().remove('dash');
    cacheRemoveBig_('nilaiVisible');
    return ok_(true, 'Nilai tersimpan.');
  });
}

function upsertNilai_(rows) {
  if (!rows.length) return;
  const all = readTable_('Nilai');
  const idx = {};
  all.forEach((n, i) => { idx[n.id_penilaian + '|' + n.id_siswa] = i; });
  const t = now_();
  const hapus = {};
  rows.forEach(r => {
    const k = r.id_penilaian + '|' + r.id_siswa;
    const v = r.nilai === null || r.nilai === undefined ? '' : String(r.nilai).trim();
    if (v === '') { if (idx[k] != null) hapus[idx[k]] = 1; return; }
    if (idx[k] != null) { all[idx[k]].nilai = v; all[idx[k]].diperbarui = t; }
    else { idx[k] = all.length; all.push({ id_penilaian: r.id_penilaian, id_siswa: r.id_siswa, nilai: v, catatan: '', diperbarui: t }); }
  });
  writeTable_('Nilai', all.filter((_, i) => !hapus[i]));
}

function apiToggleTampil_(d) {
  return withLock_(() => {
    const pen = readTable_('Penilaian');
    const p = pen.find(x => x.id_penilaian === d.id_penilaian);
    if (!p) return { success: false, message: 'Penilaian tidak ditemukan.' };
    p.tampil_ke_siswa = d.tampil ? 'TRUE' : 'FALSE';
    writeTable_('Penilaian', pen);
    invalidate_();
    cacheRemoveBig_('nilaiVisible');
    return ok_(p);
  });
}

// ============================================================
//  ABSENSI
// ============================================================

function apiGetAbsensi_(d) {
  const rows = readTable_('Absensi').filter(a => !d.id_kelas || a.id_kelas === d.id_kelas);
  return ok_(rows);
}

/** rows: [{tanggal,id_kelas,id_siswa,status,id_sesi,keterangan}] */
function apiSaveAbsensi_(d) {
  return withLock_(() => {
    const all = readTable_('Absensi');
    const idx = {};
    all.forEach((a, i) => { idx[a.tanggal + '|' + a.id_siswa] = i; });
    const hapus = {};
    (d.rows || []).forEach(r => {
      const k = r.tanggal + '|' + r.id_siswa;
      if (!r.status) { if (idx[k] != null) hapus[idx[k]] = 1; return; }
      if (idx[k] != null) all[idx[k]] = Object.assign(all[idx[k]], r);
      else { idx[k] = all.length; all.push(r); }
    });
    writeTable_('Absensi', all.filter((_, i) => !hapus[i]));
    CacheService.getScriptCache().remove('dash');
    return ok_(true, 'Absensi tersimpan.');
  });
}

// ============================================================
//  SESI PEMBELAJARAN (guru)
// ============================================================

function apiGetSesi_() {
  return ok_({ sesi: readTable_('Sesi'), materi: readTable_('MateriSesi') });
}

function apiSaveSesi_(d) {
  return withLock_(() => {
    const s = Object.assign({}, d);
    const all = readTable_('Sesi');
    if (!s.id_sesi) { s.id_sesi = genId_('SES'); s.dibuat = now_(); }
    if (!s.status) s.status = 'DRAF';
    if (s.status === 'AKTIF' && !s.mulai) s.mulai = now_();

    // Buat kolom penilaian otomatis bila upload tugas diizinkan
    if (bool_(s.izinkan_upload) && !s.id_penilaian) {
      const kelas = readTable_('Kelas').find(k => k.id_kelas === s.id_kelas) || {};
      const pen = readTable_('Penilaian');
      const per = activePeriode_();
      const p = {
        id_penilaian: genId_('PN'), id_periode: per ? per.id_periode : '', level: kelas.level || '',
        id_kelas: s.id_kelas, judul: s.judul, jenis: 'TUGAS', sumber: 'UPLOAD', id_tp: s.id_tp || '',
        tanggal: s.tanggal || today_(), nilai_maks: '100', tampil_ke_siswa: 'FALSE', id_sesi: s.id_sesi
      };
      pen.push(p);
      writeTable_('Penilaian', pen);
      s.id_penilaian = p.id_penilaian;
    }
    delete s.id_tp;
    const i = all.findIndex(x => x.id_sesi === s.id_sesi);
    if (i >= 0) all[i] = Object.assign(all[i], s); else all.push(s);
    writeTable_('Sesi', all);
    CacheService.getScriptCache().removeAll(['sesiAktif', 'dash', 'sesiInfo_' + s.id_sesi]);
    invalidate_();
    return ok_(all.find(x => x.id_sesi === s.id_sesi), 'Sesi tersimpan.');
  });
}

function apiDeleteSesi_(d) {
  return withLock_(() => {
    writeTable_('Sesi', readTable_('Sesi').filter(s => s.id_sesi !== d.id_sesi));
    writeTable_('MateriSesi', readTable_('MateriSesi').filter(m => m.id_sesi !== d.id_sesi));
    CacheService.getScriptCache().removeAll(['sesiAktif', 'dash', 'sesiInfo_' + d.id_sesi]);
    return ok_(true, 'Sesi dihapus.');
  });
}

/** d: {id_sesi, tipe:'FILE'|'LINK', nama, url?, base64?, mime?} */
function apiUploadMateri_(d) {
  const sesi = readTable_('Sesi').find(s => s.id_sesi === d.id_sesi);
  if (!sesi) return { success: false, message: 'Sesi tidak ditemukan.' };
  const m = { id_materi: genId_('MAT'), id_sesi: d.id_sesi, tipe: d.tipe || 'LINK', nama: d.nama || 'Materi', url: d.url || '', file_id: '', urutan: String(Date.now()) };
  if (m.tipe === 'FILE') {
    const bytes = Utilities.base64Decode(d.base64);
    if (bytes.length > MAX_UPLOAD_MB * 1024 * 1024) return { success: false, message: 'File lebih dari ' + MAX_UPLOAD_MB + ' MB.' };
    const kelas = readTable_('Kelas').find(k => k.id_kelas === sesi.id_kelas) || {};
    const folder = subFolder_(CONFIG.MATERI_FOLDER, [kelas.nama_kelas || sesi.id_kelas, sesi.tanggal + ' ' + sesi.judul]);
    const file = folder.createFile(Utilities.newBlob(bytes, d.mime || 'application/octet-stream', d.nama));
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* domain membatasi */ }
    m.file_id = file.getId();
    m.url = 'https://drive.google.com/file/d/' + file.getId() + '/view';
  }
  return withLock_(() => {
    appendRows_('MateriSesi', [m]);
    CacheService.getScriptCache().remove('sesiInfo_' + d.id_sesi);
    return ok_(m, 'Materi ditambahkan.');
  });
}

function apiDeleteMateri_(d) {
  return withLock_(() => {
    const all = readTable_('MateriSesi');
    const m = all.find(x => x.id_materi === d.id_materi);
    if (m && m.file_id) { try { DriveApp.getFileById(m.file_id).setTrashed(true); } catch (e) {} }
    writeTable_('MateriSesi', all.filter(x => x.id_materi !== d.id_materi));
    if (m) CacheService.getScriptCache().remove('sesiInfo_' + m.id_sesi);
    return ok_(true, 'Materi dihapus.');
  });
}

/** Dipanggil berkala (polling) — membaca dari cache, bukan sheet. */
function apiMonitorSesi_(d) {
  return ok_({ login: loginMap_(d.id_sesi), kumpul: kumpulMap_(d.id_sesi), time: now_() });
}

function apiResetLogin_(d) {
  return withLock_(() => {
    const all = readTable_('LoginSesi');
    all.forEach(l => { if (l.id_sesi === d.id_sesi && (!d.id_siswa || l.id_siswa === d.id_siswa)) l.aktif = 'FALSE'; });
    writeTable_('LoginSesi', all);
    CacheService.getScriptCache().remove('login_' + d.id_sesi);
    if (d.id_siswa) CacheService.getScriptCache().remove('kkgagal_' + d.id_sesi + '_' + d.id_siswa); // buka kunci salah kode
    return ok_(loginMap_(d.id_sesi), 'Login direset.');
  });
}

/** rows: [{id_sesi,id_siswa,nilai,komentar}] → update Pengumpulan + Nilai. */
function apiNilaiTugas_(d) {
  return withLock_(() => {
    const rows = d.rows || [];
    if (!rows.length) return ok_(true);
    const sesi = readTable_('Sesi').find(s => s.id_sesi === rows[0].id_sesi);
    const all = readTable_('Pengumpulan');
    rows.forEach(r => {
      const p = all.find(x => x.id_sesi === r.id_sesi && x.id_siswa === r.id_siswa);
      if (p) { p.nilai = r.nilai == null ? '' : String(r.nilai); p.komentar = r.komentar || ''; p.dinilai = p.nilai !== '' ? 'TRUE' : 'FALSE'; }
    });
    writeTable_('Pengumpulan', all);
    if (sesi && sesi.id_penilaian) upsertNilai_(rows.map(r => ({ id_penilaian: sesi.id_penilaian, id_siswa: r.id_siswa, nilai: r.nilai })));
    CacheService.getScriptCache().removeAll(['kumpul_' + rows[0].id_sesi, 'dash']);
    cacheRemoveBig_('nilaiVisible');
    return ok_(true, 'Nilai tugas tersimpan.');
  });
}

// ============================================================
//  SESI — SISI SISWA
// ============================================================

function isSesiAktif_(s) {
  if (!s || s.status !== 'AKTIF') return false;
  if (s.aktif_sampai && String(s.aktif_sampai) < Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm')) return false;
  return true;
}

function apiSesiAktif_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('sesiAktif');
  let list;
  if (c) list = JSON.parse(c);
  else {
    const kelas = readTable_('Kelas');
    list = readTable_('Sesi').filter(s => s.status === 'AKTIF').map(s => {
      const k = kelas.find(x => x.id_kelas === s.id_kelas) || {};
      return { id_sesi: s.id_sesi, judul: s.judul, id_kelas: s.id_kelas, nama_kelas: k.nama_kelas || s.id_kelas, level: k.level, aktif_sampai: s.aktif_sampai, status: s.status };
    });
    cache.put('sesiAktif', JSON.stringify(list), 60);
  }
  const st = readSettings_Cached_();
  return ok_({ sesi: list.filter(isSesiAktif_), settings: st });
}

function readSettings_Cached_() {
  const boot = cacheGetBig_('boot');
  const s = boot ? boot.settings : readSettings_();
  return { nama_aplikasi: s.nama_aplikasi, nama_sekolah: s.nama_sekolah, nama_guru: s.nama_guru, logo: s.logo, mata_pelajaran: s.mata_pelajaran, kredit: s.kredit, font_judul_nama: s.font_judul_nama, font_judul_ver: s.font_judul_ver };
}

function apiDenahSesi_(d) {
  const info = sesiInfo_(d.id_sesi);
  if (!info || !isSesiAktif_(info.sesi)) return { success: false, message: 'Sesi tidak aktif.' };
  return ok_({ sesi: pickSesi_(info.sesi, info.kelas), seats: info.seats, login: Object.keys(loginMap_(d.id_sesi)), butuh_kode: !!kodeKursi_() });
}

/** Info sesi + daftar kursi (tanpa NIS/NISN) — di-cache. */
function sesiInfo_(id_sesi) {
  const cache = CacheService.getScriptCache();
  const c = cache.get('sesiInfo_' + id_sesi);
  if (c) return JSON.parse(c);
  const sesi = readTable_('Sesi').find(s => s.id_sesi === id_sesi);
  if (!sesi) return null;
  const kelas = readTable_('Kelas').find(k => k.id_kelas === sesi.id_kelas) || {};
  const seats = siswaTA_().filter(s => s.id_kelas === sesi.id_kelas && bool_(s.aktif, true) && s.no_duduk)
    .map(s => ({ id_siswa: s.id_siswa, nama: s.nama, jk: s.jk, no_duduk: s.no_duduk }));
  const materi = readTable_('MateriSesi').filter(m => m.id_sesi === id_sesi).map(m => ({ nama: m.nama, url: m.url, tipe: m.tipe, file_id: m.file_id }));
  const info = { sesi: sesi, kelas: { nama_kelas: kelas.nama_kelas, level: kelas.level }, seats: seats, materi: materi };
  cache.put('sesiInfo_' + id_sesi, JSON.stringify(info), 600);
  return info;
}

function pickSesi_(s, kelas) {
  return { id_sesi: s.id_sesi, judul: s.judul, deskripsi: s.deskripsi, tanggal: s.tanggal, aktif_sampai: s.aktif_sampai,
           izinkan_upload: bool_(s.izinkan_upload), nama_kelas: kelas.nama_kelas, id_penilaian: s.id_penilaian };
}

function loginMap_(id_sesi) {
  const cache = CacheService.getScriptCache();
  const c = cache.get('login_' + id_sesi);
  if (c) return JSON.parse(c);
  const map = {};
  readTable_('LoginSesi').forEach(l => {
    if (l.id_sesi === id_sesi && bool_(l.aktif)) map[l.id_siswa] = { no_duduk: l.no_duduk, waktu: l.waktu_login, device: l.kunci_perangkat };
  });
  cache.put('login_' + id_sesi, JSON.stringify(map), 21600);
  return map;
}

function kumpulMap_(id_sesi) {
  const cache = CacheService.getScriptCache();
  const c = cache.get('kumpul_' + id_sesi);
  if (c) return JSON.parse(c);
  const map = {};
  readTable_('Pengumpulan').forEach(p => {
    if (p.id_sesi === id_sesi) map[p.id_siswa] = { id_kumpul: p.id_kumpul, nama_file: p.nama_file, url: p.url, ukuran_kb: p.ukuran_kb, waktu: p.waktu_kumpul, terlambat: p.terlambat, nilai: p.nilai, komentar: p.komentar, dinilai: p.dinilai };
  });
  cache.put('kumpul_' + id_sesi, JSON.stringify(map), 21600);
  return map;
}

/** d: {id_sesi, id_siswa, device} */
function apiLoginSiswa_(d) {
  const info = sesiInfo_(d.id_sesi);
  if (!info || !isSesiAktif_(info.sesi)) return { success: false, message: 'Sesi sudah ditutup.' };
  const siswa = info.seats.find(s => s.id_siswa === d.id_siswa);
  if (!siswa) return { success: false, message: 'Siswa tidak terdaftar di kelas ini.' };
  if (!d.device) return { success: false, message: 'Perangkat tidak dikenali.' };
  const cek = cekKodeKursi_(d, siswa);
  if (cek) return cek;

  const quick = loginMap_(d.id_sesi)[d.id_siswa];
  if (quick && quick.device === d.device) return apiSiswaInfo_(d); // login ulang di PC yang sama
  if (quick) return { success: false, code: 'DOUBLE', message: 'Kamu sudah masuk dari komputer lain. Minta guru me-reset login.' };

  return withLock_(() => {
    CacheService.getScriptCache().remove('login_' + d.id_sesi);
    const map = loginMap_(d.id_sesi);
    if (map[d.id_siswa] && map[d.id_siswa].device !== d.device) return { success: false, code: 'DOUBLE', message: 'Kamu sudah masuk dari komputer lain. Minta guru me-reset login.' };
    if (!map[d.id_siswa]) {
      const t = now_();
      appendRows_('LoginSesi', [{ id_sesi: d.id_sesi, id_siswa: d.id_siswa, no_duduk: siswa.no_duduk, waktu_login: t, kunci_perangkat: d.device, aktif: 'TRUE' }]);
      map[d.id_siswa] = { no_duduk: siswa.no_duduk, waktu: t, device: d.device };
      CacheService.getScriptCache().put('login_' + d.id_sesi, JSON.stringify(map), 21600);
    }
    return apiSiswaInfo_(d);
  }, 25000);
}

function siswaAuth_(d) {
  const info = sesiInfo_(d.id_sesi);
  if (!info) return null;
  const l = loginMap_(d.id_sesi)[d.id_siswa];
  if (!l || l.device !== d.device) return null;
  return info;
}

function apiSiswaInfo_(d) {
  const info = siswaAuth_(d);
  if (!info) return { success: false, code: 'AUTH', message: 'Silakan pilih kursimu lagi.' };
  const me = info.seats.find(s => s.id_siswa === d.id_siswa);
  const kumpul = kumpulMap_(d.id_sesi)[d.id_siswa] || null;
  const boleh = bool_(settingsFull_().siswa_lihat_nilai); // sakelar utama (default: tersembunyi)
  const visible = boleh ? (nilaiVisible_()[d.id_siswa] || []) : [];
  const tampilSesi = visible.some(v => v.id_penilaian === info.sesi.id_penilaian);
  if (kumpul && !tampilSesi) { kumpul.nilai = ''; kumpul.komentar = ''; }
  return ok_({
    sesi: pickSesi_(info.sesi, info.kelas), aktif: isSesiAktif_(info.sesi),
    siswa: me, materi: info.materi, kumpul: kumpul, nilai: visible
  });
}

/** Pengaturan lengkap (memakai cache bootstrap bila ada). Hanya untuk dipakai di server. */
function settingsFull_() {
  const boot = cacheGetBig_('boot');
  return boot ? boot.settings : readSettings_();
}

// ============================================================
//  KODE KURSI — kartu 4 angka di tiap meja (berlaku untuk semua kelas)
// ============================================================

/** Peta kursi → kode bila fitur aktif, selain itu null. */
function kodeKursi_() {
  const s = settingsFull_();
  if (!bool_(s.kode_kursi_wajib)) return null;
  try { const m = JSON.parse(s.kode_kursi || '{}'); return Object.keys(m).length ? m : null; } catch (e) { return null; }
}

/** null = lolos; selain itu objek gagal. Maks. 5 kali salah per siswa per sesi → kunci 5 menit. */
function cekKodeKursi_(d, siswa) {
  const map = kodeKursi_();
  if (!map) return null;
  const cache = CacheService.getScriptCache();
  const key = 'kkgagal_' + d.id_sesi + '_' + d.id_siswa;
  const gagal = Number(cache.get(key) || 0);
  if (gagal >= 5) return { success: false, code: 'KODE_KUNCI', message: 'Terlalu banyak salah kode. Tunggu 5 menit atau minta bantuan guru.' };
  const kode = String(d.kode || '').replace(/\D/g, '');
  if (!kode) return { success: false, code: 'KODE', message: 'Masukkan kode kursi (4 angka di kartu mejamu).' };
  if (kode !== String(map[siswa.no_duduk] || '')) {
    cache.put(key, String(gagal + 1), 300);
    return { success: false, code: 'KODE', message: 'Kode kursi salah. Periksa kartu di meja ' + siswa.no_duduk + '. (Sisa ' + Math.max(0, 4 - gagal) + ' kali)' };
  }
  cache.remove(key);
  return null;
}

/** Guru: d.aksi = 'buat' (kode baru semua kursi) | 'wajib' (d.on true/false). */
function apiKodeKursi_(d) {
  return withLock_(() => {
    const cur = readSettings_();
    if (d.aksi === 'buat') {
      const pakai = {}, map = {};
      SEATS.forEach(k => {
        let c;
        do { c = String(Math.floor(1000 + Math.random() * 9000)); } while (pakai[c] || /^(\d)\1{3}$/.test(c));
        pakai[c] = true; map[k] = c;
      });
      cur.kode_kursi = JSON.stringify(map);
      cur.kode_kursi_dibuat = now_();
      if (cur.kode_kursi_wajib === undefined || cur.kode_kursi_wajib === '') cur.kode_kursi_wajib = 'TRUE';
    } else if (d.aksi === 'wajib') {
      cur.kode_kursi_wajib = d.on ? 'TRUE' : 'FALSE';
    } else return { success: false, message: 'Aksi tidak dikenal.' };
    writeTable_('Pengaturan', Object.keys(cur).map(k => ({ key: k, value: cur[k] })));
    invalidate_();
    return ok_({ kode_kursi: cur.kode_kursi || '', kode_kursi_dibuat: cur.kode_kursi_dibuat || '', kode_kursi_wajib: cur.kode_kursi_wajib || 'FALSE' },
      d.aksi === 'buat' ? 'Kode kursi baru dibuat. Kartu lama tidak berlaku lagi.' : 'Pengaturan kode kursi tersimpan.');
  });
}

/** Peta id_siswa → nilai yang boleh dilihat siswa. */
function nilaiVisible_() {
  const c = cacheGetBig_('nilaiVisible');
  if (c) return c;
  const pen = {};
  readTable_('Penilaian').forEach(p => { if (bool_(p.tampil_ke_siswa)) pen[p.id_penilaian] = p; });
  const map = {};
  readTable_('Nilai').forEach(n => {
    const p = pen[n.id_penilaian];
    if (!p) return;
    (map[n.id_siswa] = map[n.id_siswa] || []).push({ id_penilaian: p.id_penilaian, judul: p.judul, jenis: p.jenis, tanggal: p.tanggal, nilai: n.nilai });
  });
  cachePutBig_('nilaiVisible', map, 1800);
  return map;
}

/** d: {id_sesi,id_siswa,device,nama,mime,base64} */
function apiUploadTugas_(d) {
  const info = siswaAuth_(d);
  if (!info) return { success: false, code: 'AUTH', message: 'Silakan pilih kursimu lagi.' };
  if (!isSesiAktif_(info.sesi)) return { success: false, message: 'Sesi sudah ditutup. Upload tidak bisa lagi.' };
  if (!bool_(info.sesi.izinkan_upload)) return { success: false, message: 'Sesi ini tidak menerima tugas.' };
  const bytes = Utilities.base64Decode(d.base64 || '');
  if (!bytes.length) return { success: false, message: 'File kosong.' };
  if (bytes.length > MAX_UPLOAD_MB * 1024 * 1024) return { success: false, message: 'Ukuran file lebih dari ' + MAX_UPLOAD_MB + ' MB.' };

  const me = info.seats.find(s => s.id_siswa === d.id_siswa);
  const ext = String(d.nama || '').indexOf('.') >= 0 ? String(d.nama).split('.').pop() : 'bin';
  const fname = (me.no_duduk + '_' + me.nama + '_' + info.sesi.judul).replace(/[\\/:*?"<>|]/g, ' ') + '.' + ext;
  const folder = subFolder_(CONFIG.TUGAS_FOLDER, [info.kelas.nama_kelas || info.sesi.id_kelas, info.sesi.tanggal + ' ' + info.sesi.judul]);
  const file = folder.createFile(Utilities.newBlob(bytes, d.mime || 'application/octet-stream', fname));

  return withLock_(() => {
    const all = readTable_('Pengumpulan');
    const lama = all.find(p => p.id_sesi === d.id_sesi && p.id_siswa === d.id_siswa);
    if (lama && lama.file_id) { try { DriveApp.getFileById(lama.file_id).setTrashed(true); } catch (e) {} }
    const row = {
      id_kumpul: lama ? lama.id_kumpul : genId_('KMP'), id_sesi: d.id_sesi, id_penilaian: info.sesi.id_penilaian || '',
      id_siswa: d.id_siswa, file_id: file.getId(), url: file.getUrl(), nama_file: d.nama, ukuran_kb: String(Math.round(bytes.length / 1024)),
      waktu_kumpul: now_(), terlambat: 'FALSE', nilai: lama ? lama.nilai : '', komentar: lama ? lama.komentar : '', dinilai: lama ? lama.dinilai : 'FALSE'
    };
    if (lama) { Object.assign(lama, row); writeTable_('Pengumpulan', all); } else appendRows_('Pengumpulan', [row]);
    CacheService.getScriptCache().removeAll(['kumpul_' + d.id_sesi, 'dash']);
    return ok_({ nama_file: row.nama_file, waktu: row.waktu_kumpul, ukuran_kb: row.ukuran_kb }, 'Tugas berhasil dikirim!');
  }, 25000);
}

// ============================================================
//  RAPOR & WALI KELAS
// ============================================================

/** d: {id_periode, level, kolom:[...], rumus:{metode,bobot_*}} */
function apiSaveSusunan_(d) {
  return withLock_(() => {
    const all = readTable_('SusunanRapor').filter(r => !(r.id_periode === d.id_periode && String(r.level) === String(d.level)));
    (d.kolom || []).forEach((k, i) => {
      all.push({
        id_susunan: genId_('SR'), id_periode: d.id_periode, level: String(d.level), urutan: String(i + 1),
        label_kolom: k.label_kolom, tipe: k.tipe, id_tp: k.id_tp || '', sumber_penilaian: (k.sumber || []).join(','),
        metode_gabung: k.metode_gabung || 'RATA2', bobot: String(k.bobot || 1)
      });
    });
    writeTable_('SusunanRapor', all);
    if (d.rumus) {
      const rumus = readTable_('RumusNR').filter(r => !(r.id_periode === d.id_periode && String(r.level) === String(d.level)));
      rumus.push(Object.assign({ id_periode: d.id_periode, level: String(d.level), pembulatan: 'BULAT' }, d.rumus));
      writeTable_('RumusNR', rumus);
    }
    invalidate_();
    return ok_(true, 'Susunan rapor tersimpan.');
  });
}

/** d: {id_periode, items:[{id_kelas, data}]} — data = snapshot tabel dari klien. */
function apiKirimNilai_(d) {
  return withLock_(() => {
    const all = readTable_('KirimNilai');
    const t = now_();
    const walas = {};
    readTable_('Kelas').forEach(k => { walas[k.id_kelas] = k.nama_walas || ''; });
    const baru = (d.items || []).map(it => {
      if (it.data && !it.data.walas) it.data.walas = walas[it.id_kelas] || ''; // nama walas dibekukan per kiriman
      const versi = all.filter(k => k.id_periode === d.id_periode && k.id_kelas === it.id_kelas).length + 1;
      const json = JSON.stringify(it.data);
      if (json.length > 49000) throw new Error('Data kelas ' + it.id_kelas + ' terlalu besar.');
      return { id_kirim: genId_('KR'), id_periode: d.id_periode, id_kelas: it.id_kelas, versi: String(versi), waktu_kirim: t, data_json: json, status: 'TERKIRIM', waktu_terima: '' };
    });
    appendRows_('KirimNilai', baru);
    CacheService.getScriptCache().remove('dash');
    return ok_(baru.map(b => ({ id_kirim: b.id_kirim, id_kelas: b.id_kelas, versi: b.versi, waktu_kirim: b.waktu_kirim, status: b.status })), baru.length + ' kelas terkirim ke wali kelas.');
  });
}

// ============================================================
//  RIWAYAT KELAS PER TAHUN AJARAN
// ============================================================

/** Tahun ajaran dari periode aktif. */
function taAktif_() { return (activePeriode_() || {}).id_ta || ''; }

/** Siswa aktif yang punya kelas di tahun ajaran aktif (id_kelas menurut riwayat). */
function siswaTA_() {
  const ta = taAktif_();
  const riw = readTable_('RiwayatKelas');
  const all = readTable_('Siswa').filter(s => bool_(s.aktif, true));
  if (!ta || !riw.length) return all;
  const m = {};
  riw.forEach(r => { if (r.id_ta === ta) m[r.id_siswa] = r.id_kelas; });
  return all.filter(s => m[s.id_siswa]).map(s => Object.assign(s, { id_kelas: m[s.id_siswa] }));
}

/** Sekali saja: catat keanggotaan kelas saat ini ke tahun ajaran aktif. */
function backfillRiwayat_() {
  if (readTable_('RiwayatKelas').length) return;
  const ta = taAktif_();
  const siswa = readTable_('Siswa').filter(x => bool_(x.aktif, true) && x.id_kelas);
  if (!ta || !siswa.length) return;
  const t = now_();
  writeTable_('RiwayatKelas', siswa.map(x => ({ id_ta: ta, id_siswa: x.id_siswa, id_kelas: x.id_kelas, no_absen: x.no_absen, no_duduk: x.no_duduk, diperbarui: t })));
}

/** Simpan kelas siswa untuk tahun ajaran aktif (tahun lalu tidak disentuh). */
function syncRiwayat_(rows, deletes) {
  const ta = taAktif_();
  if (!ta) return;
  const siswa = {};
  readTable_('Siswa').forEach(x => { siswa[x.id_siswa] = x; });
  const del = {};
  (deletes || []).forEach(id => { del[id] = true; });
  const changed = {};
  rows.forEach(r => { changed[r.id_siswa] = true; });
  const t = now_();
  const keep = readTable_('RiwayatKelas').filter(r => !(r.id_ta === ta && (del[r.id_siswa] || changed[r.id_siswa])));
  Object.keys(changed).forEach(id => {
    const x = siswa[id];
    if (!x || !bool_(x.aktif, true) || !x.id_kelas) return; // lulus / keluar → tidak punya kelas tahun ini
    keep.push({ id_ta: ta, id_siswa: id, id_kelas: x.id_kelas, no_absen: x.no_absen, no_duduk: x.no_duduk, diperbarui: t });
  });
  writeTable_('RiwayatKelas', keep);
}

// ============================================================
//  ARSIP RAPOR & PERKEMBANGAN SISWA
// ============================================================

/** Kiriman terakhir per (periode, kelas). */
function latestKiriman_() {
  const latest = {};
  readTable_('KirimNilai').forEach(k => {
    const key = k.id_periode + '|' + k.id_kelas;
    if (!latest[key] || Number(k.versi) > Number(latest[key].versi)) latest[key] = k;
  });
  return Object.keys(latest).map(key => latest[key]);
}

/** Arsip Daftar Nilai Rapor satu periode: semua kelas yang pernah dikirim. */
function apiGetArsip_(d) {
  const kelas = {};
  readTable_('Kelas').forEach(k => { kelas[k.id_kelas] = k; });
  const list = latestKiriman_().filter(k => k.id_periode === d.id_periode).map(k => {
    const kl = kelas[k.id_kelas] || {};
    return { id_kirim: k.id_kirim, id_kelas: k.id_kelas, nama_kelas: kl.nama_kelas || k.id_kelas, level: kl.level, nama_walas: kl.nama_walas || '',
             versi: k.versi, waktu_kirim: k.waktu_kirim, status: k.status, waktu_terima: k.waktu_terima, data: JSON.parse(k.data_json || '{}') };
  });
  return ok_(list);
}

/** Riwayat nilai rapor seorang siswa dari semua kiriman (lintas tahun ajaran). */
function apiRiwayatNilai_(d) {
  const per = {}, ta = {}, kelas = {};
  readTable_('Periode').forEach(p => { per[p.id_periode] = p; });
  readTable_('TahunAjaran').forEach(t => { ta[t.id_ta] = t; });
  readTable_('Kelas').forEach(k => { kelas[k.id_kelas] = k; });
  const id = String(d.id_siswa || ''), nisn = String(d.nisn || '').trim(), nis = String(d.nis || '').trim();
  const nama = String(d.nama || '').toLowerCase().replace(/[^a-z]/g, '');
  const avg = a => { const v = a.filter(x => x !== null && x !== '' && x !== undefined).map(Number); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null; };
  const out = [];
  latestKiriman_().forEach(k => {
    const data = JSON.parse(k.data_json || '{}');
    if (!data.rows) return;
    const match = r => (r[6] && r[6] === id) || (!r[6] && ((nisn && String(r[2]).trim() === nisn) || (nis && String(r[1]).trim() === nis) ||
      (!nisn && !nis && nama && String(r[3]).toLowerCase().replace(/[^a-z]/g, '') === nama)));
    const row = data.rows.find(match);
    if (!row) return;
    const kolom = data.kolom || [];
    const akhir = r => r[5] !== null && r[5] !== undefined && r[5] !== '' ? Number(r[5]) : avg(r[4] || []);
    const pick = (r, t) => avg((r[4] || []).filter((v, i) => kolom[i] && kolom[i].tipe === t));
    const p = per[k.id_periode] || {};
    out.push({
      id_periode: k.id_periode, label: p.label || k.id_periode, semester: p.semester, jenis: p.jenis, id_ta: p.id_ta, tahun_ajaran: (ta[p.id_ta] || {}).label || '',
      id_kelas: k.id_kelas, nama_kelas: (kelas[k.id_kelas] || {}).nama_kelas || k.id_kelas, nama_walas: data.walas || (kelas[k.id_kelas] || {}).nama_walas || '',
      materi: pick(row, 'MATERI'), asts: pick(row, 'ASTS'), asas: pick(row, 'ASAS'), nr: row[5] === undefined || row[5] === '' ? null : row[5],
      akhir: akhir(row), rata_kelas: avg(data.rows.map(akhir)), jumlah_siswa: data.rows.length,
      kolom: kolom, nilai: row[4] || []
    });
  });
  out.sort((a, b) => String(a.tahun_ajaran).localeCompare(String(b.tahun_ajaran)) ||
    (a.semester === b.semester ? 0 : a.semester === 'Ganjil' ? -1 : 1) || (a.jenis === b.jenis ? 0 : a.jenis === 'STS' ? -1 : 1));
  return ok_(out);
}

function apiGetKiriman_() {
  return ok_(readTable_('KirimNilai').map(k => ({ id_kirim: k.id_kirim, id_periode: k.id_periode, id_kelas: k.id_kelas, versi: k.versi, waktu_kirim: k.waktu_kirim, status: k.status, waktu_terima: k.waktu_terima })));
}

/** Halaman wali kelas: d.token */
function apiWalas_(d) {
  const kelas = readTable_('Kelas').find(k => k.token_walas && k.token_walas === String(d.token || ''));
  if (!kelas) return { success: false, code: 'TOKEN', message: 'Link tidak berlaku. Minta link terbaru ke Guru TIK.' };
  const periode = readTable_('Periode');
  const ta = readTable_('TahunAjaran');
  const taAktif = (activePeriode_() || {}).id_ta;
  const perTA = {};
  readTable_('Periode').forEach(p => { perTA[p.id_periode] = p.id_ta; });
  // Wali kelas hanya melihat nilai tahun ajaran berjalan (arsip tahun lalu ada di aplikasi guru)
  const kiriman = readTable_('KirimNilai').filter(k => k.id_kelas === kelas.id_kelas && (!taAktif || perTA[k.id_periode] === taAktif));
  // ambil versi terakhir per periode
  const latest = {};
  kiriman.forEach(k => { if (!latest[k.id_periode] || Number(k.versi) > Number(latest[k.id_periode].versi)) latest[k.id_periode] = k; });
  const list = Object.keys(latest).map(pid => {
    const k = latest[pid];
    const p = periode.find(x => x.id_periode === pid) || {};
    const t = ta.find(x => x.id_ta === p.id_ta) || {};
    return { id_kirim: k.id_kirim, id_periode: pid, label: p.label, jenis: p.jenis, semester: p.semester, tahun_ajaran: t.label, ada_nr: bool_(p.ada_nr), tgl_ttd: p.tgl_ttd,
             versi: k.versi, waktu_kirim: k.waktu_kirim, status: k.status, waktu_terima: k.waktu_terima, data: JSON.parse(k.data_json || '{}') };
  }).sort((a, b) => String(b.waktu_kirim).localeCompare(String(a.waktu_kirim)));
  const s = readSettings_();
  return ok_({
    kelas: { id_kelas: kelas.id_kelas, nama_kelas: kelas.nama_kelas, level: kelas.level, rombel: kelas.rombel, nama_walas: kelas.nama_walas },
    settings: { nama_sekolah: s.nama_sekolah, logo: s.logo, nama_guru: s.nama_guru, nip_guru: s.nip_guru, nama_kepsek: s.nama_kepsek, nip_kepsek: s.nip_kepsek, kota_ttd: s.kota_ttd, mata_pelajaran: s.mata_pelajaran, kredit: s.kredit, nama_aplikasi: s.nama_aplikasi, font_judul_nama: s.font_judul_nama, font_judul_ver: s.font_judul_ver, ttd_guru: s.ttd_guru },
    kiriman: list
  });
}

function apiTerimaNilai_(d) {
  return withLock_(() => {
    const kelas = readTable_('Kelas').find(k => k.token_walas && k.token_walas === String(d.token || ''));
    if (!kelas) return { success: false, code: 'TOKEN', message: 'Link tidak berlaku.' };
    const all = readTable_('KirimNilai');
    const k = all.find(x => x.id_kirim === d.id_kirim && x.id_kelas === kelas.id_kelas);
    if (!k) return { success: false, message: 'Kiriman tidak ditemukan.' };
    k.status = 'DITERIMA';
    k.waktu_terima = now_();
    writeTable_('KirimNilai', all);
    CacheService.getScriptCache().remove('dash');
    return ok_({ status: k.status, waktu_terima: k.waktu_terima }, 'Terima kasih, konfirmasi tercatat.');
  });
}

// ============================================================
//  DASHBOARD
// ============================================================

function apiDashboard_(d) {
  const cache = CacheService.getScriptCache();
  const key = 'dash';
  const c = cache.get(key);
  if (c) {
    const o = JSON.parse(c);
    if (o.id_periode === (d.id_periode || '')) return ok_(o);
  }
  const kelas = readTable_('Kelas');
  const siswa = siswaTA_();
  const absen = readTable_('Absensi');

  // Kehadiran per kelas & per minggu (8 minggu terakhir)
  const hadir = {};
  kelas.forEach(k => { hadir[k.id_kelas] = { H: 0, S: 0, I: 0, A: 0 }; });
  const minggu = {};
  absen.forEach(a => {
    if (hadir[a.id_kelas] && hadir[a.id_kelas][a.status] != null) hadir[a.id_kelas][a.status]++;
    const w = weekKey_(a.tanggal);
    if (!w) return;
    minggu[w] = minggu[w] || { total: 0, H: 0 };
    minggu[w].total++;
    if (a.status === 'H') minggu[w].H++;
  });
  const weeks = Object.keys(minggu).sort().slice(-8).map(w => ({ minggu: w, persen: Math.round(minggu[w].H * 100 / minggu[w].total) }));

  // Rata-rata nilai per kelas & per TP (periode dipilih)
  const pen = readTable_('Penilaian').filter(p => !d.id_periode || p.id_periode === d.id_periode);
  const penMap = {};
  pen.forEach(p => { penMap[p.id_penilaian] = p; });
  const sisMap = {};
  siswa.forEach(s => { sisMap[s.id_siswa] = s; });
  const perKelas = {}, perTP = {};
  readTable_('Nilai').forEach(n => {
    const p = penMap[n.id_penilaian];
    const s = sisMap[n.id_siswa];
    const v = Number(n.nilai);
    if (!p || !s || isNaN(v) || n.nilai === '') return;
    (perKelas[s.id_kelas] = perKelas[s.id_kelas] || []).push(v);
    if (p.id_tp) (perTP[p.id_tp] = perTP[p.id_tp] || []).push(v);
  });
  const avg = a => a && a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;

  // Tugas: 6 sesi terakhir yang menerima upload
  const sesi = readTable_('Sesi').filter(s => bool_(s.izinkan_upload)).sort((a, b) => String(b.tanggal + b.dibuat).localeCompare(String(a.tanggal + a.dibuat)));
  const kumpul = readTable_('Pengumpulan');
  const tugas = sesi.slice(0, 6).map(s => {
    const k = kelas.find(x => x.id_kelas === s.id_kelas) || {};
    const total = siswa.filter(x => x.id_kelas === s.id_kelas).length;
    const masuk = kumpul.filter(p => p.id_sesi === s.id_sesi).length;
    return { id_sesi: s.id_sesi, judul: s.judul, nama_kelas: k.nama_kelas, tanggal: s.tanggal, masuk: masuk, total: total };
  });
  const belumDinilai = kumpul.filter(p => !bool_(p.dinilai)).map(p => {
    const s = sisMap[p.id_siswa] || {};
    const se = sesi.find(x => x.id_sesi === p.id_sesi) || {};
    const k = kelas.find(x => x.id_kelas === s.id_kelas) || {};
    return { id_sesi: p.id_sesi, judul: se.judul, nama: s.nama, nama_kelas: k.nama_kelas, waktu: p.waktu_kumpul };
  }).sort((a, b) => String(b.waktu).localeCompare(String(a.waktu))).slice(0, 12);

  // Status kiriman walas
  const kirim = readTable_('KirimNilai').filter(k => !d.id_periode || k.id_periode === d.id_periode);
  const status = kelas.map(k => {
    const ks = kirim.filter(x => x.id_kelas === k.id_kelas).sort((a, b) => Number(b.versi) - Number(a.versi))[0];
    return { id_kelas: k.id_kelas, nama_kelas: k.nama_kelas, nama_walas: k.nama_walas, status: ks ? ks.status : 'BELUM', waktu_kirim: ks ? ks.waktu_kirim : '', waktu_terima: ks ? ks.waktu_terima : '' };
  });

  const out = {
    id_periode: d.id_periode || '',
    kelas: kelas.map(k => {
      const h = hadir[k.id_kelas];
      const tot = h.H + h.S + h.I + h.A;
      const sk = siswa.filter(s => s.id_kelas === k.id_kelas);
      return { id_kelas: k.id_kelas, nama_kelas: k.nama_kelas, level: k.level, jumlah: sk.length, L: sk.filter(s => s.jk === 'L').length, P: sk.filter(s => s.jk === 'P').length,
               hadir: h, persen_hadir: tot ? Math.round(h.H * 100 / tot) : null, rata_nilai: avg(perKelas[k.id_kelas]) };
    }),
    minggu: weeks,
    tp: Object.keys(perTP).map(id => ({ id_tp: id, rata: avg(perTP[id]), n: perTP[id].length })),
    tugas: tugas,
    belumDinilai: belumDinilai,
    jumlahBelumDinilai: kumpul.filter(p => !bool_(p.dinilai)).length,
    status: status,
    sesiAktif: readTable_('Sesi').filter(isSesiAktif_).map(s => ({ id_sesi: s.id_sesi, judul: s.judul, nama_kelas: (kelas.find(k => k.id_kelas === s.id_kelas) || {}).nama_kelas, aktif_sampai: s.aktif_sampai, login: Object.keys(loginMap_(s.id_sesi)).length })),
    time: now_()
  };
  const json = JSON.stringify(out);
  if (json.length < 95000) cache.put(key, json, 300);
  return ok_(out);
}

function weekKey_(tgl) {
  const m = String(tgl || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const day = (dt.getDay() + 6) % 7; // Senin = 0
  dt.setDate(dt.getDate() - day);
  return Utilities.formatDate(dt, TZ, 'yyyy-MM-dd');
}

// ============================================================
//  UTILITIES — Sheet, Cache, Lock, Drive
// ============================================================

let _ss = null;
const _mem = {};

function ss_() {
  if (!_ss) {
    if (!CONFIG.SPREADSHEET_ID) throw new Error('Belum di-setup. Jalankan setupAppEnvironment() di editor Apps Script.');
    _ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  }
  return _ss;
}

function sheet_(name) {
  let sh = ss_().getSheetByName(name);
  if (!sh && SHEETS[name]) sh = makeSheet_(ss_(), name);
  if (!sh) throw new Error('Sheet "' + name + '" tidak ada. Jalankan setupAppEnvironment() lagi.');
  return sh;
}

/** Buat sheet baru lengkap dengan header & format teks. */
function makeSheet_(ss, name) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  const h = SHEETS[name];
  sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#1E7A46').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat('@');
  return sh;
}

/** Pastikan semua sheet & kolom sesuai SHEETS (jalan sekali setiap SCHEMA_VER berubah). */
function ensureSchema_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('SCHEMA_VER') === SCHEMA_VER) return;
  const ss = ss_();
  Object.keys(SHEETS).forEach(name => {
    const sh = ss.getSheetByName(name);
    if (!sh) { makeSheet_(ss, name); return; }
    const h = SHEETS[name];
    const cur = sh.getRange(1, 1, 1, h.length).getValues()[0].map(String);
    if (cur.join('|') !== h.join('|')) makeSheet_(ss, name);
  });
  props.setProperty('SCHEMA_VER', SCHEMA_VER);
}

function readTable_(name) {
  if (_mem[name]) return _mem[name].map(r => Object.assign({}, r));
  const h = SHEETS[name];
  const sh = sheet_(name);
  const lr = sh.getLastRow();
  let rows = [];
  if (lr >= 2) {
    rows = sh.getRange(2, 1, lr - 1, h.length).getValues()
      .filter(r => r.some(v => v !== '' && v !== null))
      .map(r => { const o = {}; h.forEach((k, i) => { o[k] = norm_(r[i]); }); return o; });
  }
  _mem[name] = rows;
  return rows.map(r => Object.assign({}, r));
}

function writeTable_(name, rows) {
  const h = SHEETS[name];
  const sh = sheet_(name);
  const lr = sh.getLastRow();
  if (lr >= 2) sh.getRange(2, 1, lr - 1, h.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, h.length).setValues(rows.map(o => h.map(k => cell_(o[k]))));
  _mem[name] = rows.map(r => Object.assign({}, r));
}

function appendRows_(name, rows) {
  if (!rows.length) return;
  const h = SHEETS[name];
  const sh = sheet_(name);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, h.length).setValues(rows.map(o => h.map(k => cell_(o[k]))));
  delete _mem[name];
}

function cell_(v) { return v === null || v === undefined ? '' : String(v); }

function norm_(v) {
  if (v instanceof Date) {
    const hasTime = v.getHours() || v.getMinutes();
    return Utilities.formatDate(v, TZ, hasTime ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd');
  }
  if (v === true) return 'TRUE';
  if (v === false) return 'FALSE';
  return v === null || v === undefined ? '' : String(v);
}

function bool_(v, def) {
  if (v === '' || v === undefined || v === null) return !!def;
  return v === true || String(v).toUpperCase() === 'TRUE' || v === '1' || String(v).toUpperCase() === 'YA';
}

function activePeriode_() {
  const s = readSettings_();
  const per = readTable_('Periode');
  return per.find(p => p.id_periode === s.id_periode_aktif) || per.find(p => bool_(p.aktif)) || per[0];
}

function withLock_(fn, ms) {
  const lock = LockService.getScriptLock();
  lock.waitLock(ms || 20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function invalidate_() {
  cacheRemoveBig_('boot');
  CacheService.getScriptCache().removeAll(['sesiAktif', 'dash']);
}

/** Cache untuk data > 100KB: dipecah per 90KB. */
function cachePutBig_(key, obj, ttl) {
  const cache = CacheService.getScriptCache();
  const s = JSON.stringify(obj);
  const size = 90000;
  const n = Math.ceil(s.length / size);
  if (n > 50) return;
  const map = {};
  for (let i = 0; i < n; i++) map[key + '_' + i] = s.substr(i * size, size);
  map[key + '_n'] = String(n);
  cache.putAll(map, ttl || 600);
}

function cacheGetBig_(key) {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get(key + '_n') || 0);
  if (!n) return null;
  const keys = [];
  for (let i = 0; i < n; i++) keys.push(key + '_' + i);
  const got = cache.getAll(keys);
  let s = '';
  for (let i = 0; i < n; i++) { if (got[keys[i]] == null) return null; s += got[keys[i]]; }
  try { return JSON.parse(s); } catch (e) { return null; }
}

function cacheRemoveBig_(key) {
  const keys = [key + '_n'];
  for (let i = 0; i < 50; i++) keys.push(key + '_' + i);
  CacheService.getScriptCache().removeAll(keys);
}

function cacheRemovePrefix_(prefix) {
  // CacheService tidak bisa list key; sesiInfo dibersihkan per sesi
  readTable_('Sesi').forEach(s => CacheService.getScriptCache().remove('sesiInfo_' + s.id_sesi));
}

// ============================================================
//  FONT JUDUL (mis. Renfrew untuk nama sekolah)
// ============================================================

/** d: {base64, nama_file, nama_font, mime} — base64 kosong = hapus font. */
function apiUploadFont_(d) {
  const s = readSettings_();
  if (s.font_judul_id) { try { DriveApp.getFileById(s.font_judul_id).setTrashed(true); } catch (e) {} }
  if (!d.base64) {
    apiSaveSettings_({ font_judul_id: '', font_judul_nama: '', font_judul_ver: '', font_judul_mime: '' });
    return ok_({}, 'Font dihapus. Judul kembali memakai font bawaan.');
  }
  const bytes = Utilities.base64Decode(d.base64);
  if (bytes.length > 1.5 * 1024 * 1024) return { success: false, message: 'File font lebih dari 1,5 MB.' };
  const folder = subFolder_(CONFIG.ROOT_FOLDER_ID, ['Font']);
  const file = folder.createFile(Utilities.newBlob(bytes, d.mime || 'application/octet-stream', d.nama_file || 'font'));
  const ver = String(Date.now());
  apiSaveSettings_({ font_judul_id: file.getId(), font_judul_nama: String(d.nama_font || 'Font Judul').slice(0, 60), font_judul_ver: ver, font_judul_mime: d.mime || '' });
  return ok_({ font_judul_nama: String(d.nama_font || 'Font Judul').slice(0, 60), font_judul_ver: ver }, 'Font tersimpan.');
}

/** Publik: isi font (base64) untuk dipasang di semua halaman. Disimpan di cache 6 jam. */
function apiFontJudul_() {
  const s = settingsFull_();
  if (!s.font_judul_id) return ok_(null);
  const key = 'font_' + s.font_judul_ver;
  let data = cacheGetBig_(key);
  if (!data) {
    const blob = DriveApp.getFileById(s.font_judul_id).getBlob();
    data = { nama: s.font_judul_nama, ver: s.font_judul_ver, mime: s.font_judul_mime || blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
    cachePutBig_(key, data, 21600);
  }
  return ok_(data);
}

function subFolder_(parentId, names) {
  let folder = DriveApp.getFolderById(parentId);
  names.forEach(n => {
    const name = String(n || '-').replace(/[\\/]/g, '-').slice(0, 90);
    const it = folder.getFoldersByName(name);
    folder = it.hasNext() ? it.next() : folder.createFolder(name);
  });
  return folder;
}

function genId_(prefix) {
  return prefix + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
}

function genToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 28);
}

function now_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }

function ok_(data, message) { return { success: true, data: data, message: message || '' }; }

function fail_(err) {
  const msg = String(err && err.message || err);
  const busy = /lock|too many|timed out|Service invoked/i.test(msg);
  return { success: false, code: busy ? 'BUSY' : 'ERR', message: busy ? 'Server sedang sibuk, mencoba lagi…' : msg };
}

function buildResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// ============================================================
//  SETUP — Jalankan SEKALI saat pertama install
// ============================================================

function setupAppEnvironment() {
  const props = PropertiesService.getScriptProperties();
  let ss = null;
  const existing = props.getProperty('SPREADSHEET_ID');
  if (existing) { try { ss = SpreadsheetApp.openById(existing); } catch (e) { ss = null; } }

  if (ss) {
    Logger.log('ℹ️ Setup sudah pernah dijalankan. Hanya memeriksa kelengkapan sheet…');
  } else {
    Logger.log('🚀 Memulai setup ' + APP_NAME + '…');
    const root = DriveApp.createFolder('📁 ' + APP_NAME);
    const materi = root.createFolder('📂 Materi');
    const tugas = root.createFolder('📂 Tugas');
    ss = SpreadsheetApp.create('🗃️ DB_NilaiLabkomku');
    DriveApp.getFileById(ss.getId()).moveTo(root);
    props.setProperties({ SPREADSHEET_ID: ss.getId(), ROOT_FOLDER_ID: root.getId(), MATERI_FOLDER: materi.getId(), TUGAS_FOLDER: tugas.getId() });
    _ss = ss;
  }
  _ss = ss;
  ss.setSpreadsheetTimeZone(TZ);

  // Buat semua sheet + header + format teks
  Object.keys(SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const h = SHEETS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#1E7A46').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat('@');
  });
  const def = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
  if (def && ss.getSheets().length > 1) ss.deleteSheet(def);

  // Seed data awal (hanya jika kosong)
  if (!readTable_('Users').length) writeTable_('Users', [{ username: 'guru', password: '1234', nama: 'Guru TIK', peran: 'GURU', aktif: 'TRUE' }]);

  if (!readTable_('TahunAjaran').length) writeTable_('TahunAjaran', [{ id_ta: 'TA-2026', label: '2026/2027', aktif: 'TRUE' }]);

  if (!readTable_('Periode').length) writeTable_('Periode', [
    { id_periode: 'PER-2026-1-STS', id_ta: 'TA-2026', semester: 'Ganjil', jenis: 'STS', label: 'STS Ganjil 2026/2027', ada_nr: 'FALSE', tgl_ttd: '', aktif: 'FALSE' },
    { id_periode: 'PER-2026-1-SAS', id_ta: 'TA-2026', semester: 'Ganjil', jenis: 'SAS', label: 'SAS Ganjil 2026/2027', ada_nr: 'TRUE', tgl_ttd: '', aktif: 'TRUE' },
    { id_periode: 'PER-2026-2-STS', id_ta: 'TA-2026', semester: 'Genap', jenis: 'STS', label: 'STS Genap 2026/2027', ada_nr: 'FALSE', tgl_ttd: '', aktif: 'FALSE' },
    { id_periode: 'PER-2026-2-SAS', id_ta: 'TA-2026', semester: 'Genap', jenis: 'SAS', label: 'SAS Genap 2026/2027', ada_nr: 'TRUE', tgl_ttd: '', aktif: 'FALSE' }
  ]);

  if (!readTable_('Kelas').length) {
    const rombel = { 4: ['ABU DZAR', "JA'FAR", 'KHALID', 'UBAY'], 5: ['ABBAS', 'HAMZAH', 'MUADZ', 'ZAID'], 6: ['ABDULLAH', 'AMRU', "MUSH'AB", 'SALMAN'] };
    const rows = [];
    Object.keys(rombel).forEach(lv => rombel[lv].forEach(r => {
      const title = r.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
      rows.push({ id_kelas: 'K' + lv + '-' + r.replace(/[^A-Z]/g, ''), level: lv, rombel: r, nama_kelas: lv + ' ' + title, nama_walas: '', token_walas: genToken_(), aktif: 'TRUE' });
    }));
    writeTable_('Kelas', rows);
  }

  if (!readTable_('Pengaturan').length) writeTable_('Pengaturan', [
    { key: 'nama_aplikasi', value: APP_NAME },
    { key: 'nama_sekolah', value: 'SDIT AL-MULTAZAM' },
    { key: 'kota_ttd', value: 'Kuningan' },
    { key: 'nama_guru', value: 'Guru TIK' },
    { key: 'nip_guru', value: '' },
    { key: 'nama_kepsek', value: '' },
    { key: 'nip_kepsek', value: '' },
    { key: 'mata_pelajaran', value: 'TIK' },
    { key: 'logo', value: '' },
    { key: 'foto_guru', value: '' },
    { key: 'id_ta_aktif', value: 'TA-2026' },
    { key: 'id_periode_aktif', value: 'PER-2026-1-SAS' },
    { key: 'kredit', value: 'Dirancang oleh @haryhidayat' }
  ]);

  invalidate_();
  Logger.log('');
  Logger.log('✅ Setup selesai!');
  Logger.log('   Spreadsheet : ' + ss.getUrl());
  Logger.log('   Folder Drive: https://drive.google.com/drive/folders/' + props.getProperty('ROOT_FOLDER_ID'));
  Logger.log('   Login awal  : username "guru", sandi "1234"');
  Logger.log('👉 Lanjut: Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone)');
}

/** Opsional: hapus semua cache (jalankan bila data di Sheet diedit manual). */
function bersihkanCache() {
  invalidate_();
  cacheRemoveBig_('nilaiVisible');
  readTable_('Sesi').forEach(s => CacheService.getScriptCache().removeAll(['sesiInfo_' + s.id_sesi, 'login_' + s.id_sesi, 'kumpul_' + s.id_sesi]));
  Logger.log('✅ Cache dibersihkan.');
}
