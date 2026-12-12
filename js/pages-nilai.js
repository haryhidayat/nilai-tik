/* ============================================================
 *  HALAMAN — Sesi Lab, Bank Nilai, Nilai Rapor (kirim ke walas)
 * ============================================================ */

const nowLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace('T', ' '); };
function sesiStatus(s) {
  if (s.status === 'AKTIF' && s.aktif_sampai && s.aktif_sampai < nowLocal()) return { k: 'END', label: 'Berakhir', cls: 'b-mute', ic: 'clock' };
  if (s.status === 'AKTIF') return { k: 'ON', label: 'Aktif', cls: 'b-live', ic: 'play' };
  if (s.status === 'DITUTUP') return { k: 'OFF', label: 'Ditutup', cls: 'b-mute', ic: 'stop' };
  return { k: 'DRAF', label: 'Draf', cls: 'b-info', ic: 'edit' };
}
const sesiBadge = s => { const st = sesiStatus(s); return `<span class="badge ${st.cls}">${st.k === 'ON' ? '<span class="live-dot"></span>' : icon(st.ic, 14)}${st.label}</span>`; };

/* ============================================================
 *  SESI LAB — daftar
 * ============================================================ */
PAGES.sesi = {
  title: 'Sesi Lab', sub: 'Bagikan materi, pantau siswa masuk, terima tugas',
  render(el, [id]) {
    if (id) return renderSesiDetail(el, id);
    let filter = '';
    let data = { sesi: [], materi: [] };
    el.innerHTML = `
      <div class="toolbar card-flat">
        ${kelasSelect('ss-kelas', '', true)}
        <span class="grow"></span>
        <button class="btn btn-ghost" id="ss-link">${icon('link', 18)}<span>Salin link halaman siswa</span></button>
        <button class="btn btn-primary" id="ss-new">${icon('plus', 18)}<span>Buat Sesi</span></button>
      </div>
      <section class="card kk-card" id="kk-card"></section>
      <div id="ss-list" class="sesi-grid">${skeleton(3)}</div>`;
    paintKodeKursi($('#kk-card'));
    const draw = () => {
      const list = data.sesi.filter(s => !filter || s.id_kelas === filter)
        .sort((a, b) => (sesiStatus(b).k === 'ON') - (sesiStatus(a).k === 'ON') || String(b.tanggal + b.dibuat).localeCompare(String(a.tanggal + a.dibuat)));
      $('#ss-list').innerHTML = list.length ? list.map(s => {
        const k = D.kelasById(s.id_kelas) || {};
        const st = sesiStatus(s);
        const nm = data.materi.filter(m => m.id_sesi === s.id_sesi).length;
        return `<article class="card sesi-card ${st.k === 'ON' ? 'is-live' : ''}">
          <div class="sc-top">${sesiBadge(s)}<span class="muted small">${fmtTgl(s.tanggal)}</span></div>
          <h3><a href="#/sesi/${s.id_sesi}">${esc(s.judul)}</a></h3>
          <p class="muted small">${esc(k.nama_kelas || '')} · ${nm} materi · ${isTrue(s.izinkan_upload) ? 'menerima tugas' : 'tanpa tugas'}${s.aktif_sampai ? ' · s.d. ' + esc(fmtTgl(s.aktif_sampai.slice(0, 10)) + ' ' + s.aktif_sampai.slice(11)) : ''}</p>
          <div class="sc-act">
            <a class="btn btn-soft btn-sm" href="#/sesi/${s.id_sesi}">${icon('monitor', 16)}<span>Buka</span></a>
            ${st.k === 'ON' ? `<button class="btn btn-ghost btn-sm" data-stop="${s.id_sesi}">${icon('stop', 16)}<span>Tutup</span></button>` : `<button class="btn btn-ghost btn-sm" data-start="${s.id_sesi}">${icon('play', 16)}<span>Aktifkan</span></button>`}
          </div></article>`;
      }).join('') : `<div class="card empty-state">${icon('monitor', 36)}<p>Belum ada sesi. Klik <b>Buat Sesi</b> untuk mulai mengajar di lab.</p></div>`;
    };
    swr('sesi', async () => (await Api.call('getSesi')).data, d => { data = d; draw(); }).catch(err => { $('#ss-list').innerHTML = errorBox(err.message); });
    $('#ss-kelas').onchange = e => { filter = e.target.value; draw(); };
    $('#ss-new').onclick = () => sesiForm(null, filter || lastKelas());
    $('#ss-link').onclick = async () => { await copyText(siswaLink()); toast('Link halaman siswa tersalin — pasang di PC lab'); };
    $('#ss-list').addEventListener('click', async e => {
      const a = e.target.closest('[data-start]'), b = e.target.closest('[data-stop]');
      const id = (a || b) && (a || b).dataset[a ? 'start' : 'stop'];
      if (!id) return;
      const s = data.sesi.find(x => x.id_sesi === id);
      await withBusy(a || b, () => setSesiStatus(s, a ? 'AKTIF' : 'DITUTUP'));
      data = Store.get('sesi'); draw();
    });
  }
};

async function setSesiStatus(s, status) {
  const upd = Object.assign({}, s, { status });
  if (status === 'AKTIF' && s.aktif_sampai && s.aktif_sampai < nowLocal()) upd.aktif_sampai = todayISO() + ' 23:59';
  try {
    const r = await Api.call('saveSesi', upd);
    const d = Store.get('sesi') || { sesi: [], materi: [] };
    d.sesi = d.sesi.map(x => x.id_sesi === s.id_sesi ? r.data : x); Store.set('sesi', d);
    toast(status === 'AKTIF' ? 'Sesi diaktifkan — siswa sudah bisa masuk' : 'Sesi ditutup');
    return r.data;
  } catch (err) { toast(err.message, 'error'); return s; }
}

function sesiForm(s, kelasId) {
  const edit = !!s;
  s = s || { id_kelas: kelasId, tanggal: todayISO(), izinkan_upload: 'TRUE', aktif_sampai: todayISO() + ' 23:59' };
  const lv = (D.kelasById(s.id_kelas) || {}).level;
  const tpOpts = lvl => `<option value="">— tanpa TP —</option>` + D.tp(lvl).map(t => `<option value="${t.id_tp}">${esc(t.kode)} — ${esc(String(t.deskripsi || '').slice(0, 60))}</option>`).join('');
  const m = modal({
    title: edit ? 'Edit Sesi' : 'Buat Sesi Lab',
    body: `<form id="sf" class="form-grid">
      ${kelasSelect('sf-kelas', s.id_kelas)}
      <label class="field"><span>Tanggal</span><input type="date" class="input" id="sf-tgl" value="${esc(s.tanggal)}" required></label>
      <label class="field span-2"><span>Judul sesi / materi</span><input class="input" id="sf-judul" value="${esc(s.judul || '')}" placeholder="Contoh: Mengetik 10 Jari" required></label>
      <label class="field span-2"><span>Petunjuk untuk siswa (opsional)</span><textarea class="input" id="sf-desk" rows="3" placeholder="Contoh: Kerjakan latihan di file materi, lalu kirim hasilnya.">${esc(s.deskripsi || '')}</textarea></label>
      ${edit ? '' : `<label class="field span-2"><span>TP (untuk kolom nilai tugas)</span><select class="input" id="sf-tp">${tpOpts(lv)}</select></label>`}
      <label class="field"><span>Aktif sampai</span><input type="datetime-local" class="input" id="sf-sampai" value="${esc(String(s.aktif_sampai || '').replace(' ', 'T'))}"></label>
      <div class="field checks">
        <label class="check"><input type="checkbox" id="sf-upload" ${isTrue(s.izinkan_upload) ? 'checked' : ''}><span>Siswa boleh upload tugas</span></label>
        ${edit ? '' : `<label class="check"><input type="checkbox" id="sf-aktif" checked><span>Aktifkan sekarang</span></label>`}
      </div>
    </form>`,
    actions: [
      { label: 'Batal' },
      { label: edit ? 'Simpan' : 'Buat Sesi', cls: 'btn-primary', icon: 'check', onClick: btn => withBusy(btn, async () => {
        const judul = $('#sf-judul').value.trim();
        if (!judul) { toast('Judul wajib diisi', 'error'); return false; }
        const data = Object.assign({}, s, {
          id_kelas: $('#sf-kelas').value, tanggal: $('#sf-tgl').value, judul, deskripsi: $('#sf-desk').value.trim(),
          aktif_sampai: $('#sf-sampai').value.replace('T', ' '), izinkan_upload: $('#sf-upload').checked ? 'TRUE' : 'FALSE'
        });
        if (!edit) { data.status = $('#sf-aktif').checked ? 'AKTIF' : 'DRAF'; data.id_tp = $('#sf-tp').value; }
        try {
          const r = await Api.call('saveSesi', data);
          const d = Store.get('sesi') || { sesi: [], materi: [] };
          d.sesi = d.sesi.filter(x => x.id_sesi !== r.data.id_sesi).concat(r.data); Store.set('sesi', d);
          if (!edit && r.data.id_penilaian) refreshBoot().catch(() => {});
          toast(r.message || 'Sesi tersimpan');
          if (!edit) location.hash = '#/sesi/' + r.data.id_sesi; else route();
        } catch (err) { toast(err.message, 'error'); return false; }
      }) }
    ]
  });
  !edit && ($('#sf-kelas', m.el).onchange = e => { $('#sf-tp', m.el).innerHTML = tpOpts((D.kelasById(e.target.value) || {}).level); });
}

/* ============================================================
 *  SESI LAB — monitor (denah menyala, materi, tugas)
 * ============================================================ */
function renderSesiDetail(el, id) {
  let data = Store.get('sesi') || { sesi: [], materi: [] };
  let s = data.sesi.find(x => x.id_sesi === id);
  let mon = Store.get('mon:' + id) || { login: {}, kumpul: {} };
  let alive = true, timer = null, grid = null;

  const shell = () => {
    const k = D.kelasById(s.id_kelas) || {};
    const pen = (D.b.penilaian || []).find(p => p.id_penilaian === s.id_penilaian);
    $('#page-title').textContent = s.judul;
    $('#page-sub').textContent = `${k.nama_kelas || ''} · ${fmtTgl(s.tanggal, true)}`;
    const st = sesiStatus(s);
    el.innerHTML = `
      <div class="sesi-head card">
        <a class="btn-icon" href="#/sesi" aria-label="Kembali">${icon('left')}</a>
        <div class="grow">${sesiBadge(s)} <span class="muted small">${s.aktif_sampai ? 'Aktif sampai ' + esc(fmtTgl(s.aktif_sampai.slice(0, 10)) + ' pukul ' + s.aktif_sampai.slice(11)) : 'Tanpa batas waktu'}</span>
          ${s.deskripsi ? `<p class="small">${esc(s.deskripsi)}</p>` : ''}</div>
        <button class="btn btn-ghost btn-sm" id="sd-link">${icon('link', 16)}<span>Link siswa</span></button>
        <button class="btn btn-ghost btn-sm" id="sd-edit">${icon('edit', 16)}<span>Edit</span></button>
        <button class="btn btn-ghost btn-sm danger" id="sd-del">${icon('trash', 16)}<span>Hapus</span></button>
        ${st.k === 'ON' ? `<button class="btn btn-danger" id="sd-stop">${icon('stop', 18)}<span>Tutup Sesi</span></button>` : `<button class="btn btn-primary" id="sd-start">${icon('play', 18)}<span>Aktifkan Sesi</span></button>`}
      </div>
      <div class="sesi-layout">
        <section class="card">
          <div class="card-head"><h3>${icon('seat', 18)} Siswa Masuk <span class="pill" id="sd-count">–</span></h3>
            <div class="legend"><span><i class="lg lg-lit"></i>Sudah masuk</span><span><i class="lg lg-empty"></i>Belum</span></div></div>
          <div id="sd-denah"></div>
          <p class="hint">${icon('info', 16)}<span>Kursi <b>menyala</b> saat siswa masuk (diperbarui tiap ${Math.round(APP.POLL_MONITOR_MS / 1000)} detik). Klik kursi yang menyala untuk <b>reset login</b> bila siswa pindah komputer.</span> <small class="muted" id="sd-upd"></small></p>
          <div class="toolbar"><button class="btn btn-soft btn-sm" id="sd-absen">${icon('check2', 16)}<span>Catat absensi dari login</span></button></div>
        </section>
        <section class="card">
          <div class="card-head"><h3>${icon('file', 18)} Materi untuk Siswa</h3></div>
          <div id="sd-materi"></div>
          <div class="toolbar">
            <label class="btn btn-soft btn-sm">${icon('upload', 16)}<span>Unggah file</span><input type="file" id="sd-file" hidden></label>
            <button class="btn btn-ghost btn-sm" id="sd-addlink">${icon('link', 16)}<span>Tambah link</span></button>
          </div>
        </section>
      </div>
      ${isTrue(s.izinkan_upload) ? `<section class="card">
        <div class="toolbar">
          <h3>${icon('inbox', 18)} Tugas Masuk <span class="pill" id="sd-tcount">–</span></h3>
          <span class="grow"></span>
          <label class="switch" title="Tampilkan nilai tugas ini ke siswa"><input type="checkbox" id="sd-tampil" ${pen && isTrue(pen.tampil_ke_siswa) ? 'checked' : ''}><span class="slider"></span><span>Tampilkan nilai ke siswa</span></label>
          <button class="btn btn-ghost btn-sm" id="sd-copy">${icon('copy', 16)}<span>Salin</span></button>
          ${saveBtn('sd-save', 'Simpan Nilai')}
        </div>
        <div id="sd-grid"></div>
      </section>` : ''}`;
    bind();
  };

  const siswa = () => D.siswa(s.id_kelas);
  const paintDenah = () => {
    const box = $('#sd-denah'); if (!box) return;
    box.innerHTML = denahHTML({ seats: seatMap(siswa()), lit: mon.login, mode: 'guru' });
    const n = Object.keys(mon.login || {}).length;
    $('#sd-count').textContent = `${n}/${siswa().length}`;
    $('#sd-upd').textContent = mon.time ? 'Diperbarui ' + fmtWaktu(mon.time.slice(11)) + ':' + mon.time.slice(17, 19) : '';
  };
  const paintMateri = () => {
    const ms = data.materi.filter(m => m.id_sesi === id);
    $('#sd-materi').innerHTML = ms.length ? `<ul class="file-list">${ms.map(m => `<li>${icon(m.tipe === 'LINK' ? 'link' : 'file', 18)}<a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.nama)}</a><button class="btn-icon sm" data-delm="${m.id_materi}" aria-label="Hapus materi ${esc(m.nama)}">${icon('trash', 16)}</button></li>`).join('')}</ul>` : `<p class="muted small">Belum ada materi. Unggah file (≤ ${APP.MAX_UPLOAD_MB} MB) atau tambahkan link (Google Drive, Canva, YouTube, dll).</p>`;
  };
  const tugasRows = () => siswa().map(sw => {
    const k = (mon.kumpul || {})[sw.id_siswa];
    return { id_siswa: sw.id_siswa, no_duduk: sw.no_duduk || '', nama: sw.nama, status: k ? 'Terkumpul' : 'Belum', waktu: k ? String(k.waktu).slice(11, 16) : '', file: k ? k.url : '', nama_file: k ? k.nama_file : '', nilai: k ? k.nilai : '', komentar: k ? k.komentar : '' };
  });
  const paintTugas = () => {
    if (!$('#sd-grid')) return;
    const rows = tugasRows();
    $('#sd-tcount').textContent = `${rows.filter(r => r.status === 'Terkumpul').length}/${rows.length}`;
    if (!grid) {
      grid = new Grid($('#sd-grid'), {
        columns: [
          { key: 'no_duduk', title: 'Kursi', width: 60, align: 'center', readOnly: true },
          { key: 'nama', title: 'Nama Siswa', width: 220, readOnly: true },
          { key: 'status', title: 'Status', width: 110, readOnly: true, html: v => v === 'Terkumpul' ? `<span class="badge b-ok">${icon('check', 14)}Terkumpul</span>` : `<span class="badge b-mute">Belum</span>` },
          { key: 'waktu', title: 'Jam', width: 60, align: 'center', readOnly: true },
          { key: 'file', title: 'File', width: 220, readOnly: true, format: (v, r) => r.nama_file || '', html: (v, r) => v ? `<a href="${esc(v)}" target="_blank" rel="noopener" class="file-link">${icon('file', 14)}${esc(r.nama_file)}</a>` : '' },
          { key: 'nilai', title: 'Nilai', width: 70, align: 'center', cls: 'num', validate: v => v !== '' && v != null && (num(v) === null || num(v) < 0 || num(v) > 100) ? 'Nilai 0–100' : null },
          { key: 'komentar', title: 'Komentar', width: 240 }
        ],
        data: rows, rowNumbers: true, allowInsert: false, height: '55vh',
        onChange: () => updateSaveBtn($('#sd-save'), grid.getDirty().length)
      });
    } else if (!grid.editing) {
      // perbarui kolom status tanpa membuang nilai yang sedang diketik
      const map = {}; rows.forEach(r => { map[r.id_siswa] = r; });
      grid.getData().forEach(r => { const n = map[r.id_siswa]; if (!n) return; ['status', 'waktu', 'file', 'nama_file'].forEach(k => { r[k] = n[k]; }); if (!r.__chg) { r.nilai = n.nilai; r.komentar = n.komentar; } });
      grid.renderBody();
    }
  };

  const poll = async () => {
    if (!alive) return;
    clearTimeout(timer);
    if (document.visibilityState === 'visible') {
      try {
        const r = await Api.call('monitorSesi', { id_sesi: id }, { retries: 0 });
        mon = r.data; Store.set('mon:' + id, mon);
        if (alive) { paintDenah(); paintTugas(); }
      } catch (e) { /* diam: dicoba lagi */ }
    }
    if (alive && sesiStatus(s).k === 'ON') timer = setTimeout(poll, APP.POLL_MONITOR_MS);
  };
  const onVis = () => { if (document.visibilityState === 'visible') poll(); };
  document.addEventListener('visibilitychange', onVis);

  const bind = () => {
    paintDenah(); paintMateri(); paintTugas();
    $('#sd-link').onclick = async () => { await copyText(siswaLink()); toast('Link halaman siswa tersalin'); };
    $('#sd-edit').onclick = () => sesiForm(s);
    $('#sd-del').onclick = async () => {
      if (!await confirmBox('Hapus sesi', 'Sesi dan daftar materinya akan dihapus. Tugas yang sudah dikumpulkan tetap ada di Drive. Lanjutkan?', 'Hapus', true)) return;
      try { await Api.call('deleteSesi', { id_sesi: id }); data.sesi = data.sesi.filter(x => x.id_sesi !== id); Store.set('sesi', data); toast('Sesi dihapus'); location.hash = '#/sesi'; } catch (err) { toast(err.message, 'error'); }
    };
    const st = $('#sd-start') || $('#sd-stop');
    st.onclick = e => withBusy(e.currentTarget, async () => { s = await setSesiStatus(s, $('#sd-start') ? 'AKTIF' : 'DITUTUP'); data = Store.get('sesi'); shell(); poll(); });
    $('#sd-denah').addEventListener('click', async e => {
      const b = e.target.closest('.seat[data-id]'); if (!b || !b.dataset.id) return;
      const sw = siswa().find(x => x.id_siswa === b.dataset.id);
      const masuk = b.classList.contains('lit');
      if (!sw || !await confirmBox(masuk ? 'Reset login' : 'Buka kunci', masuk
        ? `Reset login ${sw.nama}? Siswa bisa masuk lagi dari komputer lain.`
        : `${sw.nama} belum masuk. Buka kunci bila ia terkunci karena salah kode kursi 5 kali?`, masuk ? 'Reset' : 'Buka kunci')) return;
      try { const r = await Api.call('resetLogin', { id_sesi: id, id_siswa: sw.id_siswa }); mon.login = r.data; paintDenah(); toast('Login ' + sw.nama + ' direset'); } catch (err) { toast(err.message, 'error'); }
    });
    $('#sd-absen').onclick = () => {
      State.absenPrefill = { id_kelas: s.id_kelas, tanggal: s.tanggal || todayISO(), hadir: Object.keys(mon.login || {}), id_sesi: id };
      location.hash = '#/absensi';
    };
    $('#sd-file').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      if (f.size > APP.MAX_UPLOAD_MB * 1048576) return toast(`File lebih dari ${APP.MAX_UPLOAD_MB} MB`, 'error');
      toast('Mengunggah ' + f.name + '…', 'info', 2000);
      try {
        const r = await Api.call('uploadMateri', { id_sesi: id, tipe: 'FILE', nama: f.name, mime: f.type, base64: await fileToBase64(f) }, { retries: 1 });
        data.materi.push(r.data); Store.set('sesi', data); paintMateri(); toast('Materi terunggah');
      } catch (err) { toast(err.message, 'error'); }
    };
    $('#sd-addlink').onclick = () => modal({
      title: 'Tambah Link Materi',
      body: `<label class="field"><span>Nama materi</span><input class="input" id="ml-nama" placeholder="Contoh: Video Mengetik 10 Jari"></label><label class="field"><span>Link (URL)</span><input class="input" id="ml-url" type="url" placeholder="https://…"></label>`,
      actions: [{ label: 'Batal' }, { label: 'Tambah', cls: 'btn-primary', onClick: btn => withBusy(btn, async () => {
        const url = $('#ml-url').value.trim();
        if (!/^https?:\/\//.test(url)) { toast('Link harus diawali https://', 'error'); return false; }
        try { const r = await Api.call('uploadMateri', { id_sesi: id, tipe: 'LINK', nama: $('#ml-nama').value.trim() || url, url }); data.materi.push(r.data); Store.set('sesi', data); paintMateri(); toast('Link ditambahkan'); }
        catch (err) { toast(err.message, 'error'); return false; }
      }) }]
    });
    $('#sd-materi').addEventListener('click', async e => {
      const b = e.target.closest('[data-delm]'); if (!b) return;
      if (!await confirmBox('Hapus materi', 'Hapus materi ini dari sesi?', 'Hapus', true)) return;
      try { await Api.call('deleteMateri', { id_materi: b.dataset.delm }); data.materi = data.materi.filter(m => m.id_materi !== b.dataset.delm); Store.set('sesi', data); paintMateri(); } catch (err) { toast(err.message, 'error'); }
    });
    if ($('#sd-grid')) {
      $('#sd-tampil').onchange = async e => {
        const on = e.target.checked;
        if (!s.id_penilaian) return;
        try { await Api.call('toggleTampil', { id_penilaian: s.id_penilaian, tampil: on }); D.patch('penilaian', l => l.map(p => p.id_penilaian === s.id_penilaian ? Object.assign(p, { tampil_ke_siswa: on ? 'TRUE' : 'FALSE' }) : p));
          toast(!on ? 'Nilai tugas disembunyikan dari siswa' : isTrue(D.settings().siswa_lihat_nilai) ? 'Nilai tugas kini terlihat oleh siswa' : 'Ditandai tampil — tapi sakelar utama "Siswa bisa melihat nilai" di Bank Nilai masih MATI', on && !isTrue(D.settings().siswa_lihat_nilai) ? 'warn' : 'success', 5000); }
        catch (err) { e.target.checked = !on; toast(err.message, 'error'); }
      };
      $('#sd-copy').onclick = async () => { await copyText(grid.allTSV(true)); toast('Daftar tugas tersalin'); };
      $('#sd-save').onclick = e => withBusy(e.currentTarget, async () => {
        if (hasGridErrors($('#sd-grid'))) return;
        const rows = grid.getDirty().map(r => ({ id_sesi: id, id_siswa: r.id_siswa, nilai: r.nilai ?? '', komentar: r.komentar || '' }));
        try {
          await Api.call('nilaiTugas', { rows });
          rows.forEach(r => { if (mon.kumpul[r.id_siswa]) Object.assign(mon.kumpul[r.id_siswa], { nilai: r.nilai, komentar: r.komentar, dinilai: r.nilai !== '' ? 'TRUE' : 'FALSE' }); });
          Store.del('nilai:' + D.periodeAktif().id_periode);
          grid.markClean(); updateSaveBtn($('#sd-save'), 0); toast('Nilai tugas tersimpan & masuk Bank Nilai');
        } catch (err) { toast(err.message, 'error'); }
      });
    }
  };

  const boot = () => { shell(); poll(); };
  if (s) boot(); else el.innerHTML = skeleton(4);
  swr('sesi', async () => (await Api.call('getSesi')).data, d => {
    data = d; const ns = d.sesi.find(x => x.id_sesi === id);
    if (!ns) { el.innerHTML = errorBox('Sesi tidak ditemukan.'); return; }
    const changed = !s || JSON.stringify(ns) !== JSON.stringify(s);
    s = ns;
    if (changed && !(grid && grid.isDirty())) { grid = null; boot(); } else paintMateri();
  }).catch(err => { if (!s) el.innerHTML = errorBox(err.message); });

  return {
    isDirty: () => !!grid && grid.isDirty(),
    destroy() { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', onVis); }
  };
}

/* ============================================================
 *  BANK NILAI
 * ============================================================ */
const JENIS = ['TUGAS', 'KUIS', 'PRAKTIK', 'ULANGAN', 'ASTS', 'ASAS', 'LAINNYA'];
const SUMBER = [['MANUAL', 'Input manual'], ['QUIZIZZ', 'Quizizz / aplikasi kuis'], ['UPLOAD', 'Upload tugas']];

/** Catat nilai yang baru disimpan ke peta nilai & cache lokal (agar Bank Nilai langsung terbaru). */
function catatNilaiLokal(per, rows, nilaiMap) {
  rows.forEach(x => { const k = x.id_penilaian + '|' + x.id_siswa; if (x.nilai === '') delete nilaiMap[k]; else nilaiMap[k] = x.nilai; });
  const cache = Store.get('nilai:' + per.id_periode) || { nilai: [] };
  const m = {}; (cache.nilai || []).forEach(([p, s, v]) => { m[p + '|' + s] = v; });
  rows.forEach(x => { const k = x.id_penilaian + '|' + x.id_siswa; if (x.nilai === '') delete m[k]; else m[k] = x.nilai; });
  Store.set('nilai:' + per.id_periode, { id_periode: per.id_periode, nilai: Object.keys(m).map(k => [...k.split('|'), m[k]]) });
}

function loadNilai(idPeriode, onData) {
  return swr('nilai:' + idPeriode, async () => (await Api.call('getNilai', { id_periode: idPeriode })).data, d => {
    const map = {}; (d.nilai || []).forEach(([p, s, v]) => { map[p + '|' + s] = v; });
    onData(map);
  });
}

PAGES.nilai = {
  title: 'Bank Nilai', sub: 'Semua nilai (tugas, kuis, Quizizz, ASTS, ASAS) dalam satu spreadsheet', periode: true,
  render(el, _, ctx = {}) {
    const fixed = ctx.kelasId;
    let kelasId = fixed || lastKelas();
    const per = D.periodeAktif();
    let nilaiMap = null, grid = null;
    el.innerHTML = `<div class="card">
      <div class="toolbar">
        ${fixed ? '' : kelasStep('nl-kelas', kelasId)}
        <span class="grow"></span>
        <button class="btn btn-soft btn-sm" id="nl-addcol">${icon('plus', 16)}<span>Kolom nilai</span></button>
        <button class="btn btn-ghost btn-sm" id="nl-quiz">${icon('copy', 16)}<span>Tempel Nama + Nilai</span></button>
        <button class="btn btn-ghost btn-sm" id="nl-copy">${icon('copy', 16)}<span>Salin</span></button>
        <button class="btn btn-ghost btn-sm" id="nl-xls">${icon('download', 16)}<span>Excel</span></button>
        ${saveBtn('nl-save')}
      </div>
      <div class="lihat-bar" id="nl-lihat"></div>
      <div class="hint">${icon('info', 16)}<span>Periode: <b>${esc(per.label || '-')}</b>. Klik ikon ${icon('edit', 14)} di judul kolom untuk mengubah/menghapus kolom.</span></div>
      ${cariUrutHtml('nl', Store.get('urutSiswa') || 'absen')}
      <div class="kosong-bar hidden" id="nl-kosong"></div>
      <div id="nl-grid">${skeleton(4)}</div>${gridHint()}</div>`;

    const kelas = () => D.kelasById(kelasId) || {};
    const pens = () => D.penilaian(per.id_periode, kelas());
    saklarNilaiSiswa($('#nl-lihat'), () => grid && grid.setColumns(cols()));
    let urut = Store.get('urutSiswa') || 'absen', cari = '';
    let urutNilai = null; // { key, dir: 'desc' | 'asc' } — urut menurut nilai satu kolom
    /** Urutkan menurut nilai kolom; nilai kosong selalu di bawah, nilai sama → urutan dasar. */
    const terapkanUrut = list => {
      const a = urutSiswa(list, urut);
      if (!urutNilai) return a;
      const k = urutNilai.key, arah = urutNilai.dir === 'asc' ? 1 : -1;
      return a.map((r, i) => [r, i]).sort(([x, i], [y, j]) => {
        const vx = num(x[k]), vy = num(y[k]);
        if (vx === null || vy === null) return (vx === null) - (vy === null) || i - j;
        return (vx - vy) * arah || i - j;
      }).map(p => p[0]);
    };
    const rowsData = () => terapkanUrut(D.anggota(kelasId, per).map((s, i) => {
      const r = { id_siswa: s.id_siswa, no: i + 1, nama: s.nama, no_absen: s.no_absen || String(i + 1), no_duduk: s.no_duduk || '', nis: s.nis, nisn: s.nisn };
      pens().forEach(p => { r[p.id_penilaian] = nilaiMap[p.id_penilaian + '|' + s.id_siswa] ?? ''; });
      return r;
    }));
    const cols = () => [
      { key: 'no', title: 'No', width: 44, align: 'center', readOnly: true },
      { key: 'nama', title: 'Nama Siswa', width: 220, readOnly: true, html: (v, r) => esc(v) + (r.no_duduk ? `<span class="nm-kursi">${esc(r.no_duduk)}</span>` : '') },
      ...pens().map(p => {
        const tp = D.tpById(p.id_tp);
        const max = num(p.nilai_maks) || 100;
        return {
          key: p.id_penilaian, title: p.judul, width: 112, align: 'center', cls: 'num',
          cellClass: v => (v === '' || v == null) ? 'kosong' : '',
          validate: v => v !== '' && v != null && (num(v) === null || num(v) < 0 || num(v) > max) ? `Nilai harus angka 0–${max}` : null,
          headerHtml: () => `<div class="ph"><span class="ph-title" title="${esc(p.judul)}">${esc(p.judul)}</span>
            <span class="ph-meta"><span class="tag tag-${p.jenis.toLowerCase()}">${esc(p.jenis)}</span>${tp ? `<span class="tag">${esc(tp.kode)}</span>` : ''}${!p.id_kelas ? '<span class="tag" title="Berlaku untuk semua rombel">semua</span>' : ''}</span>
            <span class="ph-act"><button class="btn-icon xs ${urutNilai && urutNilai.key === p.id_penilaian ? 'on' : ''}" data-sortcol="${p.id_penilaian}" aria-label="Urutkan menurut ${esc(p.judul)}" title="${urutNilai && urutNilai.key === p.id_penilaian ? (urutNilai.dir === 'desc' ? 'Tertinggi di atas — klik: terendah di atas' : 'Terendah di atas — klik: kembali ke urutan biasa') : 'Urutkan: nilai tertinggi di atas'}">${icon(urutNilai && urutNilai.key === p.id_penilaian ? (urutNilai.dir === 'desc' ? 'sortdown' : 'sortup') : 'sortnone', 14)}</button><button class="btn-icon xs" data-eye="${p.id_penilaian}" aria-label="${isTrue(p.tampil_ke_siswa) ? 'Sembunyikan dari siswa' : 'Tampilkan ke siswa'}" title="${isTrue(p.tampil_ke_siswa) ? 'Terlihat siswa — klik untuk sembunyikan' : 'Tersembunyi — klik untuk tampilkan ke siswa'}">${icon(isTrue(p.tampil_ke_siswa) ? 'eye' : 'eyeoff', 14)}</button><button class="btn-icon xs" data-editcol="${p.id_penilaian}" aria-label="Ubah kolom ${esc(p.judul)}">${icon('edit', 14)}</button></span></div>`
        };
      })
    ];
    const footer = data => {
      const ps = pens(); if (!ps.length) return [];
      return [[{ v: 'Rata-rata', span: 2, cls: 'ft-label', align: 'center' }, ...ps.map(p => {
        const v = data.map(r => num(r[p.id_penilaian])).filter(x => x !== null);
        return { v: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : '', align: 'center', cls: 'num' };
      })], [{ v: 'Belum diisi', span: 2, cls: 'ft-label', align: 'center' }, ...ps.map(p => {
        const k = data.filter(r => r[p.id_penilaian] === '' || r[p.id_penilaian] == null).length;
        return { v: k ? k + ' siswa' : '✓ lengkap', align: 'center', cls: k ? 'ft-kosong' : 'ft-lengkap' };
      })]];
    };
    // Tanda nilai kosong: hitung, tampilkan, dan lompat ke sel kosong berikutnya
    const kosongList = () => {
      if (!grid) return [];
      const out = [];
      // urut per kolom (guru biasanya mengisi satu kolom dari atas ke bawah)
      grid.cols.forEach((c, ci) => { if (c.cellClass) grid.getData().forEach((r, ri) => { if (r[c.key] === '' || r[c.key] == null) out.push([ri, ci]); }); });
      return out;
    };
    const paintKosong = () => {
      const box = $('#nl-kosong'); if (!box) return;
      const k = kosongList();
      box.classList.toggle('hidden', !k.length);
      if (!k.length) { box.innerHTML = ''; return; }
      const siswa = new Set(k.map(x => x[0])).size;
      box.innerHTML = `${icon('alert', 16)}<span><b>${k.length} nilai belum diisi</b> (${siswa} siswa) — ditandai kuning. Tetap bisa disimpan.</span>
        <button class="btn btn-ghost btn-sm" id="nl-lompat">${icon('right', 16)}<span>Lompat ke yang kosong</span></button>`;
      $('#nl-lompat').onclick = () => {
        const f = grid.focus || { r: -1, c: -1 };
        const next = k.find(([r, c]) => c > f.c || (c === f.c && r > f.r)) || k[0];
        grid.select(next[0], next[1]); grid.sink && grid.sink.focus({ preventScroll: true });
      };
    };
    const build = () => {
      if (!nilaiMap) return;
      if (!grid) {
        grid = new Grid($('#nl-grid'), {
          columns: cols(), data: rowsData(), freeze: 2, allowInsert: false, rowNumbers: false, height: '62vh', footer,
          rowClass: r => !cari.trim() ? '' : (cocokSiswa(r, cari) ? 'row-hit' : 'row-dim'),
          emptyText: 'Belum ada siswa di kelas ini.',
          onChange: () => { updateSaveBtn($('#nl-save'), countChanges()); paintKosong(); }
        });
      } else { grid.setColumns(cols()); }
      paintKosong();
    };
    const countChanges = () => grid ? grid.getDirty().reduce((n, r) => n + Object.keys(r.__chg || {}).length, 0) : 0;
    const reload = () => { grid && grid.setColumns(cols()); grid && grid.setData(rowsData()); updateSaveBtn($('#nl-save'), 0); paintKosong(); };

    loadNilai(per.id_periode, map => {
      if (grid && grid.isDirty()) return;
      nilaiMap = map;
      if (!grid) build(); else reload();
    }).catch(err => { $('#nl-grid').innerHTML = errorBox(err.message); });

    // Cari live & urutkan
    const hits = () => grid ? grid.getData().map((r, i) => cocokSiswa(r, cari) ? i : -1).filter(i => i >= 0) : [];
    const kolomNilai = r => {
      const f = grid.focus; if (f && f.c >= 2) return f.c;
      const row = grid.getData()[r]; const ci = grid.cols.findIndex(c => c.cellClass && (row[c.key] === '' || row[c.key] == null));
      return ci >= 0 ? ci : 2;
    };
    const keHasil = (lanjut) => {
      const h = hits(); if (!cari.trim() || !h.length) return;
      const f = grid.focus;
      const r = lanjut && f ? (h.find(i => i > f.r) ?? h[0]) : h[0];
      grid.select(r, kolomNilai(r));
      // taruh baris hasil di tengah tabel (tidak tertutup judul/kaki tabel yang menempel)
      const td = grid._td(r, grid.focus.c), w = grid.wrap;
      if (td && w) w.scrollTop = Math.max(0, td.offsetTop - w.clientHeight / 2);
      return r;
    };
    const cariInp = $('#nl-cari');
    const tampilCari = () => {
      if (!grid) return;
      grid.renderBody();
      const h = hits();
      $('#nl-info').textContent = cari.trim() ? (h.length ? `${h.length} siswa cocok · Enter = isi nilainya` : 'Tidak ada yang cocok') : '';
    };
    cariInp.oninput = () => { cari = cariInp.value; tampilCari(); keHasil(false); };
    cariInp.onkeydown = e => {
      if (e.key === 'Escape') { cari = ''; cariInp.value = ''; tampilCari(); }
      if (e.key === 'Enter') { e.preventDefault(); if (cari.trim() && hits().length) { if (!grid.focus) keHasil(false); grid.sink && grid.sink.focus({ preventScroll: true }); } }
    };
    const urutkanUlang = () => {
      $$('#nl-urut .seg-btn', el).forEach(x => x.classList.toggle('active', !urutNilai && x.dataset.urut === urut));
      const chip = $('#nl-urutnilai'), p = urutNilai && D.b.penilaian.find(x => x.id_penilaian === urutNilai.key);
      if (chip) chip.innerHTML = p ? `<button type="button" class="chip-urut" id="nl-urutnilai-x" title="Hapus urutan nilai">${icon(urutNilai.dir === 'desc' ? 'sortdown' : 'sortup', 14)}<span>${esc(p.judul)}: ${urutNilai.dir === 'desc' ? 'tertinggi' : 'terendah'} di atas</span>${icon('x', 13)}</button>` : '';
      $('#nl-urutnilai-x') && ($('#nl-urutnilai-x').onclick = () => { urutNilai = null; urutkanUlang(); });
      if (!grid) return;
      const sorted = terapkanUrut(grid.getData());
      grid.data.splice(0, grid.data.length, ...sorted);
      grid.anchor = grid.focus = null; grid.setColumns(cols()); paintKosong();
    };
    $('#nl-info').insertAdjacentHTML('beforebegin', '<span id="nl-urutnilai"></span>');
    $$('#nl-urut [data-urut]', el).forEach(b => b.onclick = () => {
      urut = b.dataset.urut; Store.set('urutSiswa', urut); urutNilai = null; urutkanUlang();
    });

    const sel = $('#nl-kelas');
    bindKelasStep(el);
    sel && (sel.onchange = async () => {
      if (grid && grid.isDirty() && !await confirmBox('Perubahan belum disimpan', 'Ganti kelas dan buang perubahan?', 'Buang', true)) { sel.value = kelasId; return; }
      kelasId = rememberKelas(sel.value); reload();
    });

    $('#nl-grid').addEventListener('click', async e => {
      const eye = e.target.closest('[data-eye]'), ed = e.target.closest('[data-editcol]'), so = e.target.closest('[data-sortcol]');
      if (so) {
        const key = so.dataset.sortcol;
        urutNilai = !urutNilai || urutNilai.key !== key ? { key, dir: 'desc' } : urutNilai.dir === 'desc' ? { key, dir: 'asc' } : null;
        urutkanUlang(); return;
      }
      if (eye) {
        const p = D.b.penilaian.find(x => x.id_penilaian === eye.dataset.eye);
        const on = !isTrue(p.tampil_ke_siswa);
        try { await Api.call('toggleTampil', { id_penilaian: p.id_penilaian, tampil: on }); D.patch('penilaian', l => l.map(x => x.id_penilaian === p.id_penilaian ? Object.assign(x, { tampil_ke_siswa: on ? 'TRUE' : 'FALSE' }) : x)); grid.setColumns(cols()); toast(on ? `"${p.judul}" kini terlihat oleh siswa` : `"${p.judul}" disembunyikan dari siswa`); }
        catch (err) { toast(err.message, 'error'); }
      }
      if (ed) penilaianForm(D.b.penilaian.find(x => x.id_penilaian === ed.dataset.editcol), kelas(), per, reloadKeep);
    });
    const reloadKeep = deletedId => {
      if (deletedId) Object.keys(nilaiMap).forEach(k => { if (k.startsWith(deletedId + '|')) delete nilaiMap[k]; });
      grid.setColumns(cols());
      if (deletedId || !grid.isDirty()) grid.setData(rowsData());
      paintKosong();
    };
    $('#nl-addcol').onclick = () => penilaianForm(null, kelas(), per, () => { grid.setColumns(cols()); grid.getData().forEach(r => { pens().forEach(p => { if (r[p.id_penilaian] === undefined) r[p.id_penilaian] = ''; }); }); grid.renderBody(); });
    $('#nl-quiz').onclick = () => quizPaste(grid, pens(), D.anggota(kelasId, per));
    $('#nl-copy').onclick = async () => { await copyText(grid.allTSV(true)); toast('Tabel nilai tersalin'); };
    $('#nl-xls').onclick = () => {
      const c = cols(); const k = kelas();
      exportXlsx(`Bank Nilai ${k.nama_kelas} ${per.label}`, [{ name: k.nama_kelas, aoa: [['BANK NILAI ' + (D.settings().mata_pelajaran || 'TIK') + ' — ' + k.nama_kelas + ' — ' + per.label], [], c.map(x => x.title), c.map(x => { const p = D.b.penilaian.find(y => y.id_penilaian === x.key); return p ? [p.jenis, (D.tpById(p.id_tp) || {}).kode].filter(Boolean).join(' · ') : ''; }), ...grid.getData().map(r => c.map(x => r[x.key] ?? ''))] }]);
    };
    $('#nl-save').onclick = e => withBusy(e.currentTarget, async () => {
      if (hasGridErrors($('#nl-grid'))) return;
      const rows = [];
      grid.getDirty().forEach(r => Object.keys(r.__chg || {}).forEach(k => rows.push({ id_penilaian: k, id_siswa: r.id_siswa, nilai: r[k] ?? '' })));
      try {
        await Api.call('saveNilai', { rows });
        catatNilaiLokal(per, rows, nilaiMap);
        grid.markClean(); updateSaveBtn($('#nl-save'), 0);
        const sisa = kosongList().length;
        toast(`${rows.length} nilai tersimpan` + (sisa ? ` · masih ${sisa} nilai kosong` : ''), sisa ? 'warn' : 'success', sisa ? 4000 : 2500);
      } catch (err) { toast(err.message, 'error'); }
    });
    return { isDirty: () => !!grid && grid.isDirty() };
  }
};

/** Form tambah/ubah kolom penilaian. */
function penilaianForm(p, kelas, per, done) {
  const edit = !!p;
  p = p || { jenis: 'TUGAS', sumber: 'MANUAL', tanggal: todayISO(), nilai_maks: '100', id_kelas: kelas.id_kelas };
  const m = modal({
    title: edit ? 'Ubah Kolom Nilai' : 'Tambah Kolom Nilai',
    body: `<div class="form-grid">
      <label class="field span-2"><span>Judul</span><input class="input" id="pf-judul" value="${esc(p.judul || '')}" placeholder="Contoh: Kuis Perangkat Keras"></label>
      <label class="field"><span>Jenis</span><select class="input" id="pf-jenis">${JENIS.map(j => `<option ${j === p.jenis ? 'selected' : ''}>${j}</option>`).join('')}</select></label>
      <label class="field"><span>Sumber</span><select class="input" id="pf-sumber">${SUMBER.map(([v, l]) => `<option value="${v}" ${v === p.sumber ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field span-2"><span>TP</span><select class="input" id="pf-tp"><option value="">— tanpa TP —</option>${D.tp(kelas.level).map(t => `<option value="${t.id_tp}" ${t.id_tp === p.id_tp ? 'selected' : ''}>${esc(t.kode)} — ${esc(String(t.deskripsi || '').slice(0, 70))}</option>`).join('')}</select></label>
      <label class="field"><span>Tanggal</span><input type="date" class="input" id="pf-tgl" value="${esc(p.tanggal || '')}"></label>
      <label class="field"><span>Nilai maksimal</span><input type="number" class="input" id="pf-max" value="${esc(p.nilai_maks || '100')}" min="1"></label>
      <fieldset class="field span-2 radios"><legend>Berlaku untuk</legend>
        <label class="check"><input type="radio" name="pf-scope" value="kelas" ${p.id_kelas ? 'checked' : ''}><span>Hanya ${esc(kelas.nama_kelas)}</span></label>
        <label class="check"><input type="radio" name="pf-scope" value="level" ${!p.id_kelas ? 'checked' : ''}><span>Semua rombel kelas ${esc(kelas.level)}</span></label>
      </fieldset></div>`,
    actions: [
      ...(edit ? [{ label: 'Hapus kolom', cls: 'btn-ghost danger', icon: 'trash', onClick: async btn => {
        if (!await confirmBox('Hapus kolom nilai', `Kolom "${p.judul}" beserta semua nilainya akan dihapus.`, 'Hapus', true)) return false;
        try { await Api.call('saveRows', { table: 'Penilaian', rows: [], deletes: [p.id_penilaian] }); D.patch('penilaian', l => l.filter(x => x.id_penilaian !== p.id_penilaian)); toast('Kolom dihapus'); done(p.id_penilaian); }
        catch (err) { toast(err.message, 'error'); return false; }
      } }] : []),
      { label: 'Batal' },
      { label: edit ? 'Simpan' : 'Tambah', cls: 'btn-primary', icon: 'check', onClick: btn => withBusy(btn, async () => {
        const judul = $('#pf-judul').value.trim();
        if (!judul) { toast('Judul wajib diisi', 'error'); return false; }
        const scope = $('input[name=pf-scope]:checked').value;
        const row = Object.assign({}, p, {
          id_penilaian: p.id_penilaian || uid('PN'), id_periode: p.id_periode || per.id_periode, level: String(kelas.level),
          id_kelas: scope === 'kelas' ? kelas.id_kelas : '', judul, jenis: $('#pf-jenis').value, sumber: $('#pf-sumber').value,
          id_tp: $('#pf-tp').value, tanggal: $('#pf-tgl').value, nilai_maks: $('#pf-max').value || '100', tampil_ke_siswa: p.tampil_ke_siswa || 'FALSE', id_sesi: p.id_sesi || ''
        });
        try {
          await Api.call('saveRows', { table: 'Penilaian', rows: [row], deletes: [] });
          D.patch('penilaian', l => l.filter(x => x.id_penilaian !== row.id_penilaian).concat(row));
          toast(edit ? 'Kolom diperbarui' : 'Kolom nilai ditambahkan'); done();
        } catch (err) { toast(err.message, 'error'); return false; }
      }) }
    ]
  });
  return m;
}

/** Tempel daftar "Nama  Nilai" (mis. hasil Quizizz) lalu cocokkan otomatis ke nama siswa. */
function quizPaste(grid, pens, siswa) {
  if (!grid) return;
  if (!pens.length) return toast('Buat kolom nilai dulu.', 'info');
  const normal = s => String(s || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const match = name => {
    const n = normal(name); if (!n) return null;
    let best = null, score = 0;
    siswa.forEach(s => {
      const t = normal(s.nama);
      if (t === n) { best = s; score = 2; return; }
      const a = new Set(n.split(' ')), b = new Set(t.split(' '));
      const inter = [...a].filter(x => b.has(x) || [...b].some(y => y.startsWith(x) && x.length >= 3)).length;
      const sc = inter / Math.max(a.size, 1);
      if (sc > score) { score = sc; best = s; }
    });
    return score >= 0.5 ? best : null;
  };
  const parseScore = v => {
    v = String(v || '').trim();
    let m = v.match(/^(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)$/);
    if (m) return Math.round(num(m[1]) * 100 / num(m[2]));
    m = v.match(/^(\d+(?:[.,]\d+)?)\s*%?$/);
    return m ? num(m[1]) : null;
  };
  let parsed = [];
  const md = modal({
    title: 'Tempel Nama + Nilai (Quizizz, Google Form, dll)', wide: true,
    body: `<div class="form-grid">
      <label class="field span-2"><span>Kolom tujuan</span><select class="input" id="qz-col">${pens.map(p => `<option value="${p.id_penilaian}">${esc(p.judul)} (${esc(p.jenis)})</option>`).join('')}</select></label>
      <label class="field span-2"><span>Tempel di sini (salin 2 kolom dari Excel: Nama lalu Nilai)</span><textarea class="input mono" id="qz-text" rows="6" placeholder="Ahmad Fauzi&#9;85&#10;Siti Aisyah&#9;90"></textarea></label>
    </div><div id="qz-prev"></div>`,
    actions: [{ label: 'Batal' }, { label: 'Masukkan ke tabel', cls: 'btn-primary', icon: 'check', onClick: () => {
      const col = $('#qz-col').value; const ci = grid.cols.findIndex(c => c.key === col);
      const batch = [];
      $$('#qz-prev select').forEach((s, i) => {
        if (!s.value || parsed[i].v === null) return;
        const r = grid.getData().findIndex(x => x.id_siswa === s.value);
        if (r >= 0) grid.setCell(r, ci, String(parsed[i].v), batch);
      });
      grid._commitBatch(batch, true);
      toast(`${batch.length} nilai dimasukkan. Klik Simpan untuk menyimpan.`, 'info', 3500);
    } }]
  });
  const prev = () => {
    const rows = parseTSV($('#qz-text').value).filter(r => r.some(x => x.trim()));
    parsed = rows.map(r => {
      const nums = r.map(parseScore);
      const vi = nums.map((x, i) => x !== null ? i : -1).filter(i => i >= 0).pop();
      const name = r.filter((x, i) => i !== vi && parseScore(x) === null).join(' ');
      return { name, v: vi != null ? nums[vi] : null, s: match(name) };
    }).filter(x => x.name);
    const ok = parsed.filter(x => x.s).length;
    $('#qz-prev').innerHTML = parsed.length ? `<p class="small"><b>${ok}</b> dari ${parsed.length} nama cocok otomatis. Periksa yang berwarna kuning.</p>
      <div class="qz-table"><table class="mini-table"><thead><tr><th>Nama ditempel</th><th>Nilai</th><th>Siswa</th></tr></thead><tbody>${parsed.map(x => `<tr class="${x.s ? '' : 'warn'}"><td>${esc(x.name)}</td><td>${x.v ?? '<span class="muted">?</span>'}</td><td><select class="input sm"><option value="">— lewati —</option>${siswa.map(s => `<option value="${s.id_siswa}" ${x.s && x.s.id_siswa === s.id_siswa ? 'selected' : ''}>${esc(s.nama)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>` : '';
  };
  $('#qz-text', md.el).addEventListener('input', debounce(prev, 200));
}

/* ============================================================
 *  NILAI RAPOR — susunan kolom, rumus NR, pratinjau, kirim
 * ============================================================ */
PAGES.rapor = {
  title: 'Nilai Rapor', sub: 'Pilih nilai untuk Materi 1…n, ASTS, ASAS, NR — lalu kirim ke wali kelas', periode: true,
  render(el, _, ctx = {}) {
    const per = D.periodeAktif();
    const adaNR = isTrue(per.ada_nr);
    const fixedK = ctx.kelasId ? D.kelasById(ctx.kelasId) : null;
    let level = fixedK ? String(fixedK.level) : (Store.get('raporLevel') || D.levels()[0]);
    let kolom = [], rumus = {}, base = '', nilaiMap = null, kiriman = [];
    let tabK = fixedK ? fixedK.id_kelas : null;
    let ubah = null;                                   // koreksi yang sedang diedit untuk tabK
    let urutR = Store.get('raporUrut') || 'no', cariR = '';
    const korDirty = () => !!ubah && JSON.stringify(ubah) !== JSON.stringify(koreksiKelas(per, tabK));
    const bolehPindah = async () => !korDirty() || await confirmBox('Koreksi belum disimpan', 'Pindah kelas dan buang koreksi nilai yang belum disimpan?', 'Buang', true);

    el.innerHTML = `
      ${fixedK ? '' : `<div class="toolbar card-flat"><div class="seg">${D.levels().map(lv => `<button class="seg-btn ${lv === level ? 'active' : ''}" data-lv="${lv}">Kelas ${lv}</button>`).join('')}</div><span class="grow"></span><span class="muted small">Periode: <b>${esc(per.label || '-')}</b> ${adaNR ? '' : '· STS (tanpa NR)'}</span></div>`}
      <div class="rapor-layout">
        <section class="card" id="rp-susun"></section>
        <section class="card" id="rp-prev"></section>
      </div>`;

    const loadSusunan = () => {
      kolom = (D.b.susunan || []).filter(r => r.id_periode === per.id_periode && String(r.level) === level)
        .sort((a, b) => num(a.urutan) - num(b.urutan))
        .map(r => ({ label_kolom: r.label_kolom, tipe: r.tipe, id_tp: r.id_tp, sumber: String(r.sumber_penilaian || '').split(',').filter(Boolean), metode_gabung: r.metode_gabung || 'RATA2' }));
      if (!adaNR) kolom = kolom.filter(k => k.tipe !== 'ASAS');
      rumus = Object.assign({ metode: 'RATA2', bobot_materi: '50', bobot_asts: '25', bobot_asas: '25' },
        (D.b.rumus || []).find(r => r.id_periode === per.id_periode && String(r.level) === level) || {});
      base = JSON.stringify([kolom, rumus]);
      if (!tabK || String((D.kelasById(tabK) || {}).level) !== level) tabK = (D.kelasByLevel(level)[0] || {}).id_kelas;
    };
    const dirty = () => JSON.stringify([kolom, rumus]) !== base;
    const pensLevel = () => D.penilaian(per.id_periode).filter(p => String(p.level) === level);
    const relabel = () => { let i = 0; kolom.forEach(k => { if (k.tipe === 'MATERI' && (!k.label_kolom || /^Materi \d+$/.test(k.label_kolom))) k.label_kolom = 'Materi ' + (++i); else if (k.tipe === 'MATERI') i++; }); };

    const drawSusun = () => {
      const pens = pensLevel();
      const kname = id => id ? ((D.kelasById(id) || {}).nama_kelas || '') : 'semua rombel';
      $('#rp-susun').innerHTML = `
        <div class="card-head"><h3>${icon('layers', 18)} Susunan Kolom — Kelas ${esc(level)}</h3><div class="btn-row">${saveBtn('rp-save', 'Simpan Susunan')}<button class="btn-icon" id="rp-hide-susun" title="Sembunyikan susunan kolom (tabel jadi lebar)" aria-label="Sembunyikan susunan kolom">${icon('left', 18)}</button></div></div>
        <div class="toolbar wrap">
          <button class="btn btn-soft btn-sm" id="rp-auto">${icon('target', 16)}<span>Isi otomatis per TP</span></button>
          <button class="btn btn-ghost btn-sm" data-add="MATERI">${icon('plus', 16)}<span>Materi</span></button>
          <button class="btn btn-ghost btn-sm" data-add="ASTS">${icon('plus', 16)}<span>ASTS</span></button>
          ${adaNR ? `<button class="btn btn-ghost btn-sm" data-add="ASAS">${icon('plus', 16)}<span>ASAS</span></button>` : ''}
          <button class="btn btn-ghost btn-sm" id="rp-copyfrom">${icon('copy', 16)}<span>Salin dari periode lain</span></button>
        </div>
        ${kolom.length ? '' : `<p class="muted small">Belum ada kolom. Klik <b>Isi otomatis per TP</b> atau tambah kolom satu per satu.</p>`}
        <ol class="kol-list">${kolom.map((k, i) => `<li class="kol-item tipe-${k.tipe.toLowerCase()}" data-i="${i}">
          <div class="kol-head">
            <span class="kol-badge">${k.tipe === 'MATERI' ? 'Materi' : k.tipe}</span>
            <input class="input sm kol-label" value="${esc(k.label_kolom)}" aria-label="Label kolom">
            <select class="input sm kol-metode" aria-label="Cara menggabung nilai"><option value="RATA2" ${k.metode_gabung === 'RATA2' ? 'selected' : ''}>Rata-rata</option><option value="MAKS" ${k.metode_gabung === 'MAKS' ? 'selected' : ''}>Tertinggi</option><option value="TERAKHIR" ${k.metode_gabung === 'TERAKHIR' ? 'selected' : ''}>Terakhir</option></select>
            <span class="grow"></span>
            <button class="btn-icon xs" data-up="${i}" aria-label="Naikkan">${icon('left', 14, 'rot90')}</button>
            <button class="btn-icon xs" data-down="${i}" aria-label="Turunkan">${icon('right', 14, 'rot90')}</button>
            <button class="btn-icon xs danger" data-rm="${i}" aria-label="Hapus kolom">${icon('trash', 14)}</button>
          </div>
          ${k.tipe === 'MATERI' ? `<select class="input sm kol-tp" aria-label="TP"><option value="">— TP —</option>${D.tp(level).map(t => `<option value="${t.id_tp}" ${t.id_tp === k.id_tp ? 'selected' : ''}>${esc(t.kode)} — ${esc(String(t.deskripsi || '').slice(0, 50))}</option>`).join('')}</select>` : ''}
          <div class="src-list">${pens.filter(p => k.tipe === 'MATERI' ? !['ASTS', 'ASAS'].includes(p.jenis) : p.jenis === k.tipe || k.sumber.includes(p.id_penilaian))
            .sort((a, b) => (b.id_tp === k.id_tp) - (a.id_tp === k.id_tp))
            .map(p => `<label class="src ${k.sumber.includes(p.id_penilaian) ? 'on' : ''} ${k.id_tp && p.id_tp === k.id_tp ? 'match' : ''}"><input type="checkbox" value="${p.id_penilaian}" ${k.sumber.includes(p.id_penilaian) ? 'checked' : ''}><span>${esc(p.judul)}</span><small>${esc(kname(p.id_kelas))}${p.id_tp ? ' · ' + esc((D.tpById(p.id_tp) || {}).kode || '') : ''}</small></label>`).join('') || `<small class="muted">Belum ada penilaian ${k.tipe === 'MATERI' ? '' : 'berjenis ' + k.tipe + ' '}di Bank Nilai.</small>`}</div>
        </li>`).join('')}</ol>
        ${adaNR ? `<div class="nr-box"><h4>${icon('settings', 16)} Rumus NR</h4>
          <div class="seg"><button class="seg-btn ${rumus.metode !== 'BOBOT' ? 'active' : ''}" data-nr="RATA2">Rata-rata semua kolom</button><button class="seg-btn ${rumus.metode === 'BOBOT' ? 'active' : ''}" data-nr="BOBOT">Bobot</button></div>
          ${rumus.metode === 'BOBOT' ? `<div class="bobot">
            <label class="field-inline"><span>Materi</span><input class="input sm" type="number" min="0" data-bobot="bobot_materi" value="${esc(rumus.bobot_materi)}"></label>
            <label class="field-inline"><span>ASTS</span><input class="input sm" type="number" min="0" data-bobot="bobot_asts" value="${esc(rumus.bobot_asts)}"></label>
            <label class="field-inline"><span>ASAS</span><input class="input sm" type="number" min="0" data-bobot="bobot_asas" value="${esc(rumus.bobot_asas)}"></label>
            <small class="muted">Rata-rata Materi × bobot + ASTS × bobot + ASAS × bobot, dibagi total bobot.</small></div>` : `<small class="muted">NR = rata-rata seluruh kolom (Materi, ASTS, ASAS), dibulatkan.</small>`}
        </div>` : `<p class="hint">${icon('info', 16)}<span>Periode <b>STS</b>: Daftar Nilai Rapor tanpa ASAS dan tanpa NR.</span></p>`}`;
      updateSaveBtn($('#rp-save'), dirty() ? 1 : 0);
    };

    const drawPrev = () => {
      const box = $('#rp-prev');
      const ks = fixedK ? [fixedK] : D.kelasByLevel(level);
      const st = id => kiriman.filter(x => x.id_periode === per.id_periode && x.id_kelas === id).sort((a, b) => num(b.versi) - num(a.versi))[0];
      const k = D.kelasById(tabK) || {};
      box.innerHTML = `
        <div class="card-head"><h3><button class="btn btn-soft btn-sm rp-show-susun" id="rp-show-susun" title="Tampilkan panel Susunan Kolom">${icon('layers', 16)}<span>Susunan Kolom</span></button>${icon('report', 18)} Pratinjau Daftar Nilai Rapor</h3>
          <div class="btn-row"><button class="btn btn-ghost btn-sm" id="rp-copy">${icon('copy', 16)}<span>Salin</span></button><button class="btn btn-ghost btn-sm" id="rp-xls">${icon('download', 16)}<span>Excel</span></button><button class="btn btn-primary btn-sm" id="rp-send">${icon('send', 16)}<span>Kirim ke Wali Kelas</span></button></div></div>
        <div class="tabs sm">${ks.map(x => { const s = st(x.id_kelas); return `<button class="tab ${x.id_kelas === tabK ? 'active' : ''}" data-tab="${x.id_kelas}">${esc(x.nama_kelas)} ${s ? (s.status === 'DITERIMA' ? `<span class="dot ok" title="Diterima"></span>` : `<span class="dot info" title="Terkirim"></span>`) : ''}</button>`; }).join('')}</div>
        <p class="muted small">Wali kelas: <b>${esc(k.nama_walas || '—')}</b> ${(() => { const s = st(tabK); return s ? `· Kiriman v${s.versi} ${s.status === 'DITERIMA' ? 'diterima ' + esc(String(s.waktu_terima).slice(0, 16)) : 'terkirim ' + esc(String(s.waktu_kirim).slice(0, 16))}` : '· belum dikirim'; })()}</p>
        ${(() => { const c = normCfg(per, level); return c.metode === 'NONE'
          ? `<p class="hint">${icon('info', 16)}<span>Sebelum mengirim, periksa kewajaran nilai semua kelas di <a href="#/normalisasi"><b>Normalisasi &amp; Cek Nilai</b></a>.</span></p>`
          : `<p class="hint warn">${icon('chart', 16)}<span>Normalisasi aktif: <b>${esc(NORMA_METODE[c.metode])}</b> · KKTP ${esc(c.kktp)}. Tabel di bawah sudah memakai nilai hasil normalisasi. Ubah di <a href="#/normalisasi"><b>Normalisasi &amp; Cek Nilai</b></a>.</span></p>`; })()}
        <div class="rp-tools">
          <label class="field-inline search"><span class="sr-only">Cari siswa</span>${icon('search', 16)}<input class="input" id="rp-cari" placeholder="Cari nama / NIS / NISN" autocomplete="off" value="${esc(cariR)}"></label>
          <label class="field-inline"><span>Urutkan</span><select class="input sm" id="rp-urut"></select></label>
          <span class="muted small" id="rp-cari-info"></span>
          <span class="grow"></span>
          <span class="muted small" id="rp-kor-info"></span>
          <button class="btn btn-ghost btn-sm hidden" id="rp-kor-reset">${icon('undo', 16)}<span>Hapus semua koreksi</span></button>
          ${saveBtn('rp-kor-save', 'Simpan Koreksi')}
        </div>
        <div id="rp-grid">${nilaiMap ? '' : skeleton(4)}</div>
        <p class="muted small rp-kor-hint">${icon('edit', 14)} Klik angka untuk <b>mengoreksi</b>, lalu <b>Simpan Koreksi</b> — nilai sumbernya di <b>Bank Nilai ikut diperbarui</b> (kolom gabungan: semua nilai sumber digeser sama besar). Koreksi NR langsung tetap hanya di rapor. Sel <span class="kor-swatch"></span> = belum disimpan / koreksi khusus rapor.</p>`;
      if (!nilaiMap) return;
      let hasil = hitung(tabK);
      if (!hasil.kolom.length) { $('#rp-grid').innerHTML = `<div class="empty-state">${icon('layers', 30)}<p>Susun kolom rapor dulu di panel Susunan Kolom.</p></div>`; $$('.rp-tools, .rp-kor-hint', box).forEach(x => x.classList.add('hidden')); }
      else {
        if (!ubah) ubah = JSON.parse(JSON.stringify(koreksiKelas(per, tabK)));
        const asli = {}; // nilai sebelum koreksi, per siswa
        const isiAsli = () => { const h0 = hitung(tabK, false); h0.rows.forEach(r => { const o = { nr: r.nr }; r.vals.forEach((v, i) => { o['v' + i] = v; }); asli[r.id_siswa] = o; }); };
        isiAsli();
        const labelOf = key => key === 'nr' ? 'NR' : hasil.kolom[+key.slice(1)].label;
        const spec = raporGridSpec(hasil);
        const dataOf = h => h.rows.map(r => { const o = { no: r.no, nis: r.nis, nisn: r.nisn, nama: r.nama, nr: r.nr ?? '', id_siswa: r.id_siswa, __kor: r.koreksi || {} }; r.vals.forEach((v, i) => { o['v' + i] = v ?? ''; }); return o; });
        const nilaiCol = c => Object.assign({}, c, {
          readOnly: false,
          validate: v => v !== '' && v != null && (num(v) === null || num(v) < 0 || num(v) > 100) ? 'Nilai harus angka 0–100' : null,
          cellClass: (v, row) => row.__kor && c.key in row.__kor ? 'koreksi' : '',
          html: (v, row) => row.__kor && c.key in row.__kor ? `<span title="Nilai hitungan: ${esc(row.__kor[c.key] ?? 'kosong')}">${esc(v)}</span>` : esc(v ?? '')
        });
        const cols = spec.cols.map(c => /^(v\d+|nr)$/.test(c.key) ? nilaiCol(c) : Object.assign({}, c, { readOnly: true }));
        // urutan & cari
        const opsiUrut = [['no', 'No absen'], ['nama', 'Nama (A–Z)']]
          .concat(hasil.adaNR ? [['nr-desc', 'NR tertinggi'], ['nr-asc', 'NR terendah']] : [])
          .concat(hasil.kolom.flatMap((k, i) => [['v' + i + '-desc', k.label + ' tertinggi'], ['v' + i + '-asc', k.label + ' terendah']]))
          .concat([['kor', 'Yang dikoreksi dulu']]);
        if (!opsiUrut.some(o => o[0] === urutR)) urutR = 'no';
        $('#rp-urut').innerHTML = opsiUrut.map(([v, l]) => `<option value="${v}" ${v === urutR ? 'selected' : ''}>${esc(l)}</option>`).join('');
        const urutkan = data => {
          const a = data.slice().sort((x, y) => x.no - y.no);
          if (urutR === 'no') return a;
          if (urutR === 'nama') return a.sort((x, y) => String(x.nama).localeCompare(String(y.nama), 'id'));
          if (urutR === 'kor') return a.sort((x, y) => (Object.keys(y.__kor).length > 0) - (Object.keys(x.__kor).length > 0) || x.no - y.no);
          const [key, dir] = urutR.split('-'), arah = dir === 'asc' ? 1 : -1;
          return a.sort((x, y) => {
            const vx = num(x[key]), vy = num(y[key]);
            if (vx === null || vy === null) return (vx === null) - (vy === null) || x.no - y.no;
            return (vx - vy) * arah || x.no - y.no;
          });
        };
        const footer = data => {
          const keys = cols.filter(c => /^(v\d+|nr)$/.test(c.key)).map(c => c.key);
          const vals = k => data.map(r => num(r[k])).filter(v => v !== null);
          const f = (t, fn) => [{ v: t, span: 4, align: 'center', cls: 'ft-label' }, ...keys.map(k => { const v = vals(k); return { v: v.length ? fn(v) : '', align: 'center', cls: 'num' }; })];
          return [f('Jumlah', v => v.reduce((a, b) => a + b, 0)), f('Rata-Rata', v => Math.round(v.reduce((a, b) => a + b, 0) / v.length)), f('Nilai Tertinggi', v => Math.max(...v)), f('Nilai Terendah', v => Math.min(...v))];
        };
        const g = new Grid($('#rp-grid'), { columns: cols, groups: spec.groups, data: urutkan(dataOf(hasil)), footer, rowNumbers: false, allowInsert: false, freeze: 0, height: '60vh',
          rowClass: r => !cariR.trim() ? '' : (cocokSiswa(r, cariR) ? 'row-hit' : 'row-dim'),
          onChange: batch => {
            batch.forEach(({ row, key }) => {
              if (!/^(v\d+|nr)$/.test(key) || !row.id_siswa) return;
              const v = num(row[key]), m = ubah[row.id_siswa] = ubah[row.id_siswa] || {};
              const awal = (asli[row.id_siswa] || {})[key];
              if (v === null || (v === awal && key !== 'nr')) delete m[labelOf(key)];
              else m[labelOf(key)] = v;
              if (key === 'nr' && v !== null && v === awal) delete m.NR;
              if (!Object.keys(m).length) delete ubah[row.id_siswa];
            });
            segarkan();
          }
        });
        // hitung ulang (NR & ringkasan) tanpa mengubah urutan baris yang sedang tampil
        const segarkan = () => {
          hasil = hitung(tabK);
          const byId = {}; dataOf(hasil).forEach(o => { byId[o.id_siswa] = o; });
          g.data.forEach(r => { const o = byId[r.id_siswa]; if (o) Object.keys(o).forEach(k => { if (k !== 'no') r[k] = o[k]; }); });
          g.renderBody(); infoKor();
        };
        /* Teruskan koreksi kolom ke Bank Nilai.
         * 1 sumber → nilainya diganti; beberapa sumber (rata-rata) → semua digeser sama besar;
         * Tertinggi/Terakhir → nilai sumber yang dipakai diganti. Koreksi NR langsung, atau sel
         * yang diubah normalisasi, tetap disimpan sebagai koreksi rapor. */
        const tulisBalik = (u = ubah) => {
          const h0 = hitung(tabK, false), byId = {}, penById = {};
          h0.rows.forEach(r => { byId[r.id_siswa] = r; });
          (D.b.penilaian || []).forEach(p => { penById[p.id_penilaian] = p; });
          const baru = {}, alasan = new Set(); let tetap = 0;
          const set = (p, ids, v) => { baru[p.id_penilaian + '|' + ids] = String(Math.max(0, Math.min(num(p.nilai_maks) || 100, Math.round(v)))); };
          Object.keys(u).forEach(ids => {
            const m = u[ids], r = byId[ids]; if (!r) return;
            if (num(m.NR) !== null) { tetap++; alasan.add('koreksi NR'); }
            h0.kolom.forEach((kk, i) => {
              const T = num(m[kk.label]); if (T === null) return;
              if (r.vals_asli && r.vals_asli[i] !== r.vals[i]) { tetap++; alasan.add('nilai hasil normalisasi'); return; }
              const kol = kolom[i] || {};
              const src = (kol.sumber || []).map(id => penById[id]).filter(p => p && (!p.id_kelas || p.id_kelas === tabK));
              if (!src.length) { tetap++; alasan.add('kolom tanpa sumber nilai'); return; }
              const cur = src.map(p => ({ p, v: num(nilaiMap[p.id_penilaian + '|' + ids]) })), ada = cur.filter(x => x.v !== null);
              if (kol.metode_gabung === 'MAKS') {
                const top = ada.sort((a, b) => b.v - a.v)[0] || cur[0];
                set(top.p, ids, T); ada.forEach(x => { if (x !== top && x.v > T) set(x.p, ids, T); });
              } else if (kol.metode_gabung === 'TERAKHIR') {
                const pool = ada.length ? ada : cur;
                set(pool.sort((a, b) => String(a.p.tanggal || '').localeCompare(String(b.p.tanggal || ''))).pop().p, ids, T);
              } else if (ada.length <= 1) {
                (ada.length ? ada : cur).forEach(x => set(x.p, ids, T));
              } else {
                const d = T - ada.reduce((s, x) => s + x.v, 0) / ada.length;
                ada.forEach(x => set(x.p, ids, x.v + d));
              }
            });
          });
          const rows = Object.keys(baru).filter(k => String(nilaiMap[k] ?? '') !== baru[k]).map(k => { const [id_penilaian, id_siswa] = k.split('|'); return { id_penilaian, id_siswa, nilai: baru[k] }; });
          // koreksi yang sudah terpenuhi oleh Bank Nilai tidak perlu disimpan lagi sebagai koreksi
          const simpanMap = nilaiMap; nilaiMap = Object.assign({}, nilaiMap, baru);
          const h1 = hitung(tabK, false); nilaiMap = simpanMap;
          h1.rows.forEach(r => {
            const m = u[r.id_siswa]; if (!m) return;
            h1.kolom.forEach((kk, i) => { if (num(m[kk.label]) !== null && r.vals[i] === num(m[kk.label])) delete m[kk.label]; });
            if (!Object.keys(m).length) delete u[r.id_siswa];
          });
          return { rows, tetap, alasan: [...alasan] };
        };
        const infoKor = () => {
          const n = Object.values(ubah).reduce((s, m) => s + Object.keys(m).length, 0);
          // koreksi lama yang belum diteruskan ke Bank Nilai (mis. disimpan sebelum fitur ini ada)
          const tunda = n ? tulisBalik(JSON.parse(JSON.stringify(ubah))).rows.length : 0;
          $('#rp-kor-info').innerHTML = n ? `${n} nilai dikoreksi${tunda ? ` · <b class="warn-text">${tunda} nilai belum masuk Bank Nilai</b>` : ''}` : '';
          $('#rp-kor-reset').classList.toggle('hidden', !n);
          updateSaveBtn($('#rp-kor-save'), korDirty() || tunda ? 1 : 0);
        };
        infoKor();
        const tampilCari = () => {
          g.renderBody();
          const hit = g.data.map((r, i) => cocokSiswa(r, cariR) ? i : -1).filter(i => i >= 0);
          $('#rp-cari-info').textContent = cariR.trim() ? (hit.length ? `${hit.length} siswa cocok` : 'Tidak ada yang cocok') : '';
          if (cariR.trim() && hit.length) { const td = g._td(hit[0], 3), w = g.wrap; if (td && w) w.scrollTop = Math.max(0, td.offsetTop - w.clientHeight / 2); }
        };
        $('#rp-cari').oninput = e => { cariR = e.target.value; tampilCari(); };
        $('#rp-cari').onkeydown = e => { if (e.key === 'Escape') { cariR = ''; e.target.value = ''; tampilCari(); } };
        if (cariR.trim()) tampilCari();
        $('#rp-urut').onchange = e => {
          urutR = e.target.value; Store.set('raporUrut', urutR);
          const sorted = urutkan(g.data); g.data.splice(0, g.data.length, ...sorted);
          g.anchor = g.focus = null; g.renderBody(); g.wrap.scrollTop = 0;
        };
        $('#rp-kor-save').onclick = e => withBusy(e.currentTarget, async () => {
          if (hasGridErrors($('#rp-grid'))) return;
          if (dirty()) return toast('Simpan susunan kolom dulu, lalu simpan koreksi.', 'warn');
          try {
            const b = tulisBalik();
            if (b.rows.length) { await Api.call('saveNilai', { rows: b.rows }); catatNilaiLokal(per, b.rows, nilaiMap); Store.del('dash:' + per.id_periode); }
            await simpanKoreksi(per, tabK, ubah); ubah = JSON.parse(JSON.stringify(koreksiKelas(per, tabK)));
            const pesan = [b.rows.length ? `${b.rows.length} nilai diperbarui di Bank Nilai` : 'Koreksi tersimpan'];
            if (b.tetap) pesan.push(`${b.tetap} koreksi hanya di rapor (${b.alasan.join(', ')})`);
            if (st(tabK)) pesan.push('klik Kirim ke Wali Kelas agar wali kelas melihat nilai terbaru');
            toast(pesan.join(' · '), b.tetap || st(tabK) ? 'warn' : 'success', b.tetap || st(tabK) ? 6000 : 3000);
            drawPrev();
          } catch (err) { toast(err.message, 'error'); }
        }).then(() => $('#rp-kor-save') && infoKor());
        $('#rp-kor-reset').onclick = async () => {
          if (!await confirmBox('Hapus semua koreksi', `Semua koreksi nilai rapor kelas ${k.nama_kelas} kembali ke nilai hitungan. Lanjutkan? (Klik Simpan Koreksi sesudahnya.)`, 'Hapus', true)) return;
          ubah = {}; segarkan();
        };
        // salin selalu urut no absen (siap tempel ke aplikasi rapor)
        $('#rp-copy').onclick = async () => {
          const rows = g.data.slice().sort((a, b) => a.no - b.no);
          await copyText(toTSV([cols.map(c => c.title), ...rows.map(r => cols.map(c => r[c.key] ?? ''))])); toast('Daftar nilai tersalin (urut no absen)');
        };
      }
      $('#rp-xls').onclick = () => { const h = hitung(tabK); const x = raporAOA(h, raporInfo(k, per)); exportXlsx(`Daftar Nilai ${k.nama_kelas} ${per.label}`, [{ name: k.nama_kelas, ...x }]); };
      $('#rp-send').onclick = () => kirimModal(ks, st);
    };

    // Hitung + normalisasi (pengaturan dari menu Normalisasi & Cek Nilai)
    const hitung = (idK, pakaiKoreksi = true) => {
      const cfg = normCfg(per, level);
      const ids = cfg.metode === 'NONE' || cfg.lingkup === 'KELAS' ? [idK] : D.kelasByLevel(level).map(k => k.id_kelas);
      if (!ids.includes(idK)) ids.push(idK);
      return hitungRaporNorm({ per, kelasIds: ids, nilaiMap, cfg, rumus,
        koreksi: pakaiKoreksi ? (id => id === tabK && ubah ? ubah : koreksiKelas(per, id)) : false,
        kolom: kolom.map(k => ({ label_kolom: k.label_kolom, tipe: k.tipe, sumber_penilaian: k.sumber.join(','), metode_gabung: k.metode_gabung })) })[idK];
    };

    const kirimModal = (ks, st) => {
      if (dirty()) return toast('Simpan susunan kolom dulu sebelum mengirim.', 'warn');
      if (korDirty()) return toast('Simpan koreksi nilai dulu sebelum mengirim.', 'warn');
      if (!kolom.length) return toast('Belum ada kolom rapor.', 'warn');
      modal({
        title: 'Kirim Nilai ke Wali Kelas',
        body: `<p class="muted small">Nilai dikirim sebagai <b>salinan</b> (${esc(per.label)}). Bila nanti ada perubahan, kirim ulang — wali kelas akan melihat versi terbaru.</p>
          <div class="send-list">${ks.map(x => { const s = st(x.id_kelas); return `<label class="check send-item"><input type="checkbox" value="${x.id_kelas}" checked><span><b>${esc(x.nama_kelas)}</b><small>${esc(x.nama_walas || 'wali kelas belum diisi')}</small></span>${s ? `<span class="badge ${s.status === 'DITERIMA' ? 'b-ok' : 'b-info'}">${s.status === 'DITERIMA' ? 'Diterima' : 'Terkirim'} v${s.versi}</span>` : '<span class="badge b-mute">Belum</span>'}</label>`; }).join('')}</div>`,
        actions: [{ label: 'Batal' }, { label: 'Kirim', cls: 'btn-primary', icon: 'send', onClick: btn => withBusy(btn, async () => {
          const ids = $$('.send-item input:checked').map(i => i.value);
          if (!ids.length) { toast('Pilih minimal satu kelas', 'error'); return false; }
          try {
            const r = await Api.call('kirimNilai', { id_periode: per.id_periode, items: ids.map(id => ({ id_kelas: id, data: snapshotRapor(hitung(id)) })) });
            kiriman = kiriman.concat(r.data.map(x => Object.assign({ id_periode: per.id_periode }, x))); Store.set('kiriman', kiriman);
            Store.del('dash:' + per.id_periode);
            toast(r.message); drawPrev();
          } catch (err) { toast(err.message, 'error'); return false; }
        }) }]
      });
    };

    // Event susunan (delegasi)
    const sus = $('#rp-susun');
    sus.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.add) { kolom.push({ label_kolom: t.dataset.add === 'MATERI' ? '' : t.dataset.add, tipe: t.dataset.add, id_tp: '', sumber: t.dataset.add === 'MATERI' ? [] : pensLevel().filter(p => p.jenis === t.dataset.add).map(p => p.id_penilaian), metode_gabung: 'RATA2' });
        // ASTS/ASAS selalu di akhir
        kolom.sort((a, b) => (a.tipe === 'MATERI' ? 0 : a.tipe === 'ASTS' ? 1 : 2) - (b.tipe === 'MATERI' ? 0 : b.tipe === 'ASTS' ? 1 : 2)); relabel(); redraw(); }
      if (t.dataset.rm) { kolom.splice(+t.dataset.rm, 1); relabel(); redraw(); }
      if (t.dataset.up && +t.dataset.up > 0) { const i = +t.dataset.up; [kolom[i - 1], kolom[i]] = [kolom[i], kolom[i - 1]]; relabel(); redraw(); }
      if (t.dataset.down && +t.dataset.down < kolom.length - 1) { const i = +t.dataset.down; [kolom[i + 1], kolom[i]] = [kolom[i], kolom[i + 1]]; relabel(); redraw(); }
      if (t.dataset.nr) { rumus.metode = t.dataset.nr; redraw(); }
      if (t.id === 'rp-auto') autoTP();
      if (t.id === 'rp-hide-susun') setSusun(false);
      if (t.id === 'rp-copyfrom') copyFrom();
      if (t.id === 'rp-save') withBusy(t, save);
    });
    sus.addEventListener('change', e => {
      const li = e.target.closest('.kol-item'); const k = li && kolom[+li.dataset.i];
      if (e.target.dataset.bobot) { rumus[e.target.dataset.bobot] = e.target.value; return redraw(false); }
      if (!k) return;
      if (e.target.classList.contains('kol-label')) k.label_kolom = e.target.value;
      else if (e.target.classList.contains('kol-metode')) k.metode_gabung = e.target.value;
      else if (e.target.classList.contains('kol-tp')) {
        k.id_tp = e.target.value;
        if (k.id_tp && !k.sumber.length) k.sumber = pensLevel().filter(p => p.id_tp === k.id_tp && !['ASTS', 'ASAS'].includes(p.jenis)).map(p => p.id_penilaian);
        return redraw();
      } else if (e.target.type === 'checkbox') {
        k.sumber = e.target.checked ? k.sumber.concat(e.target.value) : k.sumber.filter(x => x !== e.target.value);
        e.target.closest('.src').classList.toggle('on', e.target.checked);
      }
      redraw(false);
    });
    const redraw = (full = true) => { if (full) drawSusun(); else updateSaveBtn($('#rp-save'), dirty() ? 1 : 0); drawPrev(); };

    const autoTP = () => {
      const pens = pensLevel();
      const tps = D.tp(level).filter(t => pens.some(p => p.id_tp === t.id_tp && !['ASTS', 'ASAS'].includes(p.jenis)));
      if (!tps.length) return toast('Belum ada penilaian yang dikaitkan ke TP di periode ini.', 'warn', 3500);
      const akhir = kolom.filter(k => k.tipe !== 'MATERI');
      kolom = tps.map((t, i) => ({ label_kolom: 'Materi ' + (i + 1), tipe: 'MATERI', id_tp: t.id_tp, sumber: pens.filter(p => p.id_tp === t.id_tp && !['ASTS', 'ASAS'].includes(p.jenis)).map(p => p.id_penilaian), metode_gabung: 'RATA2' }));
      ['ASTS', ...(adaNR ? ['ASAS'] : [])].forEach(j => {
        const ex = akhir.find(k => k.tipe === j);
        const src = pens.filter(p => p.jenis === j).map(p => p.id_penilaian);
        if (ex || src.length) kolom.push(ex || { label_kolom: j, tipe: j, id_tp: '', sumber: src, metode_gabung: 'RATA2' });
      });
      toast(`${tps.length} kolom Materi dibuat dari TP`, 'info'); redraw();
    };
    const copyFrom = () => {
      const opts = [];
      D.periode().forEach(p => D.levels().forEach(lv => { if ((D.b.susunan || []).some(r => r.id_periode === p.id_periode && String(r.level) === lv) && !(p.id_periode === per.id_periode && lv === level)) opts.push([p.id_periode, lv, p.label + ' · Kelas ' + lv]); }));
      if (!opts.length) return toast('Belum ada susunan lain untuk disalin.', 'info');
      modal({ title: 'Salin susunan dari…', body: `<select class="input" id="cf-src">${opts.map(([p, lv, l]) => `<option value="${p}|${lv}">${esc(l)}</option>`).join('')}</select><p class="muted small">Label, tipe, TP, dan cara gabung disalin. Pilihan nilai sumber dicocokkan ulang berdasarkan TP.</p>`,
        actions: [{ label: 'Batal' }, { label: 'Salin', cls: 'btn-primary', onClick: () => {
          const [p, lv] = $('#cf-src').value.split('|');
          const pens = pensLevel();
          kolom = (D.b.susunan || []).filter(r => r.id_periode === p && String(r.level) === lv).sort((a, b) => num(a.urutan) - num(b.urutan))
            .filter(r => adaNR || r.tipe !== 'ASAS')
            .map(r => ({ label_kolom: r.label_kolom, tipe: r.tipe, id_tp: lv === level ? r.id_tp : '', metode_gabung: r.metode_gabung || 'RATA2',
              sumber: r.tipe === 'MATERI' ? pens.filter(x => r.id_tp && x.id_tp === r.id_tp && !['ASTS', 'ASAS'].includes(x.jenis)).map(x => x.id_penilaian) : pens.filter(x => x.jenis === r.tipe).map(x => x.id_penilaian) }));
          redraw();
        } }] });
    };
    const save = async () => {
      if (kolom.some(k => !String(k.label_kolom).trim())) return toast('Setiap kolom wajib punya label.', 'error');
      try {
        await Api.call('saveSusunan', { id_periode: per.id_periode, level, kolom: kolom.map(k => Object.assign({}, k)), rumus: adaNR ? { metode: rumus.metode, bobot_materi: rumus.bobot_materi, bobot_asts: rumus.bobot_asts, bobot_asas: rumus.bobot_asas } : null });
        D.patch('susunan', l => l.filter(r => !(r.id_periode === per.id_periode && String(r.level) === level)).concat(kolom.map((k, i) => ({ id_susunan: uid('SR'), id_periode: per.id_periode, level, urutan: String(i + 1), label_kolom: k.label_kolom, tipe: k.tipe, id_tp: k.id_tp, sumber_penilaian: k.sumber.join(','), metode_gabung: k.metode_gabung, bobot: '1' }))));
        if (adaNR) D.patch('rumus', l => l.filter(r => !(r.id_periode === per.id_periode && String(r.level) === level)).concat(Object.assign({ id_periode: per.id_periode, level, pembulatan: 'BULAT' }, rumus)));
        base = JSON.stringify([kolom, rumus]); updateSaveBtn($('#rp-save'), 0); toast('Susunan rapor tersimpan');
      } catch (err) { toast(err.message, 'error'); }
    };

    const setSusun = tampil => {
      $('.rapor-layout', el).classList.toggle('susun-off', !tampil); Store.set('susunHidden', !tampil);
      if (!tampil && dirty()) toast('Susunan kolom belum disimpan — buka lagi lewat ikon di samping judul Pratinjau.', 'warn', 4000);
    };
    if (Store.get('susunHidden')) $('.rapor-layout', el).classList.add('susun-off');
    $('#rp-prev').addEventListener('click', e => { if (e.target.closest('#rp-show-susun')) setSusun(true); });
    $('#rp-prev').addEventListener('click', async e => { const t = e.target.closest('[data-tab]'); if (t && t.dataset.tab !== tabK) { if (!await bolehPindah()) return; tabK = t.dataset.tab; ubah = null; drawPrev(); } });
    $$('[data-lv]', el).forEach(b => b.onclick = async () => {
      if (dirty() && !await confirmBox('Perubahan belum disimpan', 'Ganti level dan buang perubahan susunan?', 'Buang', true)) return;
      if (!await bolehPindah()) return; ubah = null;
      level = b.dataset.lv; Store.set('raporLevel', level); $$('[data-lv]', el).forEach(x => x.classList.toggle('active', x === b));
      loadSusunan(); drawSusun(); drawPrev();
    });

    loadSusunan(); drawSusun(); drawPrev();
    loadNilai(per.id_periode, map => { nilaiMap = map; drawPrev(); }).catch(err => toast(err.message, 'error'));
    swr('kiriman', async () => (await Api.call('getKiriman')).data, d => { kiriman = d; if (nilaiMap) drawPrev(); }).catch(() => {});
    return { isDirty: () => dirty() || korDirty() };
  }
};

function raporInfo(k, per) {
  const s = D.settings();
  return {
    sekolah: s.nama_sekolah, semester: per.semester, ta: D.ta(per.id_ta).label, mapel: s.mata_pelajaran, kelas: k.nama_kelas, walas: k.nama_walas,
    kota: s.kota_ttd, tanggal: per.tgl_ttd ? fmtTgl(per.tgl_ttd) : fmtTgl(todayISO()), kepsek: s.nama_kepsek, guru: s.nama_guru, nipKepsek: s.nip_kepsek, nipGuru: s.nip_guru
  };
}

/* ============================================================
 *  SAKELAR UTAMA: siswa bisa melihat nilai?
 * ============================================================ */
function setSetting(patch) {
  State.boot.settings = Object.assign({}, State.boot.settings, patch);
  Store.set('boot', State.boot);
}
function saklarNilaiSiswa(box, onChange) {
  const paint = () => {
    const on = isTrue(D.settings().siswa_lihat_nilai);
    box.className = 'lihat-bar ' + (on ? 'on' : 'off');
    box.innerHTML = `
      <label class="switch"><input type="checkbox" id="lv-on" ${on ? 'checked' : ''}><span class="slider"></span><span>Siswa bisa melihat nilai</span></label>
      <span class="small">${on
        ? `Hanya kolom ber-ikon ${icon('eye', 14)} yang terlihat di halaman siswa. Kolom ber-ikon ${icon('eyeoff', 14)} tetap tersembunyi — klik ikonnya untuk mengubah.`
        : `${icon('eyeoff', 14)} <b>Semua nilai tersembunyi</b> dari halaman siswa, apa pun ikon di kolomnya.`}</span>`;
    $('#lv-on', box).onchange = async e => {
      const v = e.target.checked;
      try {
        await Api.call('saveSettings', { siswa_lihat_nilai: v ? 'TRUE' : 'FALSE' });
        setSetting({ siswa_lihat_nilai: v ? 'TRUE' : 'FALSE' }); paint(); onChange && onChange();
        toast(v ? 'Siswa bisa melihat nilai pada kolom ber-ikon mata' : 'Semua nilai disembunyikan dari siswa');
      } catch (err) { e.target.checked = !v; toast(err.message, 'error'); }
    };
  };
  paint();
}

/* ============================================================
 *  KODE KURSI — kartu 4 angka di tiap meja
 * ============================================================ */
function kodeMap() { try { return JSON.parse(D.settings().kode_kursi || '{}'); } catch (e) { return {}; } }
function paintKodeKursi(box) {
  if (!box) return;
  const s = D.settings();
  const ada = Object.keys(kodeMap()).length > 0;
  const on = ada && isTrue(s.kode_kursi_wajib);
  box.innerHTML = `
    <div class="kk-ic">${icon('key', 24)}</div>
    <div class="kk-txt"><h3>Kode Kursi ${on ? '<span class="badge b-ok">Aktif</span>' : '<span class="badge b-mute">Mati</span>'}</h3>
      <p class="muted small">Siswa wajib mengetik <b>4 angka</b> dari kartu di mejanya saat masuk — orang lain tidak bisa masuk sembarangan. Satu set kartu dipakai semua kelas. ${ada ? `Kode dibuat ${esc(fmtTgl(String(s.kode_kursi_dibuat).slice(0, 10)))} ${esc(String(s.kode_kursi_dibuat).slice(11, 16))}.` : 'Belum ada kode.'}</p></div>
    <div class="kk-act">
      <label class="switch"><input type="checkbox" id="kk-on" ${on ? 'checked' : ''}><span class="slider"></span><span>Wajib kode</span></label>
      ${ada ? `<button class="btn btn-ghost btn-sm" id="kk-lihat">${icon('printer', 16)}<span>Lihat &amp; cetak kartu</span></button>` : ''}
      <button class="btn btn-soft btn-sm" id="kk-baru">${icon('refresh', 16)}<span>${ada ? 'Buat kode baru' : 'Buat kode kursi'}</span></button>
    </div>`;
  const simpan = d => { setSetting({ kode_kursi: d.kode_kursi, kode_kursi_dibuat: d.kode_kursi_dibuat, kode_kursi_wajib: d.kode_kursi_wajib }); paintKodeKursi(box); };
  $('#kk-on', box).onchange = async e => {
    const v = e.target.checked;
    try {
      const r = await Api.call('kodeKursi', ada ? { aksi: 'wajib', on: v } : { aksi: 'buat' });
      simpan(r.data);
      toast(v ? 'Kode kursi wajib. Siswa harus mengetik kode di kartu mejanya.' : 'Kode kursi dimatikan');
      if (!ada && v) kartuKursiModal();
    } catch (err) { e.target.checked = !v; toast(err.message, 'error'); }
  };
  $('#kk-baru', box).onclick = async e => {
    if (ada && !await confirmBox('Buat kode baru', 'Semua kartu lama langsung tidak berlaku. Cetak lalu letakkan kartu baru di setiap meja. Lanjutkan?', 'Buat kode baru')) return;
    withBusy(e.currentTarget, async () => {
      try { const r = await Api.call('kodeKursi', { aksi: 'buat' }); simpan(r.data); toast(r.message); kartuKursiModal(); }
      catch (err) { toast(err.message, 'error'); }
    });
  };
  const l = $('#kk-lihat', box); l && (l.onclick = kartuKursiModal);
}

function kartuKursiModal() {
  const map = kodeMap(), s = D.settings();
  const urut = DENAH.semua().sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const m = modal({
    title: 'Kartu Kode Kursi', wide: true,
    body: `<p class="muted small">Cetak, gunting, lalu tempel/letakkan di setiap meja. Kumpulkan lagi setelah pelajaran. Bila kartu hilang atau kodenya bocor, klik <b>Buat kode baru</b>.</p>
      <div class="kk-grid">${urut.map(k => `<div class="kk-kartu"><span>${esc(k)}</span><b>${esc(map[k] || '—')}</b></div>`).join('')}</div>`,
    actions: [{ label: 'Tutup' }, { label: 'Cetak kartu', cls: 'btn-primary', icon: 'printer', onClick: () => { cetakKartuKursi(map, s, urut); return false; } }]
  });
  return m;
}

function cetakKartuKursi(map, s, urut) {
  const tgl = String(s.kode_kursi_dibuat || '').slice(0, 10);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Kartu Kode Kursi</title><style>
    @page { size: A4; margin: 10mm; }
    * { box-sizing: border-box; } body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #111; }
    .g { display: grid; grid-template-columns: repeat(3, 1fr); }
    .c { border: 1.5px dashed #888; height: 44mm; padding: 4mm 5mm; display: flex; flex-direction: column; justify-content: space-between; break-inside: avoid; }
    .t { display: flex; justify-content: space-between; font-size: 9pt; color: #444; }
    .m { display: flex; align-items: center; justify-content: space-between; }
    .k { font-size: 30pt; font-weight: 800; color: #1F8A4C; }
    .n { font-size: 30pt; font-weight: 800; letter-spacing: 4pt; font-family: 'Courier New', monospace; }
    .f { font-size: 8pt; color: #666; }
    ${FontJudul.css}${FontJudul.css ? ".t span:first-child { font-family: 'FontJudul', Arial, sans-serif; font-size: 11pt; color: #1F8A4C; }" : ''}
  </style></head><body><div class="g">${urut.map(k => `<div class="c">
    <div class="t"><span>${esc(s.nama_sekolah || '')}</span><span>Lab Komputer</span></div>
    <div class="m"><span class="k">${esc(k)}</span><span class="n">${esc(map[k] || '')}</span></div>
    <div class="f">Kode kursi ${esc(k)} · ketik saat masuk sesi · jangan dibawa pulang${tgl ? ' · ' + esc(tgl) : ''}</div></div>`).join('')}</div></body></html>`;
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(fr);
  fr.contentDocument.open(); fr.contentDocument.write(html); fr.contentDocument.close();
  const siap = fr.contentDocument.fonts ? fr.contentDocument.fonts.ready : Promise.resolve();
  Promise.race([siap, new Promise(r => setTimeout(r, 1500))]).then(() => setTimeout(() => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 1500); }, 150));
}
