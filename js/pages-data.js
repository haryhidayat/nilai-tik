/* ============================================================
 *  HALAMAN DATA — Siswa, Peta Duduk, Daftar TP, Absensi, Jurnal
 * ============================================================ */

/** Tombol simpan dengan penghitung perubahan. */
function saveBtn(id, label = 'Simpan') {
  return `<button class="btn btn-primary" id="${id}" disabled>${icon('save', 18)}<span>${label}</span><b class="count hidden"></b></button>`;
}
function updateSaveBtn(btn, n) {
  if (!btn) return;
  btn.disabled = !n;
  const c = $('.count', btn);
  c.textContent = n; c.classList.toggle('hidden', !n);
}
function hasGridErrors(host) {
  const bad = $$('td.err', host);
  if (bad.length) { toast(`Ada ${bad.length} sel bermasalah (merah). Arahkan kursor ke sel untuk melihat keterangan.`, 'error', 4000); bad[0].scrollIntoView({ block: 'center' }); }
  return bad.length > 0;
}

/* ============================================================
 *  DATA SISWA
 * ============================================================ */
PAGES.siswa = {
  title: 'Data Siswa', sub: 'NIS, NISN, Nama, JK, dan Nomor Duduk — siap tempel dari Excel',
  render(el, _, ctx = {}) {
    const fixed = ctx.kelasId;
    let kelasId = fixed || (Store.get('siswaFilter') ?? lastKelas());
    el.innerHTML = `
      <div class="card">
        <div class="toolbar">
          ${fixed ? '' : kelasSelect('sw-kelas', kelasId, true)}
          <span class="grow"></span>
          <button class="btn btn-ghost btn-sm" id="sw-add">${icon('plus', 16)}<span>Tambah baris</span></button>
          <button class="btn btn-ghost btn-sm" id="sw-keluar">${icon('logout', 16)}<span>Keluar / Pindah</span></button>
          <button class="btn btn-ghost btn-sm" id="sw-del">${icon('trash', 16)}<span>Hapus baris terpilih</span></button>
          <button class="btn btn-ghost btn-sm" id="sw-copy">${icon('copy', 16)}<span>Salin semua</span></button>
          <button class="btn btn-ghost btn-sm" id="sw-xls">${icon('download', 16)}<span>Excel</span></button>
          ${saveBtn('sw-save')}
        </div>
        <div class="hint">${icon('info', 16)}<span id="sw-order"></span></div>
        <div id="sw-grid"></div>
        ${gridHint()}
      </div>`;

    const semua = () => !fixed && !kelasId;
    const seatSet = new Set(DENAH.semua());
    const cols = () => {
      const c = [];
      if (semua()) c.push({ key: 'id_kelas', title: 'Kelas', width: 120, options: OPT.kelas, validate: v => !v ? 'Kelas wajib diisi' : (!D.kelasById(v) ? 'Kelas tidak dikenal' : null) });
      c.push(
        { key: 'no_absen', title: 'No', width: 52, align: 'center' },
        { key: 'nis', title: 'NIS', width: 100 },
        { key: 'nisn', title: 'NISN', width: 120 },
        { key: 'nama', title: 'Nama Siswa', width: 260, validate: v => !String(v || '').trim() ? 'Nama wajib diisi' : null },
        { key: 'jk', title: 'JK', width: 52, align: 'center', options: OPT.jk, upper: true, validate: v => v && !['L', 'P'].includes(String(v).toUpperCase()) ? 'JK harus L atau P' : null },
        { key: 'no_duduk', title: 'No Duduk', width: 90, align: 'center', options: OPT.seats, upper: true, crossValidate: true,
          validate: (v, row, data) => {
            if (!v) return null;
            const s = String(v).toUpperCase();
            if (!seatSet.has(s)) return 'Kursi tidak ada di denah (A1–A5, B1–B6, C1–C5, D1–D5, E1–E6, F1–F6)';
            const dup = data.find(x => x !== row && x.id_kelas === row.id_kelas && String(x.no_duduk || '').toUpperCase() === s);
            return dup ? 'Dipakai juga oleh ' + dup.nama : null;
          } }
      );
      return c;
    };
    const order = () => $('#sw-order').innerHTML = 'Urutan kolom untuk ditempel: <b>' + cols().map(c => c.title).join(' · ') + '</b>. Klik sel pertama, lalu <kbd>Ctrl</kbd>+<kbd>V</kbd>.';
    const data = () => JSON.parse(JSON.stringify(D.siswa(kelasId || undefined)));
    const grid = new Grid($('#sw-grid'), {
      columns: cols(), data: data(), freeze: 0, height: '62vh',
      newRow: () => ({ id_siswa: uid('SIS'), id_kelas: fixed || kelasId || '', aktif: 'TRUE' }),
      onChange: () => updateSaveBtn($('#sw-save'), grid.getDirty().length + (grid._deleted || []).length)
    });
    order();

    const sel = $('#sw-kelas');
    sel && (sel.onchange = async () => {
      if (grid.isDirty() && !await confirmBox('Perubahan belum disimpan', 'Ganti kelas dan buang perubahan?', 'Buang', true)) { sel.value = kelasId; return; }
      kelasId = sel.value; Store.set('siswaFilter', kelasId); rememberKelas(kelasId);
      grid.setColumns(cols()); grid.setData(data()); order(); updateSaveBtn($('#sw-save'), 0);
    });
    $('#sw-add').onclick = () => grid.addRows(1);
    $('#sw-del').onclick = async () => {
      const s = grid._rect(); if (!s) return toast('Pilih baris yang ingin dihapus dulu.', 'info');
      const n = s.r2 - s.r1 + 1;
      const lama = grid.getData().slice(s.r1, s.r2 + 1).filter(r => !r.__new).length;
      if (await confirmBox('Hapus siswa', `Hapus ${n} baris terpilih? (Berlaku setelah klik Simpan)` +
        (lama ? `\n\nHapus hanya untuk data yang salah ketik / dobel. Siswa yang keluar atau pindah sekolah sebaiknya pakai tombol "Keluar / Pindah" agar nilai dan riwayatnya tetap tersimpan.` : ''), 'Hapus', true)) grid.deleteSelectedRows();
    };
    $('#sw-keluar').onclick = () => {
      const s = grid._rect(); if (!s) return toast('Pilih (klik) baris siswa yang keluar dulu. Bisa beberapa baris sekaligus.', 'info', 4000);
      if (grid.isDirty()) return toast('Simpan dulu perubahan di tabel, baru tandai siswa keluar.', 'warn', 4000);
      const list = grid.getData().slice(s.r1, s.r2 + 1).filter(r => !r.__new && r.id_siswa);
      if (!list.length) return toast('Baris terpilih belum tersimpan.', 'info');
      keluarModal(list, { onDone: () => { grid.setData(data()); order(); } });
    };
    $('#sw-copy').onclick = async () => { await copyText(grid.allTSV(true)); toast('Seluruh tabel tersalin'); };
    $('#sw-xls').onclick = () => {
      const c = cols(); const aoa = [c.map(x => x.title), ...grid.getData().map(r => c.map(x => grid._display(x, r[x.key], r)))];
      const nis = c.findIndex(x => x.key === 'nis'), nisn = c.findIndex(x => x.key === 'nisn');
      exportXlsx('Data Siswa ' + (kelasId ? D.kelasById(kelasId).nama_kelas : 'Semua Kelas'), [{ name: 'Siswa', aoa, textCols: [nis, nisn], cols: c.map(x => ({ wch: Math.round((x.width || 100) / 7) })) }]);
    };
    $('#sw-save').onclick = e => withBusy(e.currentTarget, async () => {
      if (hasGridErrors($('#sw-grid'))) return;
      let rows = grid.getDirty().map(r => {
        const o = clean(r);
        if (fixed) o.id_kelas = fixed;
        if (!o.no_absen) o.no_absen = String(grid.getData().indexOf(r) + 1);
        ['nis', 'nisn', 'nama'].forEach(k => { o[k] = String(o[k] ?? '').trim(); });
        return o;
      });
      const deleted = grid.takeDeleted();
      // Tempel cerdas: siswa lama dikenali lewat NISN / NIS -> dipindah, bukan dibuat dobel
      const hasil = await cocokkanSiswa(rows);
      if (!hasil) { grid._deleted = deleted.concat(grid._deleted || []); return; }
      const pindah = hasil.length !== rows.length || hasil.some((r, i) => r !== rows[i]);
      rows = hasil;
      try {
        await Api.call('saveRows', { table: 'Siswa', rows, deletes: deleted.map(d => d.id_siswa) });
        D.patch('siswa', list => {
          const del = new Set(deleted.map(d => d.id_siswa));
          const m = {}; list.filter(s => !del.has(s.id_siswa)).forEach(s => { m[s.id_siswa] = s; });
          rows.forEach(r => { m[r.id_siswa] = Object.assign(m[r.id_siswa] || {}, r); });
          return Object.values(m);
        });
        D.patchRiwayat(rows);
        if (deleted.length) { const del = new Set(deleted.map(d => d.id_siswa)); D.patch('riwayat', l => l.filter(r => !(r[0] === D.taAktif() && del.has(r[1])))); }
        grid.markClean(); updateSaveBtn($('#sw-save'), 0);
        if (pindah) { grid.setData(data()); refreshBoot().catch(() => {}); }
        toast(`${rows.length + deleted.length} perubahan data siswa tersimpan`);
      } catch (err) { grid._deleted = deleted.concat(grid._deleted || []); toast(err.message, 'error', 5000); }
    });
    return { isDirty: () => grid.isDirty() };
  }
};

/**
 * TEMPEL CERDAS — baris baru dicocokkan ke siswa yang sudah ada (NISN dulu, lalu NIS).
 * Siswa lama dipindahkan ke kelas tujuan (ID tetap → nilai lama tetap tersambung).
 * @returns {Promise<Array|null>} baris yang siap disimpan, atau null bila dibatalkan
 */
function cocokkanSiswa(rows) {
  const pool = D.b.siswa || [];
  const ada = new Set(pool.map(s => s.id_siswa));
  const baru = rows.filter(r => !ada.has(r.id_siswa));
  if (!baru.length) return Promise.resolve(rows);
  const lain = rows.filter(r => ada.has(r.id_siswa));
  const norm = v => String(v ?? '').replace(/^'/, '').trim();
  const nm = v => String(v || '').toLowerCase().replace(/[^a-z]/g, '');
  const ta = D.taAktif(), taLabel = D.ta(ta).label || '-';
  const riw = D.riwayat();
  const dipakai = new Set(lain.map(r => r.id_siswa));
  const items = baru.map(r => {
    const nisn = norm(r.nisn), nis = norm(r.nis);
    let m = null, by = '';
    if (nisn) { m = pool.find(s => norm(s.nisn) === nisn); if (m) by = 'NISN'; }
    if (!m && nis) { m = pool.find(s => norm(s.nis) === nis); if (m) by = 'NIS'; }
    const it = { r, m, by, act: m ? 'pindah' : 'baru' };
    if (m) {
      it.dup = dipakai.has(m.id_siswa); dipakai.add(m.id_siswa);
      it.beda = !!r.nama && nm(r.nama) !== nm(m.nama);
      it.sama = m.id_kelas === r.id_kelas && m.aktif !== 'FALSE';
      // sudah punya kelas lain DI TAHUN AJARAN AKTIF → kemungkinan lupa ganti tahun ajaran / salah tempel
      it.bentrokTA = !it.sama && m.aktif !== 'FALSE' && !!m.id_kelas && riw.some(x => x.id_ta === ta && x.id_siswa === m.id_siswa && x.id_kelas === m.id_kelas);
      if (it.dup || it.bentrokTA) it.act = 'lewati';
      else if (it.beda) it.act = 'pindah_baru';
    }
    return it;
  });
  if (!items.some(i => i.m)) return Promise.resolve(rows); // semuanya siswa baru → simpan biasa

  const kn = id => (D.kelasById(id) || {}).nama_kelas || '—';
  const kelasLalu = m => {
    const r = riw.filter(x => x.id_siswa === m.id_siswa).sort((a, b) => String(D.ta(b.id_ta).label).localeCompare(String(D.ta(a.id_ta).label)))[0];
    return r ? `${kn(r.id_kelas)} · ${D.ta(r.id_ta).label || ''}` : kn(m.id_kelas);
  };
  const opsi = it => {
    const tujuan = kn(it.r.id_kelas);
    const o = [];
    if (it.m) {
      const v = it.sama ? 'Perbarui' : 'Pindahkan';
      if (it.beda) o.push(['pindah_baru', v + ' & pakai nama baru'], ['pindah_lama', v + ' & pakai nama lama']);
      else o.push(['pindah', it.sama ? 'Perbarui data siswa ini' : 'Pindahkan ke ' + tujuan]);
      o.push(['baru', 'Jadikan siswa baru']);
    } else o.push(['baru', 'Tambah sebagai siswa baru']);
    o.push(['lewati', 'Lewati (jangan disimpan)']);
    return o.map(([v, l]) => `<option value="${v}" ${v === it.act ? 'selected' : ''}>${esc(l)}</option>`).join('');
  };
  const hasil = it => {
    if (!it.m) return `<span class="badge b-info">${icon('plus', 12)}Tidak ditemukan</span>`;
    if (it.dup) return `<span class="badge b-danger">${icon('x', 12)}Ganda di tempelan</span>`;
    if (it.bentrokTA) return `<span class="badge b-danger">${icon('alert', 12)}Sudah di ${esc(kn(it.m.id_kelas))} (${esc(taLabel)})</span>`;
    if (it.beda) return `<span class="badge b-warn">${icon('alert', 12)}Nama beda</span><small class="muted blk">Di data: “${esc(it.m.nama)}”</small>`;
    return `<span class="badge b-ok">${icon('check', 12)}Cocok ${it.by}</span>`;
  };
  const n = f => items.filter(f).length;
  const nCocok = n(i => i.m && !i.beda && !i.dup && !i.bentrokTA), nBaru = n(i => !i.m),
    nBeda = n(i => i.m && i.beda && !i.dup && !i.bentrokTA), nBentrok = n(i => i.dup || i.bentrokTA);

  return new Promise(resolve => {
    let done = false;
    const m = modal({
      title: 'Cek data yang ditempel', wide: true,
      onClose: () => { if (!done) resolve(null); },
      body: `<p class="muted small">Sistem mencocokkan <b>NISN</b> dulu, lalu <b>NIS</b>. Siswa lama <b>dipindahkan</b> (nilai &amp; rapor lamanya tetap tersambung), bukan dibuat dobel.</p>
        ${items.some(i => i.bentrokTA) ? `<div class="hint warn">${icon('alert', 16)}<span>Tahun ajaran aktif masih <b>${esc(taLabel)}</b>. Kalau ini daftar kelas <b>tahun ajaran baru</b>, buka menu <b>Kenaikan Kelas → Mulai Tahun Ajaran Baru</b> dulu, lalu tempel lagi.</span></div>` : ''}
        <div class="chips">
          <span class="badge b-ok big">${icon('check', 14)}${nCocok} siswa lama dikenali</span>
          <span class="badge b-info big">${icon('plus', 14)}${nBaru} siswa baru</span>
          <span class="badge b-warn big">${icon('alert', 14)}${nBeda} nama berbeda</span>
          <span class="badge b-danger big">${icon('x', 14)}${nBentrok} bentrok</span>
        </div>
        <div class="match-wrap"><table class="mini-table match-table"><thead><tr><th>No</th><th>NISN</th><th>Nama (tempelan)</th><th>Hasil pencocokan</th><th>Kelas sebelumnya</th><th>Tindakan</th></tr></thead>
        <tbody>${items.map((it, i) => `<tr class="${it.dup || it.bentrokTA ? 'row-bad' : it.beda ? 'row-warn' : ''}">
          <td>${esc(it.r.no_absen || i + 1)}</td><td>${esc(norm(it.r.nisn) || '—')}</td><td>${esc(it.r.nama)}</td><td>${hasil(it)}</td>
          <td>${it.m ? esc(kelasLalu(it.m)) + (it.m.aktif === 'FALSE' ? ` <small class="muted">(${esc(it.m.status || 'nonaktif')})</small>` : '') : '<span class="muted">— siswa pindahan?</span>'}</td>
          <td><select class="input sm" data-i="${i}" aria-label="Tindakan untuk ${esc(it.r.nama)}">${opsi(it)}</select></td></tr>`).join('')}</tbody></table></div>
        <p class="muted small">Nilai &amp; rapor tahun lalu tidak berubah. Siswa yang dilewati tetap ada di data lamanya.</p>`,
      actions: [{ label: 'Batal' }, { label: 'Simpan', cls: 'btn-primary', icon: 'save', onClick: () => {
        $$('select[data-i]', m.body).forEach(sel => { items[+sel.dataset.i].act = sel.value; });
        const out = lain.slice();
        items.forEach(it => {
          if (it.act === 'lewati') return;
          if (it.act === 'baru' || !it.m) { out.push(it.r); return; }
          const r = it.r, o = { id_siswa: it.m.id_siswa, id_kelas: r.id_kelas, aktif: 'TRUE', status: '' };
          ['no_absen', 'nis', 'nisn', 'jk'].forEach(k => { if (String(r[k] ?? '').trim() !== '') o[k] = r[k]; });
          o.no_duduk = r.no_duduk || '';
          o.nama = it.act === 'pindah_lama' ? it.m.nama : (r.nama || it.m.nama);
          out.push(o);
        });
        done = true; resolve(out);
      } }]
    });
  });
}

/* ============================================================
 *  PETA DUDUK
 * ============================================================ */
PAGES.denah = {
  title: 'Peta Duduk', sub: 'Atur nomor duduk siswa sesuai denah lab',
  render(el, _, ctx = {}) {
    const fixed = ctx.kelasId;
    let kelasId = fixed || lastKelas();
    let list, orig, selected = null;
    el.innerHTML = `
      <div class="toolbar card-flat">
        ${fixed ? '' : kelasSelect('dn-kelas', kelasId)}
        <span class="grow"></span>
        <button class="btn btn-ghost btn-sm" id="dn-print">${icon('printer', 16)}<span>Cetak</span></button>
        ${saveBtn('dn-save')}
      </div>
      <div class="denah-layout print-area">
        <section class="card"><div class="card-head"><h3 id="dn-title"></h3><div class="legend"><span><i class="lg lg-l"></i>Laki-laki</span><span><i class="lg lg-p"></i>Perempuan</span><span><i class="lg lg-empty"></i>Kosong</span></div></div>
          <div id="dn-board"></div>
          <p class="hint">${icon('info', 16)}<span>Klik satu kursi lalu klik kursi lain untuk <b>menukar</b>. Bisa juga <b>seret</b> kursi. Klik siswa di daftar kanan lalu klik kursi untuk menempatkannya.</span></p>
        </section>
        <aside class="card no-print"><div class="card-head"><h3>${icon('users', 18)} Belum dapat kursi</h3></div><div id="dn-free" class="free-list"></div></aside>
      </div>`;

    const load = () => {
      list = JSON.parse(JSON.stringify(D.siswa(kelasId)));
      orig = {}; list.forEach(s => { orig[s.id_siswa] = s.no_duduk || ''; });
      selected = null; draw();
    };
    const changed = () => list.filter(s => (s.no_duduk || '') !== orig[s.id_siswa]);
    const draw = () => {
      const k = D.kelasById(kelasId) || {};
      $('#dn-title').innerHTML = `${icon('seat', 18)} Kelas ${esc(k.nama_kelas || '')}`;
      $('#dn-board').innerHTML = denahHTML({ seats: seatMap(list), mode: 'atur', selected: selected && selected.seat });
      const free = list.filter(s => !s.no_duduk);
      $('#dn-free').innerHTML = free.length ? free.map(s => `<button type="button" class="free-item ${s.jk === 'P' ? 'p' : 'l'} ${selected && selected.id === s.id_siswa ? 'selected' : ''}" data-free="${s.id_siswa}" draggable="true">${icon('user', 16)}<span>${esc(s.nama)}</span></button>`).join('') : `<p class="muted small">Semua siswa sudah punya kursi.</p>`;
      $('#dn-free').dataset.drop = '1';
      updateSaveBtn($('#dn-save'), changed().length);
    };
    const bySeat = code => list.find(s => String(s.no_duduk || '').toUpperCase() === code);
    const moveTo = (src, code) => {
      // src: {seat} atau {id}
      const target = bySeat(code);
      const mover = src.seat ? bySeat(src.seat) : list.find(s => s.id_siswa === src.id);
      if (!mover || (target && target === mover)) return;
      const from = mover.no_duduk || '';
      mover.no_duduk = code;
      if (target) target.no_duduk = src.seat ? from : '';
    };
    const board = $('#dn-board');
    board.addEventListener('click', e => {
      const b = e.target.closest('[data-seat]'); if (!b) return;
      const code = b.dataset.seat;
      if (!selected) { if (bySeat(code)) selected = { seat: code }; }
      else if (selected.seat === code) selected = null;
      else { moveTo(selected, code); selected = null; }
      draw();
    });
    $('#dn-free').addEventListener('click', e => {
      const b = e.target.closest('[data-free]'); if (!b) return;
      if (selected && selected.seat) { const s = bySeat(selected.seat); if (s) s.no_duduk = ''; selected = null; }
      else selected = selected && selected.id === b.dataset.free ? null : { id: b.dataset.free };
      draw();
    });
    // Seret & lepas
    el.addEventListener('dragstart', e => {
      const seat = e.target.closest('[data-seat]'), fr = e.target.closest('[data-free]');
      e.dataTransfer.setData('text/plain', JSON.stringify(seat ? { seat: seat.dataset.seat } : { id: fr.dataset.free }));
      e.dataTransfer.effectAllowed = 'move';
    });
    el.addEventListener('dragover', e => { if (e.target.closest('[data-seat],#dn-free')) { e.preventDefault(); e.target.closest('[data-seat]')?.classList.add('drop'); } });
    el.addEventListener('dragleave', e => e.target.closest('[data-seat]')?.classList.remove('drop'));
    el.addEventListener('drop', e => {
      e.preventDefault();
      let src; try { src = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (x) { return; }
      const seat = e.target.closest('[data-seat]');
      if (seat) moveTo(src, seat.dataset.seat);
      else if (e.target.closest('#dn-free') && src.seat) { const s = bySeat(src.seat); if (s) s.no_duduk = ''; }
      selected = null; draw();
    });

    const sel = $('#dn-kelas');
    sel && (sel.onchange = async () => {
      if (changed().length && !await confirmBox('Perubahan belum disimpan', 'Ganti kelas dan buang perubahan?', 'Buang', true)) { sel.value = kelasId; return; }
      kelasId = rememberKelas(sel.value); load();
    });
    $('#dn-print').onclick = () => { document.body.classList.add('printing'); window.print(); setTimeout(() => document.body.classList.remove('printing'), 500); };
    $('#dn-save').onclick = e => withBusy(e.currentTarget, async () => {
      const rows = changed().map(s => ({ id_siswa: s.id_siswa, id_kelas: s.id_kelas, no_duduk: s.no_duduk || '' }));
      try {
        await Api.call('saveRows', { table: 'Siswa', rows, deletes: [] });
        D.patch('siswa', all => all.map(s => { const r = rows.find(x => x.id_siswa === s.id_siswa); return r ? Object.assign(s, r) : s; }));
        load(); toast('Peta duduk tersimpan');
      } catch (err) { toast(err.message, 'error', 5000); }
    });
    load();
    return { isDirty: () => changed().length > 0 };
  }
};

/* ============================================================
 *  DAFTAR TP PER LEVEL
 * ============================================================ */
PAGES.tp = {
  title: 'Daftar TP', sub: 'Tujuan Pembelajaran per level — bisa ditempel dari dokumen ATP',
  render(el) {
    let level = Store.get('tpLevel') || D.levels()[0] || '4';
    el.innerHTML = `<div class="card">
      <div class="toolbar">
        <div class="seg" role="tablist">${D.levels().map(lv => `<button role="tab" class="seg-btn ${lv === level ? 'active' : ''}" data-lv="${lv}">Kelas ${lv}</button>`).join('')}</div>
        <span class="grow"></span>
        <button class="btn btn-ghost btn-sm" id="tp-add">${icon('plus', 16)}<span>Tambah</span></button>
        <button class="btn btn-ghost btn-sm" id="tp-del">${icon('trash', 16)}<span>Hapus terpilih</span></button>
        <button class="btn btn-ghost btn-sm" id="tp-copy">${icon('copy', 16)}<span>Salin</span></button>
        ${saveBtn('tp-save')}
      </div>
      <div class="hint">${icon('info', 16)}<span>Urutan kolom: <b>Kode TP · Deskripsi · Semester · Urutan</b>. Contoh kode: <code>TP 4.1</code></span></div>
      <div id="tp-grid"></div>${gridHint()}</div>`;
    const data = () => JSON.parse(JSON.stringify(D.tp(level)));
    const grid = new Grid($('#tp-grid'), {
      columns: [
        { key: 'kode', title: 'Kode TP', width: 100, validate: v => !v ? 'Kode wajib diisi' : null },
        { key: 'deskripsi', title: 'Deskripsi Tujuan Pembelajaran', width: 520 },
        { key: 'semester', title: 'Semester', width: 100, options: OPT.semester },
        { key: 'urutan', title: 'Urutan', width: 70, align: 'center' }
      ],
      data: data(), height: '62vh',
      newRow: () => ({ id_tp: uid('TP'), level, aktif: 'TRUE', semester: (D.periodeAktif().semester || 'Ganjil') }),
      onChange: () => updateSaveBtn($('#tp-save'), grid.getDirty().length + (grid._deleted || []).length)
    });
    $$('[data-lv]', el).forEach(b => b.onclick = async () => {
      if (grid.isDirty() && !await confirmBox('Perubahan belum disimpan', 'Ganti level dan buang perubahan?', 'Buang', true)) return;
      level = b.dataset.lv; Store.set('tpLevel', level);
      $$('[data-lv]', el).forEach(x => x.classList.toggle('active', x === b));
      grid.setData(data()); updateSaveBtn($('#tp-save'), 0);
    });
    $('#tp-add').onclick = () => grid.addRows(1);
    $('#tp-del').onclick = async () => {
      const s = grid._rect(); if (!s) return toast('Pilih baris dulu.', 'info');
      const used = grid.getData().slice(s.r1, s.r2 + 1).filter(t => (D.b.penilaian || []).some(p => p.id_tp === t.id_tp));
      if (used.length) return toast(`TP ${used.map(t => t.kode).join(', ')} sudah dipakai penilaian, tidak bisa dihapus.`, 'error', 4500);
      if (await confirmBox('Hapus TP', 'Hapus baris terpilih? (Berlaku setelah Simpan)', 'Hapus', true)) grid.deleteSelectedRows();
    };
    $('#tp-copy').onclick = async () => { await copyText(grid.allTSV(true)); toast('Daftar TP tersalin'); };
    $('#tp-save').onclick = e => withBusy(e.currentTarget, async () => {
      if (hasGridErrors($('#tp-grid'))) return;
      const rows = grid.getDirty().map(r => clean(Object.assign(r, { level })));
      const deleted = grid.takeDeleted();
      try {
        await Api.call('saveRows', { table: 'TP', rows, deletes: deleted.map(d => d.id_tp) });
        D.patch('tp', list => {
          const del = new Set(deleted.map(d => d.id_tp));
          const m = {}; list.filter(t => !del.has(t.id_tp)).forEach(t => { m[t.id_tp] = t; });
          rows.forEach(r => { m[r.id_tp] = Object.assign(m[r.id_tp] || {}, r); });
          return Object.values(m);
        });
        grid.markClean(); updateSaveBtn($('#tp-save'), 0); toast('Daftar TP tersimpan');
      } catch (err) { grid._deleted = deleted; toast(err.message, 'error'); }
    });
    return { isDirty: () => grid.isDirty() };
  }
};

/* ============================================================
 *  ABSENSI
 * ============================================================ */
const STATUS = [
  { k: 'H', label: 'Hadir', cls: 'st-h' }, { k: 'S', label: 'Sakit', cls: 'st-s' },
  { k: 'I', label: 'Izin', cls: 'st-i' }, { k: 'A', label: 'Alpa', cls: 'st-a' }
];
PAGES.absensi = {
  title: 'Absensi', sub: 'Hadir · Sakit · Izin · Alpa — dengan rekap & statistik',
  render(el, _, ctx = {}) {
    const fixed = ctx.kelasId;
    const pre = State.absenPrefill; State.absenPrefill = null;
    let kelasId = fixed || (pre && pre.id_kelas) || lastKelas();
    let tanggal = (pre && pre.tanggal) || todayISO();
    let view = 'isi';
    let rows = [];             // semua absensi kelas
    let cur = {};              // id_siswa → {status, keterangan}
    let base = '';             // snapshot untuk deteksi perubahan
    let idSesi = pre ? pre.id_sesi : '';
    let urut = Store.get('urutSiswa') || 'absen', cari = '';

    el.innerHTML = `
      <div class="toolbar card-flat">
        ${fixed ? '' : kelasStep('ab-kelas', kelasId)}
        <label class="field-inline"><span>Tanggal</span><input type="date" class="input" id="ab-tgl" value="${tanggal}"></label>
        <div class="seg"><button class="seg-btn active" data-view="isi">${icon('edit', 16)} Isi Absensi</button><button class="seg-btn" data-view="rekap">${icon('chart', 16)} Rekap & Statistik</button></div>
        <span class="grow"></span>
      </div>
      <div id="ab-body">${skeleton(4)}</div>`;

    const siswa = () => D.siswa(kelasId);
    const loadCur = () => {
      cur = {};
      rows.filter(r => r.tanggal === tanggal).forEach(r => { cur[r.id_siswa] = { status: r.status, keterangan: r.keterangan || '' }; if (r.id_sesi) idSesi = r.id_sesi; });
      base = JSON.stringify(cur);
      if (pre && pre.id_kelas === kelasId && pre.tanggal === tanggal && !rows.some(r => r.tanggal === tanggal)) {
        pre.hadir.forEach(id => { cur[id] = { status: 'H', keterangan: '' }; });
        toast(`${pre.hadir.length} siswa ditandai Hadir dari login sesi. Periksa lalu Simpan.`, 'info', 4000);
      }
    };
    const dirty = () => JSON.stringify(cur) !== base;

    const drawIsi = () => {
      const ss = urutSiswa(siswa(), urut);
      const cnt = { H: 0, S: 0, I: 0, A: 0, '': 0 };
      ss.forEach(s => { cnt[(cur[s.id_siswa] || {}).status || '']++; });
      $('#ab-body').innerHTML = `
        <div class="card">
          <div class="toolbar">
            <button class="btn btn-soft" id="ab-all">${icon('check', 18)}<span>Hadir Semua</span></button>
            <button class="btn btn-ghost btn-sm" id="ab-clear">${icon('x', 16)}<span>Kosongkan</span></button>
            <div class="chips">${STATUS.map(s => `<span class="chip ${s.cls}">${s.label} <b>${cnt[s.k]}</b></span>`).join('')}<span class="chip">Belum <b>${cnt['']}</b></span></div>
            <span class="grow"></span>
            ${saveBtn('ab-save', 'Simpan Absensi')}
          </div>
          <p class="muted small">${fmtTgl(tanggal, true)} · ${ss.length} siswa</p>
          ${cariUrutHtml('ab', urut, cari)}
          <div class="absen-list">${ss.map((s, i) => {
            const c = cur[s.id_siswa] || {};
            return `<div class="absen-row" data-id="${s.id_siswa}">
              <span class="ab-no ${urut === 'duduk' ? 'kursi' : ''}">${esc(urut === 'duduk' ? (s.no_duduk || '–') : (s.no_absen || i + 1))}</span>
              <span class="ab-name"><b>${esc(s.nama)}</b><small>${esc(s.no_duduk || '–')} · ${esc(s.jk || '')}</small></span>
              <div class="st-group" role="radiogroup" aria-label="Status ${esc(s.nama)}">
                ${STATUS.map(st => `<label class="st-opt ${st.cls}"><input type="radio" name="st-${s.id_siswa}" value="${st.k}" ${c.status === st.k ? 'checked' : ''}><span title="${st.label}">${st.k}</span></label>`).join('')}
              </div>
              <input class="input ab-ket" placeholder="Keterangan" value="${esc(c.keterangan || '')}" aria-label="Keterangan ${esc(s.nama)}">
            </div>`;
          }).join('') || '<p class="muted">Belum ada siswa di kelas ini.</p>'}</div>
        </div>`;
      updateSaveBtn($('#ab-save'), dirty() ? 1 : 0);
      // Cari live: sembunyikan baris yang tidak cocok (tanpa menggambar ulang, fokus tetap di kotak cari)
      const byId = {}; ss.forEach(s => { byId[s.id_siswa] = s; });
      const saring = () => {
        let n = 0;
        $$('.absen-row', el).forEach(r => { const ok = cocokSiswa(byId[r.dataset.id], cari); r.classList.toggle('cari-sembunyi', !ok); r.classList.toggle('cari-kena', ok && !!cari.trim()); if (ok) n++; });
        $('#ab-info').textContent = cari.trim() ? `${n} dari ${ss.length} siswa` : '';
      };
      const inp = $('#ab-cari');
      inp.oninput = () => { cari = inp.value; saring(); };
      inp.onkeydown = e => {
        if (e.key === 'Escape') { cari = ''; inp.value = ''; saring(); }
        if (e.key === 'Enter') { e.preventDefault(); const r = $('.absen-row:not(.cari-sembunyi) input[type=radio]', el); r && r.focus(); }
      };
      $$('#ab-urut [data-urut]', el).forEach(b => b.onclick = () => { urut = b.dataset.urut; Store.set('urutSiswa', urut); drawIsi(); });
      saring();
      $('#ab-all').onclick = () => { ss.forEach(s => { cur[s.id_siswa] = { status: 'H', keterangan: (cur[s.id_siswa] || {}).keterangan || '' }; }); drawIsi(); };
      $('#ab-clear').onclick = () => { cur = {}; drawIsi(); };
      $('.absen-list').addEventListener('change', e => {
        const row = e.target.closest('.absen-row'); if (!row) return;
        const id = row.dataset.id;
        cur[id] = cur[id] || { status: '', keterangan: '' };
        if (e.target.type === 'radio') cur[id].status = e.target.value;
        drawCounts();
      });
      $('.absen-list').addEventListener('input', e => {
        if (!e.target.classList.contains('ab-ket')) return;
        const id = e.target.closest('.absen-row').dataset.id;
        cur[id] = cur[id] || { status: '', keterangan: '' };
        cur[id].keterangan = e.target.value;
        updateSaveBtn($('#ab-save'), dirty() ? 1 : 0);
      });
      $('#ab-save').onclick = e => withBusy(e.currentTarget, save);
    };
    const drawCounts = () => {
      const ss = siswa(); const cnt = { H: 0, S: 0, I: 0, A: 0, '': 0 };
      ss.forEach(s => { cnt[(cur[s.id_siswa] || {}).status || '']++; });
      $('.chips', el).innerHTML = STATUS.map(s => `<span class="chip ${s.cls}">${s.label} <b>${cnt[s.k]}</b></span>`).join('') + `<span class="chip">Belum <b>${cnt['']}</b></span>`;
      updateSaveBtn($('#ab-save'), dirty() ? 1 : 0);
    };
    const save = async () => {
      const payload = siswa().map(s => ({ tanggal, id_kelas: kelasId, id_siswa: s.id_siswa, status: (cur[s.id_siswa] || {}).status || '', id_sesi: idSesi || '', keterangan: (cur[s.id_siswa] || {}).keterangan || '' }));
      try {
        await Api.call('saveAbsensi', { rows: payload });
        rows = rows.filter(r => r.tanggal !== tanggal).concat(payload.filter(p => p.status));
        Store.set('absen:' + kelasId, rows);
        base = JSON.stringify(cur); updateSaveBtn($('#ab-save'), 0);
        toast('Absensi ' + fmtTgl(tanggal) + ' tersimpan');
      } catch (err) { toast(err.message, 'error'); }
    };

    const drawRekap = () => {
      const ss = siswa();
      const dates = Array.from(new Set(rows.map(r => r.tanggal))).sort();
      const map = {}; rows.forEach(r => { map[r.tanggal + '|' + r.id_siswa] = r.status; });
      const stat = s => { const o = { H: 0, S: 0, I: 0, A: 0 }; dates.forEach(d => { const v = map[d + '|' + s.id_siswa]; if (o[v] != null) o[v]++; }); const t = o.H + o.S + o.I + o.A; o.p = t ? Math.round(o.H * 100 / t) : null; return o; };
      const tot = { H: 0, S: 0, I: 0, A: 0 };
      const data = ss.map((s, i) => { const o = stat(s); ['H', 'S', 'I', 'A'].forEach(k => tot[k] += o[k]); const r = { no: i + 1, nama: s.nama, H: o.H, S: o.S, I: o.I, A: o.A, p: o.p == null ? '' : o.p + '%' }; dates.forEach((d, j) => { r['d' + j] = map[d + '|' + s.id_siswa] || ''; }); return r; });
      const all = tot.H + tot.S + tot.I + tot.A;
      $('#ab-body').innerHTML = `
        <section class="kpis">
          ${kpi('calendar', 'Pertemuan', dates.length, 'tanggal tercatat', 'navy')}
          ${kpi('check', 'Kehadiran Kelas', all ? Math.round(tot.H * 100 / all) + '%' : '–', `${tot.H} hadir dari ${all} catatan`, 'green')}
          ${kpi('alert', 'Sakit / Izin', tot.S + tot.I, `${tot.S} sakit · ${tot.I} izin`, 'amber')}
          ${kpi('x', 'Alpa', tot.A, 'tanpa keterangan', 'red')}
        </section>
        <div class="card">
          <div class="toolbar"><h3>Rekap per Siswa</h3><span class="grow"></span>
            <button class="btn btn-ghost btn-sm" id="rk-copy">${icon('copy', 16)}<span>Salin</span></button>
            <button class="btn btn-ghost btn-sm" id="rk-xls">${icon('download', 16)}<span>Excel</span></button></div>
          <div id="rk-grid"></div>
        </div>`;
      const stCls = v => ({ H: 'st-h', S: 'st-s', I: 'st-i', A: 'st-a' }[v] || '');
      const cols = [
        { key: 'no', title: 'No', width: 44, align: 'center' }, { key: 'nama', title: 'Nama Siswa', width: 220 },
        ...dates.map((d, j) => ({ key: 'd' + j, title: d.slice(8, 10) + '/' + d.slice(5, 7), width: 52, align: 'center', cellClass: v => 'st-cell ' + stCls(v) })),
        { key: 'H', title: 'H', width: 44, align: 'center', cls: 'num' }, { key: 'S', title: 'S', width: 44, align: 'center', cls: 'num' },
        { key: 'I', title: 'I', width: 44, align: 'center', cls: 'num' }, { key: 'A', title: 'A', width: 44, align: 'center', cls: 'num' },
        { key: 'p', title: '% Hadir', width: 74, align: 'center', cls: 'num' }
      ];
      const g = new Grid($('#rk-grid'), { columns: cols, data, readOnly: true, rowNumbers: false, freeze: 2, height: '60vh', emptyText: 'Belum ada siswa.' });
      $('#rk-copy').onclick = async () => { await copyText(g.allTSV(true)); toast('Rekap tersalin'); };
      $('#rk-xls').onclick = () => {
        const k = D.kelasById(kelasId);
        exportXlsx('Rekap Absensi ' + k.nama_kelas, [{ name: 'Rekap', aoa: [['REKAP ABSENSI ' + (D.settings().mata_pelajaran || 'TIK').toUpperCase() + ' — KELAS ' + k.nama_kelas.toUpperCase()], [], cols.map(c => c.key.startsWith('d') ? fmtTgl(dates[+c.key.slice(1)]) : c.title), ...data.map(r => cols.map(c => r[c.key]))] }]);
      };
    };

    const draw = () => (view === 'isi' ? drawIsi : drawRekap)();
    const load = () => {
      $('#ab-body').innerHTML = skeleton(4);
      let first = true;
      swr('absen:' + kelasId, async () => (await Api.call('getAbsensi', { id_kelas: kelasId })).data, data => {
        if (!first && dirty()) return; first = false;
        rows = data; loadCur(); draw();
      }).catch(err => { $('#ab-body').innerHTML = errorBox(err.message); });
    };
    const guard = async () => !dirty() || await confirmBox('Perubahan belum disimpan', 'Buang perubahan absensi?', 'Buang', true);

    const sel = $('#ab-kelas');
    bindKelasStep(el);
    sel && (sel.onchange = async () => { if (!await guard()) { sel.value = kelasId; return; } kelasId = rememberKelas(sel.value); idSesi = ''; load(); });
    $('#ab-tgl').onchange = async e => { if (!await guard()) { e.target.value = tanggal; return; } tanggal = e.target.value || todayISO(); idSesi = ''; loadCur(); draw(); };
    $$('[data-view]', el).forEach(b => b.onclick = () => { view = b.dataset.view; $$('[data-view]', el).forEach(x => x.classList.toggle('active', x === b)); draw(); });
    load();
    return { isDirty: dirty };
  }
};

/* ============================================================
 *  JURNAL MENGAJAR
 * ============================================================ */
PAGES.jurnal = {
  title: 'Jurnal Mengajar', sub: 'Tanggal, jam, materi, dan catatan (opsional)',
  render(el, _, ctx = {}) {
    const fixed = ctx.kelasId;
    let kelasId = fixed || '';
    let bulan = Store.get('jurnalBulan') || todayISO().slice(0, 7);
    let all = [];
    el.innerHTML = `<div class="card">
      <div class="toolbar">
        ${fixed ? '' : kelasSelect('jr-kelas', '', true)}
        <label class="field-inline"><span>Bulan</span><input type="month" class="input" id="jr-bulan" value="${bulan}"></label>
        <span class="grow"></span>
        <button class="btn btn-ghost btn-sm" id="jr-add">${icon('plus', 16)}<span>Tambah</span></button>
        <button class="btn btn-ghost btn-sm" id="jr-del">${icon('trash', 16)}<span>Hapus terpilih</span></button>
        <button class="btn btn-ghost btn-sm" id="jr-xls">${icon('download', 16)}<span>Excel</span></button>
        ${saveBtn('jr-save')}
      </div>
      <div class="hint">${icon('info', 16)}<span>Urutan kolom: <b>Tanggal · Kelas · Jam Mulai · Jam Selesai · Materi · TP · Catatan</b>. Tanggal boleh ditulis 12/08/2026.</span></div>
      <div id="jr-grid">${skeleton(3)}</div>${gridHint()}</div>`;

    const tpOpts = row => { const k = D.kelasById(row.id_kelas); return D.tp(k ? k.level : undefined).map(t => ({ value: t.id_tp, label: t.kode })); };
    const cols = [
      { key: 'tanggal', title: 'Tanggal', width: 140, type: 'date', format: v => v ? fmtTgl(v) : '', parse: parseTanggal, validate: v => !/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? 'Tanggal belum benar' : null },
      { key: 'id_kelas', title: 'Kelas', width: 110, options: OPT.kelas, validate: v => !D.kelasById(v) ? 'Pilih kelas' : null },
      { key: 'jam_mulai', title: 'Mulai', width: 76, type: 'time', align: 'center', parse: parseJam },
      { key: 'jam_selesai', title: 'Selesai', width: 76, type: 'time', align: 'center', parse: parseJam },
      { key: 'materi', title: 'Materi', width: 300, validate: v => !v ? 'Materi wajib diisi' : null },
      { key: 'id_tp', title: 'TP', width: 90, options: tpOpts },
      { key: 'catatan', title: 'Catatan (opsional)', width: 280 }
    ];
    const filtered = () => all.filter(j => (!kelasId || j.id_kelas === kelasId) && (!bulan || String(j.tanggal).startsWith(bulan)))
      .sort((a, b) => String(a.tanggal + a.jam_mulai).localeCompare(String(b.tanggal + b.jam_mulai)));
    let grid = null;
    const mk = () => {
      grid = new Grid($('#jr-grid'), {
        columns: cols, data: JSON.parse(JSON.stringify(filtered())), height: '60vh',
        newRow: () => ({ id_jurnal: uid('JR'), tanggal: todayISO(), id_kelas: kelasId }),
        onChange: () => updateSaveBtn($('#jr-save'), grid.getDirty().length + (grid._deleted || []).length),
        emptyText: 'Belum ada jurnal di bulan ini. Klik Tambah atau tempel dari Excel.'
      });
    };
    swr('jurnal', async () => (await Api.call('getJurnal')).data, data => {
      all = data;
      if (!grid) mk(); else if (!grid.isDirty()) grid.setData(JSON.parse(JSON.stringify(filtered())));
    }).catch(err => { $('#jr-grid').innerHTML = errorBox(err.message); });

    const refilter = async () => {
      if (grid && grid.isDirty() && !await confirmBox('Perubahan belum disimpan', 'Buang perubahan jurnal?', 'Buang', true)) return false;
      grid && grid.setData(JSON.parse(JSON.stringify(filtered()))); updateSaveBtn($('#jr-save'), 0); return true;
    };
    $('#jr-kelas') && ($('#jr-kelas').onchange = async e => { const old = kelasId; kelasId = e.target.value; if (!await refilter()) { kelasId = old; e.target.value = old; } });
    $('#jr-bulan').onchange = async e => { const old = bulan; bulan = e.target.value; Store.set('jurnalBulan', bulan); if (!await refilter()) { bulan = old; e.target.value = old; } };
    $('#jr-add').onclick = () => grid && grid.addRows(1);
    $('#jr-del').onclick = async () => { if (grid && grid._rect() && await confirmBox('Hapus jurnal', 'Hapus baris terpilih? (Berlaku setelah Simpan)', 'Hapus', true)) grid.deleteSelectedRows(); };
    $('#jr-xls').onclick = () => grid && exportXlsx('Jurnal Mengajar ' + bulan, [{ name: 'Jurnal', aoa: [cols.map(c => c.title), ...grid.getData().map(r => cols.map(c => grid._display(c, r[c.key], r)))], cols: cols.map(c => ({ wch: Math.round(c.width / 7) })) }]);
    $('#jr-save').onclick = e => withBusy(e.currentTarget, async () => {
      if (hasGridErrors($('#jr-grid'))) return;
      const rows = grid.getDirty().map(clean);
      const deleted = grid.takeDeleted();
      try {
        await Api.call('saveRows', { table: 'Jurnal', rows, deletes: deleted.map(d => d.id_jurnal) });
        const del = new Set(deleted.map(d => d.id_jurnal));
        const m = {}; all.filter(j => !del.has(j.id_jurnal)).forEach(j => { m[j.id_jurnal] = j; });
        rows.forEach(r => { m[r.id_jurnal] = Object.assign(m[r.id_jurnal] || {}, r); });
        all = Object.values(m); Store.set('jurnal', all);
        grid.markClean(); updateSaveBtn($('#jr-save'), 0); toast('Jurnal tersimpan');
      } catch (err) { grid._deleted = deleted; toast(err.message, 'error'); }
    });
    return { isDirty: () => !!grid && grid.isDirty() };
  }
};
