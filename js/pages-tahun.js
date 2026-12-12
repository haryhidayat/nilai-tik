/* ============================================================
 *  LINTAS TAHUN AJARAN
 *  - Kenaikan Kelas (per kelas / per anak) + Mulai Tahun Ajaran Baru
 *  - Arsip Rapor (per tahun ajaran, geser antar kelas)
 *  - Perkembangan Siswa (grafik nilai per semester)
 * ============================================================ */

function taList() { return (D.b.tahunAjaran || []).slice().sort((a, b) => String(a.label).localeCompare(String(b.label))); }
function namaKelas(id) { return (D.kelasById(id) || {}).nama_kelas || id || '—'; }
function urutPeriode(a, b) {
  return String(D.ta(a.id_ta).label).localeCompare(String(D.ta(b.id_ta).label)) ||
    (a.semester === b.semester ? 0 : a.semester === 'Ganjil' ? -1 : 1) || (a.jenis === b.jenis ? 0 : a.jenis === 'STS' ? -1 : 1);
}

/* ---------- Mulai Tahun Ajaran Baru ---------- */
function mulaiTAModal() {
  const list = taList();
  const last = list[list.length - 1] || {};
  const m = String(last.label || '').match(/(\d{4})\D+(\d{4})/);
  const y = m ? +m[2] : new Date().getFullYear();
  const def = `${y}/${y + 1}`;
  modal({
    title: 'Mulai Tahun Ajaran Baru',
    body: `<label class="field"><span>Tahun ajaran baru</span><input class="input" id="ta-label" value="${def}" placeholder="2027/2028" inputmode="numeric"></label>
      <p class="muted small">Dibuat otomatis 4 periode: <b>STS Ganjil, SAS Ganjil, STS Genap, SAS Genap</b>. Periode <b>STS Ganjil</b> langsung jadi periode aktif.</p>
      <div class="hint">${icon('info', 16)}<span>Nilai, rapor, dan susunan kelas tahun lalu <b>tetap tersimpan</b> (lihat Arsip Rapor). Link wali kelas tidak berubah, tapi hanya menampilkan nilai tahun ajaran baru.</span></div>`,
    actions: [{ label: 'Batal' }, { label: 'Buat & aktifkan', cls: 'btn-primary', icon: 'check', onClick: btn => withBusy(btn, async () => {
      const label = $('#ta-label').value.trim().replace(/\s+/g, '');
      const mm = label.match(/^(\d{4})\/(\d{4})$/);
      if (!mm || +mm[2] !== +mm[1] + 1) { toast('Format tahun ajaran: 2027/2028', 'error'); return false; }
      if (list.some(t => t.label === label)) { toast('Tahun ajaran ' + label + ' sudah ada', 'error'); return false; }
      let id = 'TA-' + mm[1]; if (list.some(t => t.id_ta === id)) id += '-' + uid('').slice(-4);
      const pers = [['1', 'Ganjil', 'STS'], ['1', 'Ganjil', 'SAS'], ['2', 'Genap', 'STS'], ['2', 'Genap', 'SAS']].map(([n, sem, j]) => ({
        id_periode: `PER-${mm[1]}-${n}-${j}`, id_ta: id, semester: sem, jenis: j, label: `${j} ${sem} ${label}`, ada_nr: j === 'SAS' ? 'TRUE' : 'FALSE', tgl_ttd: '', aktif: 'FALSE'
      }));
      pers[0].aktif = 'TRUE';
      try {
        await Api.call('saveRows', { table: 'TahunAjaran', rows: [{ id_ta: id, label, aktif: 'TRUE' }], deletes: [] });
        await Api.call('saveRows', { table: 'Periode', rows: pers, deletes: [] });
        await Api.call('saveSettings', { id_periode_aktif: pers[0].id_periode, id_ta_aktif: id });
        State.periodeId = pers[0].id_periode; Store.set('periodeId', State.periodeId);
        await refreshBoot();
        toast('Tahun ajaran ' + label + ' aktif. Sekarang atur kelas siswanya.');
        route();
      } catch (err) { toast(err.message, 'error'); return false; }
    }) }]
  });
}

/* ============================================================
 *  KENAIKAN KELAS
 * ============================================================ */
PAGES.naik = {
  title: 'Kenaikan Kelas', sub: 'Pindahkan siswa ke kelas tahun ajaran baru — sekaligus satu kelas, atau atur per anak',
  render(el) {
    const taA = D.taAktif();
    const tas = taList().filter(t => t.id_ta !== taA);
    const head = `<div class="card naik-head">
      <div><p class="muted small">Tahun ajaran aktif</p><h3>${esc(D.ta(taA).label || '—')}</h3></div>
      <span class="grow"></span>
      <button class="btn btn-soft" id="nk-mulai">${icon('plus', 18)}<span>Mulai Tahun Ajaran Baru</span></button>
    </div>`;
    const cara = `<div class="hint">${icon('info', 16)}<span><b>Dua cara:</b> (1) di menu <b>Data Siswa</b>, pilih kelas yang masih kosong lalu tempel daftar dari Excel sekolah — siswa lama dikenali otomatis lewat NISN; atau (2) di halaman ini, pilih kelas asal lalu atur tujuan tiap anak.</span></div>`;
    if (!tas.length) {
      el.innerHTML = head + `<div class="card empty-state">${icon('grad', 40)}<h3>Belum ada tahun ajaran sebelumnya</h3>
        <p class="muted">Saat tahun ajaran baru tiba, klik <b>Mulai Tahun Ajaran Baru</b>. Setelah itu siswa tahun ini bisa dinaikkan ke kelas barunya.</p></div>` + cara;
      $('#nk-mulai').onclick = mulaiTAModal;
      return;
    }
    const riw = D.riwayat();
    let src = Store.get('naikSrc');
    if (!tas.some(t => t.id_ta === src)) src = tas[tas.length - 1].id_ta;
    const kelasSrc = () => Array.from(new Set(riw.filter(r => r.id_ta === src).map(r => r.id_kelas))).map(id => D.kelasById(id)).filter(Boolean).sort(sortKelas);
    let asal = Store.get('naikAsal');
    if (!kelasSrc().some(k => k.id_kelas === asal)) asal = (kelasSrc()[0] || {}).id_kelas;

    const byId = {}; (D.b.siswa || []).forEach(s => { byId[s.id_siswa] = s; });
    const posisiAktif = id => {
      const r = riw.find(x => x.id_ta === taA && x.id_siswa === id);
      if (r) return r.id_kelas;
      const s = byId[id];
      return s && s.aktif === 'FALSE' && s.status ? s.status : '';
    };
    const tujuanOpts = (v, kosong = '— Belum diatur —') => `<option value="">${kosong}</option>` +
      D.levels().map(lv => `<optgroup label="Kelas ${lv}">${D.kelasByLevel(lv).map(k => `<option value="${k.id_kelas}" ${k.id_kelas === v ? 'selected' : ''}>${esc(k.nama_kelas)}</option>`).join('')}</optgroup>`).join('') +
      `<optgroup label="Tidak punya kelas"><option value="LULUS" ${v === 'LULUS' ? 'selected' : ''}>Lulus (Alumni)</option><option value="KELUAR" ${v === 'KELUAR' ? 'selected' : ''}>Keluar / pindah sekolah</option></optgroup>`;

    let rows = [];
    const draw = () => {
      const ka = D.kelasById(asal) || {};
      const lv = num(ka.level);
      const saran = lv >= 6 ? 'LULUS' : ((D.kelasByLevel(String(lv + 1))[0] || {}).id_kelas || '');
      rows = riw.filter(r => r.id_ta === src && r.id_kelas === asal && byId[r.id_siswa])
        .map(r => ({ s: byId[r.id_siswa], no: r.no_absen, awal: posisiAktif(r.id_siswa) }))
        .sort((a, b) => (num(a.no) ?? 999) - (num(b.no) ?? 999) || String(a.s.nama).localeCompare(String(b.s.nama)));
      rows.forEach(r => { r.v = r.awal; });
      el.innerHTML = head + `
        <div class="card">
          <div class="toolbar wrap">
            <label class="field-inline"><span>Dari tahun ajaran</span><select class="input" id="nk-src">${tas.map(t => `<option value="${t.id_ta}" ${t.id_ta === src ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></label>
            <label class="field-inline"><span>Kelas asal</span><select class="input" id="nk-asal">${kelasSrc().map(k => `<option value="${k.id_kelas}" ${k.id_kelas === asal ? 'selected' : ''}>${esc(k.nama_kelas)} (${riw.filter(r => r.id_ta === src && r.id_kelas === k.id_kelas).length})</option>`).join('')}</select></label>
            <span class="arrow-sep" aria-hidden="true">${icon('right', 20)}</span>
            <label class="field-inline"><span>Tujuan</span><select class="input" id="nk-def">${tujuanOpts(saran, '— pilih —')}</select></label>
            <button class="btn btn-ghost btn-sm" id="nk-all">${icon('check', 16)}<span>Terapkan ke semua</span></button>
            <button class="btn btn-ghost btn-sm" id="nk-empty">${icon('check', 16)}<span>Hanya yang belum diatur</span></button>
          </div>
          <div class="chips" id="nk-sum"></div>
          ${rows.length ? `<div class="match-wrap tall"><table class="mini-table naik-table"><thead><tr><th>No</th><th>NISN</th><th>Nama</th><th>JK</th><th>Kelas ${esc(D.ta(src).label)}</th><th>Tujuan ${esc(D.ta(taA).label)}</th></tr></thead>
            <tbody>${rows.map((r, i) => `<tr data-i="${i}"><td>${esc(r.no || i + 1)}</td><td>${esc(r.s.nisn || '—')}</td><td>${esc(r.s.nama)}</td><td>${esc(r.s.jk || '')}</td><td>${esc(ka.nama_kelas || '')}</td>
              <td><select class="input sm" data-i="${i}" aria-label="Tujuan ${esc(r.s.nama)}">${tujuanOpts(r.v)}</select></td></tr>`).join('')}</tbody></table></div>`
            : `<div class="empty-state">${icon('users', 30)}<p>Tidak ada siswa di kelas ini pada ${esc(D.ta(src).label)}.</p></div>`}
          <div class="toolbar end">
            <span class="muted small grow">Nomor duduk dikosongkan untuk siswa yang pindah kelas — atur lagi di Peta Duduk. Siswa lulus/keluar tetap ada di arsip & grafik perkembangan.</span>
            ${saveBtn('nk-go', 'Proses')}
          </div>
        </div>` + cara;
      $('#nk-mulai').onclick = mulaiTAModal;
      $('#nk-src').onchange = e => { src = e.target.value; Store.set('naikSrc', src); asal = (kelasSrc()[0] || {}).id_kelas; draw(); };
      $('#nk-asal').onchange = e => { asal = e.target.value; Store.set('naikAsal', asal); draw(); };
      $$('select[data-i]', el).forEach(sel => sel.onchange = () => { rows[+sel.dataset.i].v = sel.value; mark(); });
      const apply = onlyEmpty => {
        const v = $('#nk-def').value;
        if (!v) return toast('Pilih tujuan dulu', 'info');
        $$('select[data-i]', el).forEach(sel => { const r = rows[+sel.dataset.i]; if (!onlyEmpty || !r.v) { r.v = v; sel.value = v; } });
        mark();
      };
      $('#nk-all').onclick = () => apply(false);
      $('#nk-empty').onclick = () => apply(true);
      $('#nk-go').onclick = e => withBusy(e.currentTarget, proses);
      mark();
    };
    const mark = () => {
      const cnt = {};
      rows.forEach(r => { if (r.v) cnt[r.v] = (cnt[r.v] || 0) + 1; });
      const belum = rows.filter(r => !r.v).length;
      const ubah = rows.filter(r => r.v !== r.awal && r.v).length;
      $('#nk-sum').innerHTML = Object.keys(cnt).map(v => `<span class="badge ${v === 'LULUS' ? 'b-info' : v === 'KELUAR' ? 'b-mute' : 'b-ok'} big">${cnt[v]} → ${esc(v === 'LULUS' ? 'Lulus' : v === 'KELUAR' ? 'Keluar' : namaKelas(v))}</span>`).join('') +
        (belum ? `<span class="badge b-warn big">${belum} belum diatur</span>` : '') + `<span class="muted small">${ubah} perubahan akan disimpan</span>`;
      $$('tr[data-i]', el).forEach(tr => { const r = rows[+tr.dataset.i]; tr.classList.toggle('row-warn', r.v !== r.awal && !!r.v); });
      updateSaveBtn($('#nk-go'), ubah);
    };
    const proses = async () => {
      const ubah = rows.filter(r => r.v && r.v !== r.awal);
      if (!ubah.length) return toast('Tidak ada perubahan', 'info');
      const out = ubah.map(r => r.v === 'LULUS' || r.v === 'KELUAR'
        ? Object.assign({ id_siswa: r.s.id_siswa, aktif: 'FALSE', status: r.v, no_duduk: '' }, r.v === 'KELUAR' ? { tgl_keluar: hariIni(), alasan_keluar: 'Pindah sekolah' } : {})
        : { id_siswa: r.s.id_siswa, id_kelas: r.v, aktif: 'TRUE', status: '', no_duduk: r.v === r.s.id_kelas ? (r.s.no_duduk || '') : '' });
      try {
        await Api.call('saveRows', { table: 'Siswa', rows: out, deletes: [] });
        rows.forEach(r => { r.awal = r.v; });
        await refreshBoot();
        toast(`${out.length} siswa diproses`);
        route();
      } catch (err) { toast(err.message, 'error', 5000); }
    };
    draw();
    return { isDirty: () => rows.some(r => r.v && r.v !== r.awal) };
  }
};

/* ============================================================
 *  ARSIP RAPOR — per tahun ajaran, geser antar kelas
 * ============================================================ */
PAGES.arsip = {
  title: 'Arsip Rapor', sub: 'Daftar Nilai Rapor yang sudah dikirim ke wali kelas — semua tahun ajaran',
  render(el) {
    const s = D.settings();
    const tas = taList();
    let ta = Store.get('arsipTA');
    if (!tas.some(t => t.id_ta === ta)) ta = D.taAktif() || (tas[tas.length - 1] || {}).id_ta;
    const pers = () => D.periode().filter(p => p.id_ta === ta).sort(urutPeriode);
    let per = Store.get('arsipPer');
    if (!pers().some(p => p.id_periode === per)) per = (pers().find(p => p.jenis === 'SAS') || pers()[0] || {}).id_periode;
    let idx = 0, list = null, alive = true, kelasPilih = Store.get('arsipKelas');

    el.innerHTML = `
      <div class="card no-print">
        <div class="toolbar wrap">
          <label class="field-inline"><span>Tahun ajaran</span><select class="input" id="ar-ta">${tas.map(t => `<option value="${t.id_ta}" ${t.id_ta === ta ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></label>
          <div class="seg" role="tablist" id="ar-per"></div>
        </div>
        <div class="kelas-nav" id="ar-nav"></div>
      </div>
      <div id="ar-body">${skeleton(4)}</div>`;

    const paintPer = () => {
      $('#ar-per').innerHTML = pers().map(p => `<button role="tab" class="seg-btn ${p.id_periode === per ? 'active' : ''}" data-per="${p.id_periode}">${esc(p.jenis + ' ' + p.semester)}</button>`).join('');
      $$('[data-per]', el).forEach(b => b.onclick = () => { per = b.dataset.per; Store.set('arsipPer', per); load(); });
    };
    const load = () => {
      paintPer(); list = null; $('#ar-nav').innerHTML = ''; $('#ar-body').innerHTML = skeleton(4);
      if (!per) { $('#ar-body').innerHTML = `<div class="card empty-state">${icon('archive', 36)}<p>Belum ada periode di tahun ajaran ini.</p></div>`; return; }
      const myPer = per;
      swr('arsip:' + myPer, async () => (await Api.call('getArsip', { id_periode: myPer })).data, d => {
        if (!alive || myPer !== per) return;
        list = (d || []).slice().sort((a, b) => sortKelas(D.kelasById(a.id_kelas) || a, D.kelasById(b.id_kelas) || b));
        const i = list.findIndex(x => x.id_kelas === kelasPilih);
        idx = i >= 0 ? i : Math.min(idx, Math.max(0, list.length - 1));
        paint();
      }).catch(err => { $('#ar-body').innerHTML = errorBox(err.message); });
    };
    const go = d => { if (!list || !list.length) return; idx = (idx + d + list.length) % list.length; kelasPilih = list[idx].id_kelas; Store.set('arsipKelas', kelasPilih); paint(); };
    const paint = () => {
      const p = D.periodeById(per) || {};
      const nKelas = D.kelas().length;
      if (!list.length) {
        $('#ar-nav').innerHTML = '';
        $('#ar-body').innerHTML = `<div class="card empty-state">${icon('archive', 36)}<h3>Belum ada rapor terkirim</h3><p class="muted">${esc(p.label || '')}: belum ada kelas yang dikirim ke wali kelas.</p></div>`;
        return;
      }
      const kr = list[idx];
      $('#ar-nav').innerHTML = `
        <button class="btn-icon nav-btn" id="ar-prev" aria-label="Kelas sebelumnya">${icon('left', 22)}</button>
        <select class="input kelas-pick" id="ar-kelas" aria-label="Pilih kelas">${list.map((x, i) => `<option value="${i}" ${i === idx ? 'selected' : ''}>${esc(namaKelas(x.id_kelas))}</option>`).join('')}</select>
        <button class="btn-icon nav-btn" id="ar-next" aria-label="Kelas berikutnya">${icon('right', 22)}</button>
        <span class="muted small">${idx + 1} / ${list.length} kelas terkirim${list.length < nKelas ? ` · ${nKelas - list.length} belum` : ''}</span>
        <span class="grow"></span>
        ${kr.status === 'DITERIMA' ? `<span class="badge b-ok">${icon('check', 14)}Diterima ${esc(String(kr.waktu_terima).slice(0, 16))}</span>` : `<span class="badge b-info">${icon('send', 14)}Terkirim v${esc(kr.versi)}</span>`}
        <button class="btn btn-ghost btn-sm" id="ar-copy">${icon('copy', 16)}<span>Salin</span></button>
        <button class="btn btn-ghost btn-sm" id="ar-xls">${icon('download', 16)}<span>Excel</span></button>
        <button class="btn btn-ghost btn-sm" id="ar-print">${icon('printer', 16)}<span>Cetak</span></button>`;
      const hasil = expandSnapshot(kr.data);
      const walas = kr.data.walas || kr.nama_walas || '';
      const info = {
        sekolah: s.nama_sekolah, semester: p.semester, ta: D.ta(p.id_ta).label, mapel: s.mata_pelajaran, kelas: namaKelas(kr.id_kelas), walas,
        kota: s.kota_ttd, tanggal: p.tgl_ttd ? fmtTgl(p.tgl_ttd) : fmtTgl(String(kr.waktu_kirim).slice(0, 10)), kepsek: s.nama_kepsek, guru: s.nama_guru, nipKepsek: s.nip_kepsek, nipGuru: s.nip_guru
      };
      const spec = raporGridSpec(hasil);
      $('#ar-body').innerHTML = `
        <article class="paper card">
          <header class="paper-kop">
            ${s.logo ? `<img src="${s.logo}" alt="" class="paper-logo">` : ''}
            <div><h1>DAFTAR NILAI RAPOR</h1><h2>${esc(s.nama_sekolah || '')}</h2><h3>SEMESTER ${esc(String(p.semester || '').toUpperCase())} TAHUN AJARAN ${esc(info.ta || '')}</h3></div>
          </header>
          <table class="paper-meta"><tr><td>Mata Pelajaran</td><td>: ${esc(s.mata_pelajaran || '')}</td></tr><tr><td>Kelas</td><td>: ${esc(info.kelas)}</td></tr><tr><td>Wali Kelas</td><td>: ${esc(walas)}</td></tr></table>
          <div id="ar-grid"></div>
          <div class="paper-ttd">
            <div><p>Mengetahui</p><p>Kepala Sekolah</p><div class="ttd-space"></div><p class="ttd-name">${esc(s.nama_kepsek || '…………………………')}</p>${s.nip_kepsek ? `<p>NIP. ${esc(s.nip_kepsek)}</p>` : ''}</div>
            <div><p>${esc(info.kota || '')}, ${esc(info.tanggal)}</p><p>Guru Bidang Studi</p><div class="ttd-space">${ttdGuruImg(s)}</div><p class="ttd-name">${esc(s.nama_guru || '')}</p>${s.nip_guru ? `<p>NIP. ${esc(s.nip_guru)}</p>` : ''}</div>
          </div>
        </article>`;
      const g = new Grid($('#ar-grid'), { columns: spec.cols, groups: spec.groups, data: spec.data, footer: spec.footer, readOnly: true, rowNumbers: false });
      $('#ar-prev').onclick = () => go(-1);
      $('#ar-next').onclick = () => go(1);
      $('#ar-kelas').onchange = e => { idx = +e.target.value; kelasPilih = list[idx].id_kelas; Store.set('arsipKelas', kelasPilih); paint(); };
      $('#ar-copy').onclick = async () => { await copyText(g.allTSV(true)); toast('Daftar nilai tersalin'); };
      $('#ar-xls').onclick = () => { const x = raporAOA(hasil, info); exportXlsx(`Daftar Nilai ${s.mata_pelajaran || 'TIK'} ${info.kelas} ${p.label || ''}`, [{ name: info.kelas, ...x }]); };
      $('#ar-print').onclick = () => window.print();
    };
    const onKey = e => {
      if (e.target.closest('input, select, textarea, .grid-wrap') || document.querySelector('.modal-back')) return;
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    document.addEventListener('keydown', onKey);
    $('#ar-ta').onchange = e => { ta = e.target.value; Store.set('arsipTA', ta); per = (pers().find(p => p.jenis === 'SAS') || pers()[0] || {}).id_periode; Store.set('arsipPer', per); load(); };
    load();
    return { destroy() { alive = false; document.removeEventListener('keydown', onKey); } };
  }
};

/* ============================================================
 *  PERKEMBANGAN SISWA — grafik nilai per semester
 * ============================================================ */
PAGES.perkembangan = {
  title: 'Perkembangan Siswa', sub: 'Nilai rapor tiap semester, dari kelas 4 sampai lulus',
  render(el) {
    let kelasId = Store.get('pkKelas') ?? lastKelas();
    let cari = '';
    let siswaId = Store.get('pkSiswa');
    let alive = true;
    const daftar = () => {
      const all = D.b.siswa || [];
      if (cari) {
        const q = cari.toLowerCase();
        return all.filter(s => String(s.nama).toLowerCase().includes(q) || String(s.nisn).includes(q) || String(s.nis).includes(q))
          .sort((a, b) => String(a.nama).localeCompare(String(b.nama))).slice(0, 60);
      }
      if (kelasId === '_ALUMNI') return all.filter(s => s.aktif === 'FALSE').sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
      return D.siswa(kelasId);
    };
    el.innerHTML = `
      <div class="card">
        <div class="toolbar wrap">
          <label class="field-inline"><span>Kelas</span><select class="input" id="pk-kelas">
            ${D.levels().map(lv => `<optgroup label="Kelas ${lv}">${D.kelasByLevel(lv).map(k => `<option value="${k.id_kelas}" ${k.id_kelas === kelasId ? 'selected' : ''}>${esc(k.nama_kelas)}</option>`).join('')}</optgroup>`).join('')}
            <option value="_ALUMNI" ${kelasId === '_ALUMNI' ? 'selected' : ''}>Alumni / keluar</option></select></label>
          <label class="field-inline search"><span class="sr-only">Cari siswa</span>${icon('search', 16)}<input class="input" id="pk-cari" placeholder="Cari nama / NISN di semua kelas"></label>
        </div>
        <div class="kelas-nav" id="pk-nav"></div>
      </div>
      <div id="pk-body"></div>`;

    const paintNav = () => {
      const l = daftar();
      if (!l.some(s => s.id_siswa === siswaId)) siswaId = (l[0] || {}).id_siswa;
      const i = l.findIndex(s => s.id_siswa === siswaId);
      $('#pk-nav').innerHTML = l.length ? `
        <button class="btn-icon nav-btn" id="pk-prev" aria-label="Siswa sebelumnya">${icon('left', 22)}</button>
        <select class="input kelas-pick wide" id="pk-siswa" aria-label="Pilih siswa">${l.map(s => `<option value="${s.id_siswa}" ${s.id_siswa === siswaId ? 'selected' : ''}>${esc((s.no_absen && !cari ? s.no_absen + '. ' : '') + s.nama)}${cari ? ' — ' + esc(s.aktif === 'FALSE' ? (s.status || 'nonaktif') : namaKelas(s.id_kelas)) : ''}</option>`).join('')}</select>
        <button class="btn-icon nav-btn" id="pk-next" aria-label="Siswa berikutnya">${icon('right', 22)}</button>
        <span class="muted small">${i + 1} / ${l.length}</span>` : `<span class="muted">Tidak ada siswa.</span>`;
      if (!l.length) { $('#pk-body').innerHTML = ''; return; }
      const go = d => { siswaId = l[(i + d + l.length) % l.length].id_siswa; Store.set('pkSiswa', siswaId); paintNav(); };
      $('#pk-prev').onclick = () => go(-1);
      $('#pk-next').onclick = () => go(1);
      $('#pk-siswa').onchange = e => { siswaId = e.target.value; Store.set('pkSiswa', siswaId); paintNav(); };
      load();
    };
    const load = () => {
      const s = (D.b.siswa || []).find(x => x.id_siswa === siswaId);
      if (!s) return;
      $('#pk-body').innerHTML = profilHead(s) + `<div class="card">${skeleton(3)}</div>`;
      const myId = siswaId;
      swr('pk:' + myId, async () => (await Api.call('riwayatNilai', { id_siswa: s.id_siswa, nisn: s.nisn, nis: s.nis, nama: s.nama })).data, d => {
        if (alive && myId === siswaId) paintBody(s, d || []);
      }).catch(err => { $('#pk-body').innerHTML = errorBox(err.message); });
    };
    const profilHead = s => {
      const now = s.aktif === 'FALSE' ? (s.status === 'LULUS' ? 'Alumni' : s.status === 'KELUAR' ? 'Keluar' : 'Nonaktif') : namaKelas(s.id_kelas);
      return `<div class="card pk-head">
        <div class="avatar sm">${icon('user', 28)}</div>
        <div><h3>${esc(s.nama)}</h3><p class="muted small">NIS ${esc(s.nis || '—')} · NISN ${esc(s.nisn || '—')} · ${esc(s.jk === 'P' ? 'Perempuan' : s.jk === 'L' ? 'Laki-laki' : '')}</p></div>
        <span class="grow"></span><span class="badge ${s.aktif === 'FALSE' ? 'b-mute' : 'b-ok'} big">${esc(now)}</span></div>`;
    };
    const paintBody = (s, d) => {
      if (!d.length) {
        $('#pk-body').innerHTML = profilHead(s) + `<div class="card empty-state">${icon('trend', 36)}<h3>Belum ada nilai rapor</h3><p class="muted">Grafik muncul setelah Daftar Nilai Rapor dikirim ke wali kelas (menu Nilai Rapor → Kirim).</p></div>`;
        return;
      }
      const sas = d.filter(x => x.nr !== null && x.nr !== undefined);
      const lastV = (sas.length ? sas : d)[(sas.length ? sas : d).length - 1];
      const ada = d.filter(x => x.akhir !== null && x.akhir !== undefined);
      const firstV = ada[0] || d[0], endV = ada[ada.length - 1] || d[d.length - 1];
      const delta = (endV.akhir ?? 0) - (firstV.akhir ?? 0);
      const tinggi = d.reduce((a, x) => x.akhir !== null && (a === null || x.akhir > a.akhir) ? x : a, null);
      $('#pk-body').innerHTML = profilHead(s) + `
        <section class="kpis">
          ${kpi('report', 'NR terakhir', lastV.nr ?? lastV.akhir ?? '–', esc(lastV.label), 'green')}
          ${kpi('trend', 'Perubahan', ada.length > 1 ? (delta > 0 ? '+' : '') + delta : '–', ada.length > 1 ? esc(firstV.nama_kelas + ' ' + firstV.jenis) + ' → ' + esc(endV.nama_kelas + ' ' + endV.jenis) : 'butuh minimal 2 semester', delta >= 0 ? 'teal' : 'amber')}
          ${kpi('target', 'Tertinggi', tinggi ? tinggi.akhir : '–', tinggi ? esc(tinggi.label) : '', 'navy')}
          ${kpi('layers', 'Semester tercatat', d.length, 'periode rapor', 'amber')}
        </section>
        <div class="card chart-card" id="pk-chart"><div class="card-head"><h3>${icon('trend', 18)} Grafik Perkembangan</h3></div><div class="chart-body">${lineChart(d)}</div></div>
        <div class="card"><div class="card-head"><h3>${icon('table', 18)} Riwayat Nilai Rapor</h3><button class="btn btn-ghost btn-sm" id="pk-xls">${icon('download', 16)}<span>Excel</span></button></div>
          <div class="match-wrap"><table class="mini-table pk-table"><thead><tr><th>Tahun Ajaran</th><th>Periode</th><th>Kelas</th><th>Wali Kelas</th><th class="c">Rata Materi</th><th class="c">ASTS</th><th class="c">ASAS</th><th class="c">NR</th><th class="c">Rata kelas</th><th class="c">Selisih</th></tr></thead>
          <tbody>${d.map(x => { const sel = x.akhir !== null && x.rata_kelas !== null ? x.akhir - x.rata_kelas : null; return `<tr><td>${esc(x.tahun_ajaran)}</td><td>${esc(x.jenis + ' ' + x.semester)}</td><td>${esc(x.nama_kelas)}</td><td>${esc(x.nama_walas || '—')}</td>
            <td class="c">${x.materi ?? '–'}</td><td class="c">${x.asts ?? '–'}</td><td class="c">${x.asas ?? '–'}</td><td class="c"><b>${x.nr ?? '–'}</b></td><td class="c">${x.rata_kelas ?? '–'}</td>
            <td class="c ${sel > 0 ? 'up' : sel < 0 ? 'down' : ''}">${sel === null ? '–' : (sel > 0 ? '▲ +' : sel < 0 ? '▼ ' : '') + sel}</td></tr>`; }).join('')}</tbody></table></div>
          <p class="muted small">STS belum punya NR — titik STS di grafik memakai rata-rata nilainya. Data diambil dari Daftar Nilai Rapor yang dikirim ke wali kelas.</p>
        </div>`;
      $('#pk-xls').onclick = () => exportXlsx('Perkembangan ' + s.nama, [{
        name: 'Perkembangan', textCols: [1],
        aoa: [['PERKEMBANGAN NILAI ' + (D.settings().mata_pelajaran || 'TIK').toUpperCase()], ['Nama', s.nama], ['NISN', s.nisn || ''], [],
          ['Tahun Ajaran', 'Periode', 'Kelas', 'Wali Kelas', 'Rata Materi', 'ASTS', 'ASAS', 'NR', 'Rata-rata kelas'],
          ...d.map(x => [x.tahun_ajaran, x.jenis + ' ' + x.semester, x.nama_kelas, x.nama_walas, x.materi ?? '', x.asts ?? '', x.asas ?? '', x.nr ?? '', x.rata_kelas ?? ''])],
        cols: [{ wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 24 }, { wch: 11 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 14 }]
      }]);
    };
    $('#pk-kelas').onchange = e => { kelasId = e.target.value; Store.set('pkKelas', kelasId); cari = ''; $('#pk-cari').value = ''; paintNav(); };
    let t;
    $('#pk-cari').oninput = e => { clearTimeout(t); t = setTimeout(() => { cari = e.target.value.trim(); paintNav(); }, 200); };
    paintNav();
    return { destroy() { alive = false; } };
  }
};

/** Grafik garis: nilai siswa (hijau) vs rata-rata kelas (abu putus-putus). */
function lineChart(d) {
  const vals = d.flatMap(x => [x.akhir, x.rata_kelas]).filter(v => v !== null && v !== undefined);
  const lo = Math.max(0, Math.floor((Math.min(...vals) - 8) / 10) * 10), hi = 100;
  const n = d.length;
  const X = i => n === 1 ? 50 : 6 + i * 88 / (n - 1);
  const Y = v => 100 - (v - lo) * 100 / (hi - lo);
  const path = key => d.map((x, i) => x[key] === null || x[key] === undefined ? null : `${X(i)},${Y(x[key])}`).filter(Boolean).join(' ');
  const ticks = []; for (let v = lo; v <= hi; v += (hi - lo) > 40 ? 20 : 10) ticks.push(v);
  return `<div class="lc">
    <div class="lc-legend"><span><i class="lg lg-on"></i>Nilai siswa</span><span><i class="lg lg-dash"></i>Rata-rata kelas</span></div>
    <div class="lc-plot">
      ${ticks.map(v => `<div class="lc-grid" style="top:${Y(v)}%"><span>${v}</span></div>`).join('')}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline class="lc-avg" points="${path('rata_kelas')}"/>
        <polyline class="lc-line" points="${path('akhir')}"/>
      </svg>
      ${d.map((x, i) => x.akhir === null ? '' : `<button class="lc-dot ${x.nr === null || x.nr === undefined ? 'sts' : ''}" style="left:${X(i)}%;top:${Y(x.akhir)}%" data-tip="${esc(`${x.label} · ${x.nama_kelas}: ${x.akhir}${x.rata_kelas !== null ? ' (rata kelas ' + x.rata_kelas + ')' : ''}`)}" aria-label="${esc(x.label + ': ' + x.akhir)}"></button>
        <span class="lc-val" style="left:${X(i)}%;top:${Y(x.akhir)}%">${x.akhir}</span>`).join('')}
    </div>
    <div class="lc-x">${d.map((x, i) => `<span style="left:${X(i)}%"><b>${esc(x.nama_kelas)}</b>${esc(x.jenis + ' ' + (x.semester === 'Ganjil' ? 'Gjl' : 'Gnp'))}</span>`).join('')}</div>
  </div>`;
}

/* ============================================================
 *  SISWA KELUAR / PINDAH SEKOLAH
 * ============================================================ */
const ALASAN_KELUAR = ['Pindah sekolah', 'Berhenti / putus sekolah', 'Pindah domisili', 'Lainnya'];
const hariIni = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
/** Siswa yang sudah keluar (bukan lulus). */
const daftarKeluar = () => (D.b.siswa || []).filter(s => s.aktif === 'FALSE' && s.status !== 'LULUS');

/** Tandai siswa keluar / pindah. list: objek siswa. edit=true → hanya ubah keterangan. */
function keluarModal(list, { edit = false, onDone } = {}) {
  const s0 = list[0] || {};
  const body = `
    <div class="kel-list">${list.map(s => `<span class="chip">${esc(s.nama)} <small class="muted">${esc(namaKelas(s.id_kelas))}</small></span>`).join('')}</div>
    <div class="form-grid">
      <label class="field"><span>Alasan</span><select class="input" id="kl-alasan">${ALASAN_KELUAR.map(a => `<option ${a === (s0.alasan_keluar || ALASAN_KELUAR[0]) ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
      <label class="field"><span>Tanggal keluar</span><input class="input" type="date" id="kl-tgl" value="${esc(edit && s0.tgl_keluar ? s0.tgl_keluar : hariIni())}"></label>
    </div>
    <label class="field"><span>Keterangan (opsional)</span><input class="input" id="kl-ket" placeholder="mis. pindah ke SDIT ... di Cirebon" value="${esc(edit ? s0.ket_keluar || '' : '')}"></label>
    ${edit ? '' : `<div class="hint">${icon('info', 16)}<span>Siswa dikeluarkan dari daftar kelas, absensi, Bank Nilai, dan denah. <b>Nilai yang sudah ada tetap tersimpan</b> di arsip &amp; Perkembangan Siswa, dan siswa bisa diaktifkan lagi dari menu <b>Riwayat Siswa Pindah</b>.</span></div>`}`;
  modal({
    title: edit ? 'Ubah keterangan keluar' : `Keluar / pindah — ${list.length} siswa`, body,
    actions: [{ label: 'Batal' }, { label: edit ? 'Simpan' : 'Tandai keluar', cls: edit ? 'btn-primary' : 'btn-danger', icon: edit ? 'save' : 'logout', onClick: async b => {
      const tgl = $('#kl-tgl').value, alasan = $('#kl-alasan').value, ket = $('#kl-ket').value.trim();
      if (!tgl) { toast('Isi tanggal keluar', 'error'); return false; }
      const rows = list.map(s => Object.assign({ id_siswa: s.id_siswa, tgl_keluar: tgl, alasan_keluar: alasan, ket_keluar: ket },
        edit ? {} : { aktif: 'FALSE', status: 'KELUAR', no_duduk: '' }));
      b.disabled = true;
      try {
        await Api.call('saveRows', { table: 'Siswa', rows, deletes: [] });
        await refreshBoot();
        toast(edit ? 'Keterangan tersimpan' : `${rows.length} siswa ditandai keluar. Lihat di menu Riwayat Siswa Pindah.`, 'success', 4500);
        onDone && onDone();
      } catch (err) { b.disabled = false; toast(err.message, 'error', 5000); return false; }
    } }]
  });
}

/** Aktifkan kembali siswa yang keluar ke sebuah kelas. */
function aktifkanModal(s, onDone) {
  const kelas = D.kelas().filter(k => k.aktif !== 'FALSE');
  const asal = kelas.some(k => k.id_kelas === s.id_kelas) ? s.id_kelas : (kelas[0] || {}).id_kelas;
  modal({
    title: 'Aktifkan kembali ' + s.nama,
    body: `<label class="field"><span>Masuk ke kelas (tahun ajaran ${esc(D.ta(D.taAktif()).label || '')})</span><select class="input" id="ak-kelas">
      ${D.levels().map(lv => `<optgroup label="Kelas ${lv}">${D.kelasByLevel(lv).filter(k => k.aktif !== 'FALSE').map(k => `<option value="${k.id_kelas}" ${k.id_kelas === asal ? 'selected' : ''}>${esc(k.nama_kelas)}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <p class="muted small">Nomor absen diletakkan di urutan terakhir kelas. Atur nomor duduknya lagi di <b>Peta Duduk</b>.</p>`,
    actions: [{ label: 'Batal' }, { label: 'Aktifkan', cls: 'btn-primary', icon: 'check', onClick: async b => {
      const id_kelas = $('#ak-kelas').value;
      const no = D.siswa(id_kelas).reduce((m, x) => Math.max(m, num(x.no_absen) || 0), 0) + 1;
      b.disabled = true;
      try {
        await Api.call('saveRows', { table: 'Siswa', rows: [{ id_siswa: s.id_siswa, id_kelas, no_absen: String(no), no_duduk: '', aktif: 'TRUE', status: '', tgl_keluar: '', alasan_keluar: '', ket_keluar: '' }], deletes: [] });
        await refreshBoot();
        toast(`${s.nama} aktif lagi di ${namaKelas(id_kelas)}`, 'success');
        onDone && onDone();
      } catch (err) { b.disabled = false; toast(err.message, 'error', 5000); return false; }
    } }]
  });
}

PAGES.pindah = {
  title: 'Riwayat Siswa Pindah', sub: 'Siswa yang keluar atau pindah sekolah — nilainya tetap tersimpan',
  render(el) {
    let cari = '', thn = 'semua';
    const tahunOf = s => String(s.tgl_keluar || '').slice(0, 4);
    const draw = () => {
      const all = daftarKeluar().sort((a, b) => String(b.tgl_keluar || '').localeCompare(String(a.tgl_keluar || '')) || String(a.nama).localeCompare(String(b.nama)));
      const tahun = Array.from(new Set(all.map(tahunOf).filter(Boolean))).sort().reverse();
      const q = cari.toLowerCase();
      const list = all.filter(s => (thn === 'semua' || tahunOf(s) === thn) &&
        (!q || [s.nama, s.nis, s.nisn, s.ket_keluar, namaKelas(s.id_kelas)].some(v => String(v || '').toLowerCase().includes(q))));
      const ini = all.filter(s => tahunOf(s) === String(new Date().getFullYear())).length;
      const pindah = all.filter(s => /pindah/i.test(s.alasan_keluar || 'Pindah')).length;
      el.innerHTML = `
        <section class="kpis kpis-3">
          ${kpi('logout', 'Total keluar', all.length, 'sejak aplikasi dipakai', 'navy')}
          ${kpi('calendar', 'Tahun ' + new Date().getFullYear(), ini, 'siswa keluar tahun ini', 'amber')}
          ${kpi('door', 'Pindah sekolah', pindah, 'sisanya berhenti / lainnya', 'teal')}
        </section>
        <div class="card">
          <div class="toolbar wrap">
            <label class="field-inline search"><span class="sr-only">Cari</span>${icon('search', 16)}<input class="input" id="pd-cari" placeholder="Cari nama / NISN / keterangan" value="${esc(cari)}"></label>
            <label class="field-inline"><span>Tahun keluar</span><select class="input" id="pd-thn"><option value="semua">Semua</option>${tahun.map(t => `<option ${t === thn ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <span class="grow"></span>
            <button class="btn btn-ghost btn-sm" id="pd-xls">${icon('download', 16)}<span>Excel</span></button>
          </div>
          ${list.length ? `<div class="match-wrap tall"><table class="mini-table pindah-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>NIS</th><th>NISN</th><th>JK</th><th>Kelas terakhir</th><th>Tanggal keluar</th><th>Alasan</th><th>Keterangan</th><th class="aksi">Aksi</th></tr></thead>
            <tbody>${list.map((s, i) => `<tr><td>${i + 1}</td><td><b>${esc(s.nama)}</b></td><td>${esc(s.nis || '—')}</td><td>${esc(s.nisn || '—')}</td><td>${esc(s.jk || '')}</td><td>${esc(namaKelas(s.id_kelas))}</td>
              <td>${s.tgl_keluar ? fmtTgl(s.tgl_keluar) : '<span class="muted">—</span>'}</td>
              <td>${s.alasan_keluar ? `<span class="badge ${/pindah/i.test(s.alasan_keluar) ? 'b-info' : 'b-warn'}">${esc(s.alasan_keluar)}</span>` : '<span class="muted">—</span>'}</td>
              <td class="ket">${esc(s.ket_keluar || '')}</td>
              <td class="aksi"><div class="row-act">
                <button class="btn-icon sm" data-act="lihat" data-id="${s.id_siswa}" data-tip="Lihat nilai & perkembangan" aria-label="Lihat perkembangan ${esc(s.nama)}">${icon('trend', 17)}</button>
                <button class="btn-icon sm" data-act="ubah" data-id="${s.id_siswa}" data-tip="Ubah keterangan" aria-label="Ubah keterangan ${esc(s.nama)}">${icon('edit', 17)}</button>
                <button class="btn btn-soft btn-sm" data-act="aktif" data-id="${s.id_siswa}">${icon('undo', 15)}<span>Aktifkan</span></button></div></td></tr>`).join('')}</tbody></table></div>`
            : `<div class="empty-state">${icon('users', 34)}<p>${all.length ? 'Tidak ada yang cocok dengan pencarian.' : 'Belum ada siswa yang keluar atau pindah.'}</p>
               <p class="muted small">Untuk mencatat siswa keluar: buka <b>Data Siswa</b>, pilih baris siswanya, lalu klik <b>Keluar / Pindah</b>.</p></div>`}
        </div>`;
      const inp = $('#pd-cari');
      inp.oninput = () => { cari = inp.value; const pos = inp.selectionStart; draw(); const n = $('#pd-cari'); n.focus(); n.setSelectionRange(pos, pos); };
      $('#pd-thn').onchange = e => { thn = e.target.value; draw(); };
      $('#pd-xls').onclick = () => {
        const aoa = [['No', 'Nama Siswa', 'NIS', 'NISN', 'JK', 'Kelas terakhir', 'Tanggal keluar', 'Alasan', 'Keterangan'],
          ...list.map((s, i) => [i + 1, s.nama, s.nis || '', s.nisn || '', s.jk || '', namaKelas(s.id_kelas), s.tgl_keluar ? fmtTgl(s.tgl_keluar) : '', s.alasan_keluar || '', s.ket_keluar || ''])];
        exportXlsx('Riwayat Siswa Pindah', [{ name: 'Siswa Pindah', aoa, textCols: [2, 3], cols: [6, 30, 10, 14, 5, 14, 18, 22, 40].map(w => ({ wch: w })) }]);
      };
      $$('[data-act]', el).forEach(b => b.onclick = () => {
        const s = (D.b.siswa || []).find(x => x.id_siswa === b.dataset.id); if (!s) return;
        if (b.dataset.act === 'lihat') { Store.set('pkKelas', '_ALUMNI'); Store.set('pkSiswa', s.id_siswa); location.hash = '#/perkembangan'; }
        if (b.dataset.act === 'ubah') keluarModal([s], { edit: true, onDone: draw });
        if (b.dataset.act === 'aktif') aktifkanModal(s, draw);
      });
    };
    draw();
  }
};
