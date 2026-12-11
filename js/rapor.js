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

  // Ringkasan (Jumlah, Rata-rata, Tertinggi, Terendah)
  const ncol = kolom.length + (adaNR ? 1 : 0);
  const colVals = i => rows.map(r => i < kolom.length ? r.vals[i] : r.nr).filter(v => v !== null);
  const summary = { jumlah: [], rata: [], max: [], min: [] };
  for (let i = 0; i < ncol; i++) {
    const v = colVals(i);
    const sum = v.reduce((a, b) => a + b, 0);
    summary.jumlah.push(v.length ? sum : null);
    summary.rata.push(v.length ? Math.round(sum / v.length) : null);
    summary.max.push(v.length ? Math.max(...v) : null);
    summary.min.push(v.length ? Math.min(...v) : null);
  }
  return {
    adaNR,
    kolom: kolom.map(k => ({ label: k.label_kolom, tipe: k.tipe })),
    rows, summary
  };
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
