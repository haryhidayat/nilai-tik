/* ============================================================
 *  HALAMAN SISWA — pilih kelas → klik kursi → konfirmasi → ruang sesi
 * ============================================================ */
const S = {
  login: Store.get('siswaLogin'), // {id_sesi, id_siswa, nama, no_duduk}
  info: null,
  timer: null
};

document.addEventListener('DOMContentLoaded', () => {
  const cached = Store.get('siswaBrand');
  if (cached) brand(cached);
  if (S.login) { showRoom(Store.get('siswaInfo')); refreshInfo(); }
  else loadSesi();
});

function brand(s) {
  if (!s) return;
  if (s.logo) $('#s-logo').innerHTML = `<img src="${s.logo}" alt="Logo sekolah">`;
  $('#s-school').textContent = s.nama_sekolah || '';
  FontJudul.pasang(s);
  $('#s-app').textContent = s.nama_aplikasi || APP.NAMA;
  $('#credit').textContent = s.kredit || APP.KREDIT;
}

function view(html) { const m = $('#s-main'); m.innerHTML = html; m.classList.remove('fade-in'); void m.offsetWidth; m.classList.add('fade-in'); }

/* ---------- 1. Pilih sesi/kelas ---------- */
async function loadSesi() {
  clearTimeout(S.timer);
  const cached = Store.get('siswaSesi');
  if (cached) drawSesi(cached); else view(`<div class="s-card center">${skeleton(3)}</div>`);
  try {
    const r = await Api.call('sesiAktif', {}, { public: true, retries: 3 });
    Store.set('siswaSesi', r.data.sesi); Store.set('siswaBrand', r.data.settings); brand(r.data.settings);
    drawSesi(r.data.sesi);
  } catch (err) { if (!cached) view(`<div class="s-card center">${icon('alert', 40)}<h2>Tidak bisa terhubung</h2><p class="muted">${esc(err.message)}</p><button class="btn btn-primary" onclick="loadSesi()">${icon('refresh', 18)}<span>Coba lagi</span></button></div>`); }
  S.timer = setTimeout(loadSesi, 15000);
}

function drawSesi(list) {
  if (!list.length) {
    view(`<div class="s-card center"><div class="s-ill">${icon('monitor', 48)}</div><h2>Belum ada sesi aktif</h2><p class="muted">Tunggu guru membuka sesi, halaman ini akan memeriksa otomatis.</p><div class="pulse-dots"><span></span><span></span><span></span></div></div>`);
    return;
  }
  view(`<div class="s-card"><h2>Pilih kelasmu</h2><p class="muted">Sesi yang sedang dibuka guru:</p>
    <div class="s-sesi-list">${list.map(s => `<button class="s-sesi" data-id="${s.id_sesi}"><span class="s-kelas">${esc(s.nama_kelas)}</span><span class="s-judul">${esc(s.judul)}</span>${icon('right', 22)}</button>`).join('')}</div></div>`);
  $$('.s-sesi').forEach(b => b.onclick = () => { clearTimeout(S.timer); pickSeat(b.dataset.id); });
}

/* ---------- 2. Pilih kursi ---------- */
async function pickSeat(idSesi) {
  view(`<div class="s-card">${skeleton(4)}</div>`);
  try {
    const r = await Api.call('denahSesi', { id_sesi: idSesi }, { public: true, retries: 3 });
    const d = r.data;
    const seats = {}; d.seats.forEach(s => { seats[s.no_duduk] = s; });
    const lit = {}; d.login.forEach(id => { lit[id] = { waktu: '' }; });
    view(`<div class="s-card wide">
      <div class="s-head"><button class="btn-icon" id="s-back" aria-label="Kembali">${icon('left')}</button><div><h2>${esc(d.sesi.nama_kelas)} · ${esc(d.sesi.judul)}</h2><p class="muted">Klik <b>kursimu</b> sesuai nomor duduk.</p></div></div>
      ${denahHTML({ seats, lit, mode: 'siswa' })}
      <div class="legend center"><span><i class="lg lg-lit"></i>Sudah masuk</span><span><i class="lg lg-l"></i>Belum masuk</span></div></div>`);
    $('#s-back').onclick = loadSesi;
    $('.denah').addEventListener('click', e => {
      const b = e.target.closest('.seat.filled'); if (!b) return;
      const s = seats[b.dataset.seat];
      confirmSeat(d.sesi, s, !!lit[s.id_siswa], !!d.butuh_kode);
    });
  } catch (err) { toast(err.message, 'error'); loadSesi(); }
}

function confirmSeat(sesi, s, sudah, butuhKode) {
  const m = modal({
    title: 'Ini kamu?',
    body: `<div class="s-confirm"><div class="s-seat-big">${esc(s.no_duduk)}</div><h3>${esc(s.nama)}</h3><p class="muted">${esc(sesi.nama_kelas)}</p>${sudah ? `<p class="warn-text">${icon('alert', 16)} Kursi ini sudah masuk dari komputer lain.</p>` : ''}
      ${butuhKode ? `<label class="kode-field"><span>Kode kursi <b>${esc(s.no_duduk)}</b> <small>(4 angka di kartu mejamu)</small></span>
        <input class="input kode-input" id="s-kode" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="••••" aria-label="Kode kursi 4 angka"></label>` : ''}</div>`,
    actions: [
      { label: 'Bukan, kembali' },
      { label: 'Ya, ini saya', cls: 'btn-primary', icon: 'check', onClick: btn => withBusy(btn, async () => {
        try {
          const kode = butuhKode ? $('#s-kode').value.replace(/\D/g, '') : '';
          if (butuhKode && kode.length !== 4) { toast('Masukkan 4 angka kode kursi', 'warn'); $('#s-kode').focus(); return false; }
          const r = await Api.call('loginSiswa', { id_sesi: sesi.id_sesi, id_siswa: s.id_siswa, device: deviceId(), kode }, { public: true, retries: 4 });
          S.login = { id_sesi: sesi.id_sesi, id_siswa: s.id_siswa, nama: s.nama, no_duduk: s.no_duduk };
          Store.set('siswaLogin', S.login); Store.set('siswaInfo', r.data);
          showRoom(r.data);
          toast('Selamat belajar, ' + s.nama.split(' ')[0] + '!');
        } catch (err) {
          toast(err.message, 'error', 5000);
          if (err.code === 'KODE' && $('#s-kode')) { $('#s-kode').value = ''; $('#s-kode').focus(); }
          return false;
        }
      }) }
    ]
  });
  const k = $('#s-kode', m.el);
  if (k) {
    k.oninput = () => { k.value = k.value.replace(/\D/g, '').slice(0, 4); };
    k.onkeydown = e => { if (e.key === 'Enter') $('.modal-foot .btn-primary', m.el).click(); };
  }
}

/* ---------- 3. Ruang sesi ---------- */
async function refreshInfo() {
  try {
    const r = await Api.call('siswaInfo', { ...S.login, device: deviceId() }, { public: true, retries: 2 });
    Store.set('siswaInfo', r.data); showRoom(r.data);
  } catch (err) {
    if (err.code === 'AUTH') { keluar(true); toast(err.message, 'warn'); }
  }
}

function showRoom(d) {
  if (!d) { view(`<div class="s-card">${skeleton(4)}</div>`); return; }
  S.info = d;
  const k = d.kumpul;
  const ses = d.sesi;
  const bisaUpload = ses.izinkan_upload && d.aktif;
  view(`
    <div class="s-room">
      <div class="s-card s-me">
        <div class="s-seat-big sm">${esc(d.siswa.no_duduk)}</div>
        <div class="grow"><h2>${esc(d.siswa.nama)}</h2><p class="muted">${esc(ses.nama_kelas)} · ${fmtTgl(ses.tanggal, true)}</p></div>
        <button class="btn btn-ghost btn-sm" id="s-out">${icon('logout', 16)}<span>Keluar</span></button>
      </div>
      <div class="s-card">
        <h3>${icon('book', 20)} ${esc(ses.judul)}</h3>
        ${ses.deskripsi ? `<p class="s-desc">${esc(ses.deskripsi)}</p>` : ''}
        ${!d.aktif ? `<p class="warn-text">${icon('clock', 16)} Sesi sudah ditutup.</p>` : ses.aktif_sampai ? `<p class="muted small">${icon('clock', 14)} Aktif sampai ${esc(fmtTgl(ses.aktif_sampai.slice(0, 10)))} pukul ${esc(ses.aktif_sampai.slice(11))}</p>` : ''}
        <h4>Materi</h4>
        ${d.materi.length ? `<div class="s-materi">${d.materi.map(m => `<a class="s-mat" href="${esc(m.url)}" target="_blank" rel="noopener">${icon(m.tipe === 'LINK' ? 'link' : 'download', 22)}<span>${esc(m.nama)}</span></a>`).join('')}</div>` : '<p class="muted small">Belum ada materi dari guru.</p>'}
      </div>
      ${ses.izinkan_upload ? `<div class="s-card">
        <h3>${icon('upload', 20)} Kirim Tugas</h3>
        ${k ? `<div class="s-done">${icon('check', 20)}<div><b>Tugas terkirim</b><small>${esc(k.nama_file)} · ${esc(String(k.waktu).slice(11, 16))}${k.ukuran_kb ? ' · ' + esc(k.ukuran_kb) + ' KB' : ''}</small></div></div>` : ''}
        ${k && k.nilai !== '' && k.nilai != null ? `<div class="s-nilai"><span>Nilai</span><b>${esc(k.nilai)}</b>${k.komentar ? `<p>${esc(k.komentar)}</p>` : ''}</div>` : ''}
        ${bisaUpload ? `<label class="dropzone" id="s-drop"><input type="file" id="s-file" hidden>${icon('upload', 36)}<b>${k ? 'Ganti file tugas' : 'Pilih atau seret file tugas ke sini'}</b><small>Maksimal ${APP.MAX_UPLOAD_MB} MB</small></label>
          <div class="progress hidden" id="s-prog"><span></span></div>` : `<p class="muted small">Pengumpulan sudah ditutup.</p>`}
      </div>` : ''}
      ${d.nilai && d.nilai.length ? `<div class="s-card"><h3>${icon('table', 20)} Nilaiku</h3><ul class="s-nilai-list">${d.nilai.map(n => `<li><span>${esc(n.judul)}<small>${esc(n.jenis)} · ${fmtTgl(n.tanggal)}</small></span><b>${esc(n.nilai)}</b></li>`).join('')}</ul></div>` : ''}
    </div>`);
  $('#s-out').onclick = () => keluar();
  const inp = $('#s-file');
  if (inp) {
    inp.onchange = () => inp.files[0] && upload(inp.files[0]);
    const dz = $('#s-drop');
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
    dz.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; f && upload(f); });
  }
}

async function upload(f) {
  if (f.size > APP.MAX_UPLOAD_MB * 1048576) return toast(`Ukuran file ${(f.size / 1048576).toFixed(1)} MB — maksimal ${APP.MAX_UPLOAD_MB} MB.`, 'error', 4500);
  const prog = $('#s-prog'), bar = $('#s-prog span'), dz = $('#s-drop');
  prog.classList.remove('hidden'); dz.classList.add('busy');
  let p = 5; bar.style.width = p + '%';
  const tick = setInterval(() => { p = Math.min(92, p + (95 - p) * 0.08); bar.style.width = p + '%'; }, 300);
  try {
    const base64 = await fileToBase64(f);
    const r = await Api.call('uploadTugas', { ...S.login, device: deviceId(), nama: f.name, mime: f.type, base64 }, { public: true, retries: 2 });
    bar.style.width = '100%';
    toast(r.message || 'Tugas terkirim!');
    setTimeout(refreshInfo, 400);
  } catch (err) {
    toast(err.message, 'error', 5000);
    if (err.code === 'AUTH') keluar(true);
  } finally { clearInterval(tick); setTimeout(() => { prog.classList.add('hidden'); dz && dz.classList.remove('busy'); }, 600); }
}

async function keluar(silent) {
  if (!silent && !await confirmBox('Keluar', 'Keluar dari sesi? Kamu bisa masuk lagi dengan memilih kursimu.', 'Keluar')) return;
  S.login = null; Store.del('siswaLogin'); Store.del('siswaInfo');
  loadSesi();
}

function skeleton(n = 3) { return Array(n).fill('<div class="skel"></div>').join(''); }
