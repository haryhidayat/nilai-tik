/* ============================================================
 *  PERHITUNGAN DAFTAR NILAI RAPOR
 *  - Kolom Materi 1..n (fleksibel), ASTS, ASAS
 *  - NR: Rata-rata (default) atau Bobot
 *  - Periode STS: tanpa ASAS & tanpa NR
 * ============================================================ */

/**
 * @param {Object} p
 *  periode   : objek periode {jenis, ada_nr}
 *  kelasId   : id kelas
 *  siswa     : daftar siswa kelas (sudah diurutkan)
 *  penilaian : semua penilaian
 *  nilaiMap  : { 'id_penilaian|id_siswa': nilai }
 *  kolom     : susunan rapor (urut) [{label_kolom, tipe, sumber_penilaian, metode_gabung}]
 *  rumus     : {metode, bobot_materi, bobot_asts, bobot_asas}
 */
function hitungRapor(p) {
  const adaNR = isTrue(p.periode && p.periode.ada_nr);
  const kolom = (p.kolom || []).filter(k => adaNR || k.tipe !== 'ASAS');
  const penById = {};
  p.penilaian.forEach(x => { penById[x.id_penilaian] = x; });
  const rumus = p.rumus || { metode: 'RATA2' };

  const rows = p.siswa.map((s, i) => {
    const vals = kolom.map(k => {
      const src = String(k.sumber_penilaian || '').split(',').filter(Boolean)
        .map(id => penById[id]).filter(x => x && (!x.id_kelas || x.id_kelas === p.kelasId));
      const got = src.map(x => ({ v: num(p.nilaiMap[x.id_penilaian + '|' + s.id_siswa]), t: x.tanggal || '' })).filter(x => x.v !== null);
      if (!got.length) return null;
      let v;
      if (k.metode_gabung === 'MAKS') v = Math.max(...got.map(x => x.v));
      else if (k.metode_gabung === 'TERAKHIR') v = got.sort((a, b) => String(a.t).localeCompare(String(b.t))).pop().v;
      else v = got.reduce((a, x) => a + x.v, 0) / got.length;
      return Math.round(v);
    });
    let nr = null;
    if (adaNR) nr = hitungNR(kolom, vals, rumus);
    return { no: i + 1, id_siswa: s.id_siswa, nis: s.nis, nisn: s.nisn, nama: s.nama, jk: s.jk, vals, nr };
  });

  return {
    adaNR, rumus,
    kolom: kolom.map(k => ({ label: k.label_kolom, tipe: k.tipe })),
    rows, summary: ringkasanRapor(rows, kolom.length, adaNR)
  };
}

/** Ringkasan (Jumlah, Rata-rata, Tertinggi, Terendah) per kolom + NR. */
function ringkasanRapor(rows, nkolom, adaNR) {
  const ncol = nkolom + (adaNR ? 1 : 0);
  const colVals = i => rows.map(r => i < nkolom ? r.vals[i] : r.nr).filter(v => v !== null && v !== undefined);
  const summary = { jumlah: [], rata: [], max: [], min: [] };
  for (let i = 0; i < ncol; i++) {
    const v = colVals(i);
    const sum = v.reduce((a, b) => a + b, 0);
    summary.jumlah.push(v.length ? sum : null);
    summary.rata.push(v.length ? Math.round(sum / v.length) : null);
    summary.max.push(v.length ? Math.max(...v) : null);
    summary.min.push(v.length ? Math.min(...v) : null);
  }
  return summary;
}

/* ============================================================
 *  NORMALISASI (katrol) — nilai tidak pernah diturunkan
 *  metode: NONE | SKALA (katrol proporsional) | BAWAH (naikkan ke KKTP) | GESER (geser rata-rata)
 *  lingkup: LEVEL (semua kelas satu level bersama) | KELAS (tiap kelas sendiri)
 *  ke: NR (hanya NR) | SEMUA (tiap kolom, NR dihitung ulang)
 * ============================================================ */
const NORMA_DEFAULT = { metode: 'NONE', kktp: '75', atas: '', rata: '80', lingkup: 'LEVEL', ke: 'NR' };
const NORMA_METODE = {
  NONE: 'Tanpa normalisasi',
  SKALA: 'Katrol proporsional',
  BAWAH: 'Naikkan ke KKTP',
  GESER: 'Geser rata-rata'
};

function normNilai(v, st, cfg) {
  if (v === null || v === undefined || !st) return v;
  const kk = num(cfg.kktp) ?? 75;
  let nv = v;
  if (cfg.metode === 'BAWAH') nv = Math.max(v, kk);
  else if (cfg.metode === 'SKALA') {
    if (st.min >= kk) return v;                       // semua sudah tuntas → tidak diubah
    const tmax = Math.max(num(cfg.atas) ?? st.max, kk);
    nv = st.max === st.min ? kk : kk + (v - st.min) / (st.max - st.min) * (tmax - kk);
  } else if (cfg.metode === 'GESER') nv = v + Math.max(0, (num(cfg.rata) ?? 80) - st.mean);
  return Math.min(100, Math.round(Math.max(v, nv)));
}

/** Terapkan normalisasi ke beberapa hasil hitungRapor (satu lingkup). Nilai asli disimpan di vals_asli / nr_asli. */
function terapkanNorma(list, cfg) {
  list.forEach(h => h.rows.forEach(r => { r.vals_asli = r.vals.slice(); r.nr_asli = r.nr; }));
  if (!cfg || cfg.metode === 'NONE' || !list.length) return list;
  const stat = get => {
    const v = []; list.forEach(h => h.rows.forEach(r => { const x = get(r); if (x !== null && x !== undefined) v.push(x); }));
    return v.length ? { min: Math.min(...v), max: Math.max(...v), mean: v.reduce((a, b) => a + b, 0) / v.length } : null;
  };
  const h0 = list[0], nk = h0.kolom.length;
  if (cfg.ke === 'SEMUA' || !h0.adaNR) {
    for (let i = 0; i < nk; i++) {
      const st = stat(r => r.vals_asli[i]);
      list.forEach(h => h.rows.forEach(r => { r.vals[i] = normNilai(r.vals_asli[i], st, cfg); }));
    }
    if (h0.adaNR) list.forEach(h => h.rows.forEach(r => { r.nr = hitungNR(h.kolom, r.vals, h.rumus || {}); if (r.nr !== null && r.nr_asli !== null) r.nr = Math.max(r.nr, r.nr_asli); }));
  } else {
    const st = stat(r => r.nr_asli);
    list.forEach(h => h.rows.forEach(r => { r.nr = normNilai(r.nr_asli, st, cfg); }));
  }
  list.forEach(h => { h.summary = ringkasanRapor(h.rows, nk, h.adaNR); h.norma = Object.assign({}, cfg); });
  return list;
}

/** Nilai akhir satu siswa: NR, atau rata-rata kolom bila periode STS. */
function nilaiAkhir(r, asli) {
  const nr = asli ? r.nr_asli : r.nr;
  if (nr !== null && nr !== undefined) return nr;
  const v = (asli ? r.vals_asli || r.vals : r.vals).filter(x => x !== null && x !== undefined);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

/**
 * Cek kelayakan nilai seorang siswa.
 * ctx: {kktp, mean, sd (nilai akhir asli kelas), hadir: {pct, A, n} | null}
 * → {lvl: 0 wajar | 1 periksa | 2 perlu tindakan, alasan: [..]}
 */
function cekKelayakan(r, h, ctx) {
  const merah = [], kuning = [];
  const kk = ctx.kktp;
  const asli = r.vals_asli || r.vals;
  const kosong = h.kolom.filter((k, i) => asli[i] === null || asli[i] === undefined).map(k => k.label);
  if (kosong.length) merah.push('Nilai kosong: ' + kosong.join(', '));
  const akhir = nilaiAkhir(r), akhirAsli = nilaiAkhir(r, true);
  if (akhir !== null && akhir < kk) merah.push(`Belum tuntas (${akhir} < KKTP ${kk})`);
  if (akhir !== null && akhirAsli !== null && akhir - akhirAsli >= 10) kuning.push(`Dikatrol cukup banyak (+${akhir - akhirAsli}, asli ${akhirAsli})`);
  const ada = asli.filter(x => x !== null && x !== undefined);
  if (ada.length >= 2 && Math.max(...ada) - Math.min(...ada) >= 30) kuning.push(`Nilai antar-kolom berbeda jauh (${Math.min(...ada)}–${Math.max(...ada)}), cek salah input`);
  const iAsas = h.kolom.findIndex(k => k.tipe === 'ASAS');
  const materi = h.kolom.map((k, i) => k.tipe === 'MATERI' ? asli[i] : null).filter(x => x !== null && x !== undefined);
  if (iAsas >= 0 && asli[iAsas] !== null && asli[iAsas] !== undefined && materi.length) {
    const m = Math.round(materi.reduce((a, b) => a + b, 0) / materi.length);
    if (Math.abs(asli[iAsas] - m) >= 25) kuning.push(`ASAS ${asli[iAsas]} jauh dari rata-rata harian ${m}`);
  }
  if (akhirAsli !== null && ctx.sd > 0 && (akhirAsli - ctx.mean) / ctx.sd <= -2) kuning.push(`Jauh di bawah rata-rata kelas (${Math.round(ctx.mean)})`);
  const hd = ctx.hadir;
  if (hd && hd.n >= 4) {
    if (hd.pct < 75) kuning.push(`Kehadiran rendah (${hd.pct}%)`);
    if (hd.A >= 3) kuning.push(`Alpa ${hd.A} kali`);
    if (akhir !== null && akhir >= 90 && hd.pct < 75) kuning.push('Nilai tinggi tetapi jarang hadir');
  }
  return { lvl: merah.length ? 2 : kuning.length ? 1 : 0, alasan: merah.concat(kuning) };
}

function hitungNR(kolom, vals, rumus) {
  const present = vals.map((v, i) => ({ v, t: kolom[i].tipe })).filter(x => x.v !== null);
  if (!present.length) return null;
  if (rumus.metode === 'BOBOT') {
    const part = t => { const a = present.filter(x => x.t === t).map(x => x.v); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
    const items = [[part('MATERI'), num(rumus.bobot_materi) ?? 0], [part('ASTS'), num(rumus.bobot_asts) ?? 0], [part('ASAS'), num(rumus.bobot_asas) ?? 0]]
      .filter(([v, b]) => v !== null && b > 0);
    const tb = items.reduce((s, [, b]) => s + b, 0);
    if (!tb) return null;
    return Math.round(items.reduce((s, [v, b]) => s + v * b, 0) / tb);
  }
  return Math.round(present.reduce((s, x) => s + x.v, 0) / present.length);
}

/** Snapshot yang dikirim ke wali kelas (ringkas). */
function snapshotRapor(hasil) {
  return {
    kolom: hasil.kolom, adaNR: hasil.adaNR,
    rows: hasil.rows.map(r => [r.no, r.nis, r.nisn, r.nama, r.vals, r.nr, r.id_siswa || '']),
    summary: hasil.summary
  };
}
function expandSnapshot(snap) {
  return {
    kolom: snap.kolom, adaNR: snap.adaNR, summary: snap.summary,
    rows: snap.rows.map(r => ({ no: r[0], nis: r[1], nisn: r[2], nama: r[3], vals: r[4], nr: r[5], id_siswa: r[6] || '' }))
  };
}

/** Kolom & header berkelompok untuk Grid format "Daftar Nilai Rapor". */
function raporGridSpec(hasil) {
  const materi = hasil.kolom.filter(k => k.tipe === 'MATERI').length;
  const akhir = hasil.kolom.filter(k => k.tipe !== 'MATERI').length;
  const cols = [
    { key: 'no', title: 'No', width: 44, align: 'center' },
    { key: 'nis', title: 'NIS', width: 90 },
    { key: 'nisn', title: 'NISN', width: 110 },
    { key: 'nama', title: 'Nama Siswa', width: 230 }
  ];
  hasil.kolom.forEach((k, i) => cols.push({ key: 'v' + i, title: k.label, width: 78, align: 'center', cls: 'num' }));
  if (hasil.adaNR) cols.push({ key: 'nr', title: 'NR', width: 64, align: 'center', cls: 'num nr' });
  const groups = [
    { title: 'No', span: 1, merge: true, col: 0 }, { title: 'NIS', span: 1, merge: true, col: 1 },
    { title: 'NISN', span: 1, merge: true, col: 2 }, { title: 'Nama Siswa', span: 1, merge: true, col: 3 }
  ];
  if (materi) groups.push({ title: 'Asesmen Sumatif Lingkup Materi', span: materi });
  if (akhir) groups.push({ title: 'Asesmen Sumatif Akhir Semester', span: akhir });
  if (hasil.adaNR) groups.push({ title: 'NR', span: 1, merge: true, col: cols.length - 1 });
  const data = hasil.rows.map(r => {
    const o = { no: r.no, nis: r.nis, nisn: r.nisn, nama: r.nama, nr: r.nr ?? '' };
    r.vals.forEach((v, i) => { o['v' + i] = v ?? ''; });
    return o;
  });
  const footer = () => {
    const lab = [['Jumlah', 'jumlah'], ['Rata-Rata', 'rata'], ['Nilai Tertinggi', 'max'], ['Nilai Terendah', 'min']];
    return lab.map(([t, k]) => [{ v: t, span: 4, align: 'center', cls: 'ft-label' }, ...hasil.summary[k].map(v => ({ v: v ?? '', align: 'center', cls: 'num' }))]);
  };
  return { cols, groups, data, footer };
}

/** Array-of-arrays untuk Excel, lengkap dengan kop & tanda tangan. */
function raporAOA(hasil, info) {
  const materi = hasil.kolom.filter(k => k.tipe === 'MATERI').length;
  const akhir = hasil.kolom.filter(k => k.tipe !== 'MATERI').length;
  const ncol = 4 + hasil.kolom.length + (hasil.adaNR ? 1 : 0);
  const blank = () => Array(ncol).fill('');
  const aoa = [];
  const merges = [];
  const line = (text, r) => { const a = blank(); a[0] = text; aoa.push(a); merges.push({ s: { r, c: 0 }, e: { r, c: ncol - 1 } }); };
  line('DAFTAR NILAI RAPOR', 0);
  line(info.sekolah || '', 1);
  line(`SEMESTER ${String(info.semester || '').toUpperCase()} TAHUN AJARAN ${info.ta || ''}`, 2);
  aoa.push(blank());
  aoa.push(['Mata Pelajaran', '', ': ' + (info.mapel || ''), ...Array(ncol - 3).fill('')]);
  aoa.push(['Kelas', '', ': ' + (info.kelas || ''), ...Array(ncol - 3).fill('')]);
  aoa.push(['Wali Kelas', '', ': ' + (info.walas || ''), ...Array(ncol - 3).fill('')]);
  const h1 = aoa.length;
  const r1 = ['No', 'NIS', 'NISN', 'Nama Siswa'];
  const r2 = ['', '', '', ''];
  if (materi) { r1.push('Asesmen Sumatif Lingkup Materi', ...Array(materi - 1).fill('')); }
  if (akhir) { r1.push('Asesmen Sumatif Akhir Semester', ...Array(akhir - 1).fill('')); }
  hasil.kolom.forEach(k => r2.push(k.label));
  if (hasil.adaNR) { r1.push('NR'); r2.push(''); }
  aoa.push(r1, r2);
  [0, 1, 2, 3].forEach(c => merges.push({ s: { r: h1, c }, e: { r: h1 + 1, c } }));
  if (materi) merges.push({ s: { r: h1, c: 4 }, e: { r: h1, c: 4 + materi - 1 } });
  if (akhir) merges.push({ s: { r: h1, c: 4 + materi }, e: { r: h1, c: 4 + materi + akhir - 1 } });
  if (hasil.adaNR) merges.push({ s: { r: h1, c: ncol - 1 }, e: { r: h1 + 1, c: ncol - 1 } });
  hasil.rows.forEach(r => aoa.push([r.no, r.nis, r.nisn, r.nama, ...r.vals.map(v => v ?? ''), ...(hasil.adaNR ? [r.nr ?? ''] : [])]));
  [['Jumlah', 'jumlah'], ['Rata-Rata', 'rata'], ['Nilai Tertinggi', 'max'], ['Nilai Terendah', 'min']].forEach(([t, k]) => {
    const r = aoa.length;
    aoa.push([t, '', '', '', ...hasil.summary[k].map(v => v ?? '')]);
    merges.push({ s: { r, c: 0 }, e: { r, c: 3 } });
  });
  aoa.push(blank());
  const ttd = (l, r) => { const a = blank(); a[1] = l; a[ncol - 3] = r; aoa.push(a); };
  ttd('Mengetahui', `${info.kota || ''}, ${info.tanggal || ''}`);
  ttd('Kepala Sekolah', 'Guru Bidang Studi');
  aoa.push(blank(), blank(), blank());
  ttd(info.kepsek || '', info.guru || '');
  if (info.nipKepsek || info.nipGuru) ttd(info.nipKepsek ? 'NIP. ' + info.nipKepsek : '', info.nipGuru ? 'NIP. ' + info.nipGuru : '');
  const cols = [{ wch: 5 }, { wch: 11 }, { wch: 12 }, { wch: 30 }, ...hasil.kolom.map(() => ({ wch: 10 })), ...(hasil.adaNR ? [{ wch: 8 }] : [])];

  // ===== Gaya Excel: kop, header hijau, border tabel =====
  const nData = hasil.rows.length;
  const dataEnd = h1 + 2 + nData;          // baris pertama setelah data siswa
  const sumEnd = dataEnd + 4;              // baris pertama setelah Jumlah..Terendah
  const ttdName = aoa.length - ((info.nipKepsek || info.nipGuru) ? 2 : 1);
  const F = (o = {}) => ({ name: 'Calibri', sz: 12, color: { rgb: '000000' }, ...o });
  const thin = { style: 'thin', color: { rgb: '000000' } };
  const border = { top: thin, bottom: thin, left: thin, right: thin };
  const center = { horizontal: 'center', vertical: 'center', wrapText: true };
  const style = (r, c) => {
    if (r === 0) return { font: F({ bold: true }), alignment: center };
    if (r === 1) return { font: { name: (typeof FontJudul !== 'undefined' && FontJudul.nama) || 'Renfrew', sz: 26, bold: true, color: { rgb: '000000' } }, alignment: center };
    if (r === 2) return { font: F({ bold: true }), alignment: center };
    if (r >= h1 && r < h1 + 2) return { font: F({ bold: true }), fill: { patternType: 'solid', fgColor: { rgb: '00B050' } }, alignment: center, border };
    if (r >= h1 + 2 && r < dataEnd) return { font: F(), border, alignment: c === 3 ? { vertical: 'center' } : (c === 1 || c === 2) ? { horizontal: 'left', vertical: 'center' } : { horizontal: 'center', vertical: 'center' } };
    if (r >= dataEnd && r < sumEnd) return { font: F({ bold: c < 4 }), border, alignment: c < 4 ? { vertical: 'center' } : { horizontal: 'center', vertical: 'center' } };
    if (r === ttdName) return { font: F({ bold: true, underline: true }) };
    return { font: F() };
  };
  const rows = aoa.map((_, r) => ({ hpt: r === 1 ? 36 : r === h1 ? 33 : r === h1 + 1 ? 20 : 17 }));
  const margins = { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 };
  return { aoa, merges, cols, rows, margins, style, textCols: [1, 2] };
}
