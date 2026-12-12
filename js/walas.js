/* ============================================================
 *  HALAMAN WALI KELAS — lihat, blok & salin, unduh, konfirmasi terima
 * ============================================================ */
const W = { token: new URLSearchParams(location.search).get('t') || '', data: null, pilih: null, grid: null };

document.addEventListener('DOMContentLoaded', () => {
  if (!W.token) return fatal('Link tidak lengkap. Minta link wali kelas ke Guru TIK.');
  swr('walas:' + W.token, async () => (await Api.call('walas', { token: W.token }, { public: true, retries: 3 })).data, d => { W.data = d; render(); })
    .catch(err => fatal(err.message));
});

function fatal(msg) {
  $('#w-main').innerHTML = `<div class="card empty-state">${icon('alert', 40)}<h2>Tidak dapat membuka</h2><p class="muted">${esc(msg)}</p></div>`;
}

function render() {
  const d = W.data, s = d.settings, k = d.kelas;
  if (s.logo) $('#w-logo').innerHTML = `<img src="${s.logo}" alt="Logo sekolah">`;
  $('#w-school').textContent = s.nama_sekolah || '';
  FontJudul.pasang(s);
  $('#w-kelas').textContent = 'Kelas ' + k.nama_kelas;
  $('#w-walas').textContent = 'Wali Kelas: ' + (k.nama_walas || '—');
  $('#credit').textContent = s.kredit || APP.KREDIT;
  document.title = `Nilai ${s.mata_pelajaran || 'TIK'} · ${k.nama_kelas}`;
  if (!d.kiriman.length) {
    $('#w-main').innerHTML = `<div class="card empty-state">${icon('inbox', 40)}<h2>Belum ada nilai</h2><p class="muted">Guru ${esc(s.mata_pelajaran || 'TIK')} belum mengirim nilai untuk kelas ini. Halaman ini menampilkan nilai tahun ajaran berjalan setelah dikirim.</p></div>`;
    return;
  }
  if (!W.pilih || !d.kiriman.find(x => x.id_periode === W.pilih)) W.pilih = d.kiriman[0].id_periode;
  const kr = d.kiriman.find(x => x.id_periode === W.pilih);
  const hasil = expandSnapshot(kr.data);
  const info = {
    sekolah: s.nama_sekolah, semester: kr.semester, ta: kr.tahun_ajaran, mapel: s.mata_pelajaran, kelas: k.nama_kelas, walas: kr.data.walas || k.nama_walas,
    kota: s.kota_ttd, tanggal: kr.tgl_ttd ? fmtTgl(kr.tgl_ttd) : fmtTgl(String(kr.waktu_kirim).slice(0, 10)), kepsek: s.nama_kepsek, guru: s.nama_guru, nipKepsek: s.nip_kepsek, nipGuru: s.nip_guru
  };
  const diterima = kr.status === 'DITERIMA';
  const spec = raporGridSpec(hasil);

  $('#w-main').innerHTML = `
    <div class="w-bar card no-print">
      <div class="seg" role="tablist">${d.kiriman.map(x => `<button class="seg-btn ${x.id_periode === W.pilih ? 'active' : ''}" data-per="${x.id_periode}">${esc(x.label || x.id_periode)}</button>`).join('')}</div>
      <span class="grow"></span>
      <span class="muted small">Versi ${esc(kr.versi)} · dikirim ${esc(String(kr.waktu_kirim).slice(0, 16))}</span>
      ${diterima ? `<span class="badge b-ok big">${icon('check', 16)}Sudah diterima ${esc(String(kr.waktu_terima).slice(0, 16))}</span>`
                 : `<button class="btn btn-primary" id="w-terima">${icon('check', 18)}<span>Nilai sudah saya terima</span></button>`}
    </div>
    <div class="w-tools card no-print">
      <div class="btn-row">
        <button class="btn btn-soft btn-sm" id="w-copy-all">${icon('copy', 16)}<span>Salin semua</span></button>
        <button class="btn btn-ghost btn-sm" id="w-copy-nilai" data-tip="Tanpa judul, tanpa NR — langsung tempel ke aplikasi rapor">${icon('copy', 16)}<span>Salin nilai (${esc(areaNilai(spec).label)})</span></button>
        <button class="btn btn-ghost btn-sm" id="w-xls">${icon('download', 16)}<span>Unduh Excel</span></button>
        <button class="btn btn-ghost btn-sm" id="w-pdf">${icon('file', 16)}<span>Unduh PDF</span></button>
        <button class="btn btn-ghost btn-sm" id="w-print">${icon('printer', 16)}<span>Cetak</span></button>
      </div>
      <p class="hint">${icon('info', 16)}<span>Perlu sebagian saja? Blok sel di tabel (klik lalu seret), lalu <b>klik kanan → Salin</b> atau <kbd>Ctrl</kbd>+<kbd>C</kbd>.</span></p>
    </div>
    <article class="paper card">
      <header class="paper-kop">
        ${s.logo ? `<img src="${s.logo}" alt="" class="paper-logo">` : ''}
        <div><h1>DAFTAR NILAI RAPOR</h1><h2>${esc(s.nama_sekolah || '')}</h2><h3>SEMESTER ${esc(String(kr.semester || '').toUpperCase())} TAHUN AJARAN ${esc(kr.tahun_ajaran || '')}</h3></div>
      </header>
      <table class="paper-meta"><tr><td>Mata Pelajaran</td><td>: ${esc(s.mata_pelajaran || '')}</td></tr><tr><td>Kelas</td><td>: ${esc(k.nama_kelas)}</td></tr><tr><td>Wali Kelas</td><td>: ${esc(info.walas || '')}</td></tr></table>
      <div id="w-grid"></div>
      <div class="paper-ttd">
        <div><p>Mengetahui</p><p>Kepala Sekolah</p><div class="ttd-space"></div><p class="ttd-name">${esc(s.nama_kepsek || '…………………………')}</p>${s.nip_kepsek ? `<p>NIP. ${esc(s.nip_kepsek)}</p>` : ''}</div>
        <div><p>${esc(info.kota || '')}, ${esc(info.tanggal)}</p><p>Guru Bidang Studi</p><div class="ttd-space">${ttdGuruImg(s)}</div><p class="ttd-name">${esc(s.nama_guru || '')}</p>${s.nip_guru ? `<p>NIP. ${esc(s.nip_guru)}</p>` : ''}</div>
      </div>
    </article>`;

  W.grid = new Grid($('#w-grid'), { columns: spec.cols, groups: spec.groups, data: spec.data, footer: spec.footer, readOnly: true, rowNumbers: false });

  $$('[data-per]').forEach(b => b.onclick = () => { W.pilih = b.dataset.per; render(); });
  $('#w-copy-all').onclick = async () => {
    const head = spec.cols.map(c => c.title);
    const rows = spec.data.map(r => spec.cols.map(c => r[c.key] ?? ''));
    await copyText(toTSV([head, ...rows])); toast('Seluruh tabel tersalin');
  };
  $('#w-copy-nilai').onclick = async () => {
    const a = areaNilai(spec);
    await copyText(toTSV(spec.data.map(r => a.cols.map(c => r[c.key] ?? ''))));
    // tandai area yang disalin di tabel
    const i1 = spec.cols.indexOf(a.cols[0]), i2 = spec.cols.indexOf(a.cols[a.cols.length - 1]);
    if (i1 >= 0 && spec.data.length) { W.grid.anchor = { r: 0, c: i1 }; W.grid.focus = { r: spec.data.length - 1, c: i2 }; W.grid._paintSel(); }
    toast(`Nilai ${a.label} tersalin (${spec.data.length} siswa, tanpa judul)`);
  };
  $('#w-xls').onclick = () => { const x = raporAOA(hasil, info); exportXlsx(`Daftar Nilai ${s.mata_pelajaran || 'TIK'} ${k.nama_kelas} ${kr.label || ''}`, [{ name: k.nama_kelas, ...x }]); };
  $('#w-print').onclick = () => window.print();
  $('#w-pdf').onclick = () => unduhPdf($('.paper'), `Daftar Nilai ${s.mata_pelajaran || 'TIK'} ${k.nama_kelas} ${kr.label || ''}`.trim());
  const t = $('#w-terima');
  t && (t.onclick = () => withBusy(t, async () => {
    try {
      const r = await Api.call('terimaNilai', { token: W.token, id_kirim: kr.id_kirim }, { public: true, retries: 2 });
      kr.status = r.data.status; kr.waktu_terima = r.data.waktu_terima; Store.set('walas:' + W.token, W.data);
      toast('Terima kasih! Konfirmasi sudah tercatat.'); render();
    } catch (err) { toast(err.message, 'error'); }
  }));
}

/** Kolom nilai Materi 1 … ASAS (tanpa NR). */
function areaNilai(spec) {
  const cols = spec.cols.filter(c => /^v\d+$/.test(c.key));
  const label = cols.length ? cols[0].title + (cols.length > 1 ? ' – ' + cols[cols.length - 1].title : '') : 'nilai';
  return { cols, label };
}
