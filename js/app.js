/* ============================================================
 *  APLIKASI GURU — shell, router, state, Dashboard, Kelas, Pengaturan
 * ============================================================ */

const State = {
  boot: Store.get('boot'),
  user: Store.get('user'),
  periodeId: Store.get('periodeId'),
  page: null,         // instance halaman aktif {isDirty, destroy}
  absenPrefill: null
};
const PAGES = {};

/* ---------- Helper data ---------- */
const D = {
  get b() { return State.boot || {}; },
  settings() { return this.b.settings || {}; },
  kelas() { return (this.b.kelas || []).filter(k => isTrue(k.aktif) || k.aktif === '').sort(sortKelas); },
  kelasById(id) { return (this.b.kelas || []).find(k => k.id_kelas === id); },
  kelasByLevel(lv) { return this.kelas().filter(k => String(k.level) === String(lv)); },
  levels() { return Array.from(new Set(this.kelas().map(k => String(k.level)))).sort(); },
  /** Siswa yang punya kelas di tahun ajaran aktif (kelas menurut riwayat tahun ini). */
  siswa(idKelas) {
    let list = this.b.siswa || [];
    const riw = this.b.riwayat || [], ta = this.taAktif();
    if (riw.length && ta) {
      const m = {};
      riw.forEach(r => { if (r[0] === ta) m[r[1]] = r[2]; });
      list = list.filter(s => m[s.id_siswa]).map(s => m[s.id_siswa] === s.id_kelas ? s : Object.assign({}, s, { id_kelas: m[s.id_siswa] }));
    }
    return list.filter(s => (!idKelas || s.id_kelas === idKelas) && s.aktif !== 'FALSE')
      .sort((a, b) => (num(a.no_absen) ?? 999) - (num(b.no_absen) ?? 999) || String(a.nama).localeCompare(String(b.nama)));
  },
  /** Tahun ajaran berjalan (dari periode aktif di Pengaturan). */
  taAktif() { return (this.periodeById(this.settings().id_periode_aktif) || {}).id_ta || ''; },
  /** Riwayat kelas: [{id_ta, id_siswa, id_kelas, no_absen}] */
  riwayat() { return (this.b.riwayat || []).map(r => Array.isArray(r) ? { id_ta: r[0], id_siswa: r[1], id_kelas: r[2], no_absen: r[3] } : r); },
  /** Anggota kelas pada tahun ajaran periode tsb (tahun berjalan = data siswa sekarang). */
  anggota(idKelas, per) {
    const ta = per && per.id_ta;
    if (!ta || ta === this.taAktif() || !(this.b.riwayat || []).length) return this.siswa(idKelas);
    const byId = {}; (this.b.siswa || []).forEach(s => { byId[s.id_siswa] = s; });
    return this.riwayat().filter(r => r.id_ta === ta && r.id_kelas === idKelas && byId[r.id_siswa])
      .map(r => Object.assign({}, byId[r.id_siswa], { id_kelas: r.id_kelas, no_absen: r.no_absen }))
      .sort((a, b) => (num(a.no_absen) ?? 999) - (num(b.no_absen) ?? 999) || String(a.nama).localeCompare(String(b.nama)));
  },
  periode() { return this.b.periode || []; },
  periodeById(id) { return this.periode().find(p => p.id_periode === id); },
  periodeAktif() { return this.periodeById(State.periodeId) || this.periodeById(this.settings().id_periode_aktif) || this.periode()[0] || {}; },
  ta(id) { return (this.b.tahunAjaran || []).find(t => t.id_ta === id) || {}; },
  tp(level) { return (this.b.tp || []).filter(t => !level || String(t.level) === String(level)).sort((a, b) => (num(a.urutan) ?? 99) - (num(b.urutan) ?? 99) || String(a.kode).localeCompare(String(b.kode))); },
  tpById(id) { return (this.b.tp || []).find(t => t.id_tp === id); },
  penilaian(idPeriode, kelas) {
    return (this.b.penilaian || []).filter(p => (!idPeriode || p.id_periode === idPeriode) &&
      (!kelas || p.id_kelas === kelas.id_kelas || (!p.id_kelas && String(p.level) === String(kelas.level))))
      .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
  },
  /** Catat kelas tahun ajaran aktif untuk baris siswa yang baru disimpan (optimistic). */
  patchRiwayat(rows) {
    const ta = this.taAktif(); if (!ta) return;
    const byId = {}; (this.b.siswa || []).forEach(s => { byId[s.id_siswa] = s; });
    const ids = new Set(rows.map(r => r.id_siswa));
    this.patch('riwayat', list => list.filter(r => !(r[0] === ta && ids.has(r[1]))).concat(
      rows.map(r => byId[r.id_siswa]).filter(s => s && s.aktif !== 'FALSE' && s.id_kelas).map(s => [ta, s.id_siswa, s.id_kelas, s.no_absen])));
  },
  /** Perbarui sebagian data boot (optimistic) dan simpan ke cache lokal. */
  patch(key, fn) { State.boot[key] = fn(State.boot[key] || []); Store.set('boot', State.boot); }
};

/* ---------- Opsi kolom yang sering dipakai ---------- */
const OPT = {
  kelas: () => D.kelas().map(k => ({ value: k.id_kelas, label: k.nama_kelas })),
  jk: [{ value: 'L', label: 'L' }, { value: 'P', label: 'P' }],
  seats: () => DENAH.semua().sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
  semester: ['Ganjil', 'Genap']
};

/* ============================================================
 *  BOOT & LOGIN
 * ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  Api.onAuthExpired = () => { toast('Sesi login berakhir, silakan masuk lagi.', 'warn'); logout(true); };
  if (GAS_URL.includes('GANTI_DENGAN')) $('#cfg-warning')?.classList.remove('hidden');
  $('#login-form').addEventListener('submit', onLogin);
  $('#year').textContent = new Date().getFullYear();
  if (Api.token && State.boot) { startApp(); refreshBoot(); }
  else if (Api.token) { showLoading(true); refreshBoot().then(startApp).catch(() => showLogin()).finally(() => showLoading(false)); }
  else showLogin();
});

function showLoading(on) { $('#boot-loader').classList.toggle('hidden', !on); }

function showLogin() {
  $('#app').classList.add('hidden');
  $('#login').classList.remove('hidden');
  const s = (State.boot && State.boot.settings) || {};
  if (s.logo) $('#login-logo').innerHTML = `<img src="${s.logo}" alt="Logo sekolah">`;
  if (s.nama_sekolah) { $('#login-school').textContent = s.nama_sekolah; $('#login-school').classList.add('is-school'); }
  FontJudul.pasang(s);
  setTimeout(() => $('#lg-user').focus(), 50);
}

async function onLogin(e) {
  e.preventDefault();
  const btn = e.submitter || $('#login-form button[type=submit]');
  const err = $('#login-error');
  err.textContent = '';
  await withBusy(btn, async () => {
    try {
      const r = await Api.call('login', { username: $('#lg-user').value, password: $('#lg-pass').value }, { public: true, retries: 1 });
      Api.setToken(r.token);
      State.user = r.user; Store.set('user', r.user);
      State.boot = r.data; Store.set('boot', r.data);
      startApp();
      toast('Selamat datang, ' + (r.data.settings.nama_guru || r.user.nama) + '!');
    } catch (ex) { err.textContent = ex.message; }
  });
}

async function refreshBoot() {
  const r = await Api.call('bootstrap');
  const changed = JSON.stringify(r.data) !== JSON.stringify(State.boot);
  State.boot = r.data; Store.set('boot', r.data);
  if (changed && !$('#app').classList.contains('hidden')) {
    paintShell();
    if (!State.page || !State.page.isDirty || !State.page.isDirty()) route();
  }
  return r.data;
}

async function logout(silent) {
  if (!silent) { const ok = await confirmBox('Keluar', 'Keluar dari aplikasi?', 'Keluar'); if (!ok) return; Api.call('logout').catch(() => {}); }
  Api.setToken(null);
  State.page && State.page.destroy && State.page.destroy();
  showLogin();
}

/* ============================================================
 *  SHELL & ROUTER
 * ============================================================ */
const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'kelas', label: 'Semua Kelas', icon: 'school' },
  { id: 'sesi', label: 'Sesi Lab', icon: 'monitor' },
  { id: 'absensi', label: 'Absensi', icon: 'check2' },
  { id: 'jurnal', label: 'Jurnal', icon: 'book' },
  { sep: 'Data' },
  { id: 'siswa', label: 'Data Siswa', icon: 'users' },
  { id: 'denah', label: 'Peta Duduk', icon: 'seat' },
  { id: 'tp', label: 'Daftar TP', icon: 'target' },
  { id: 'naik', label: 'Kenaikan Kelas', icon: 'grad' },
  { id: 'perkembangan', label: 'Perkembangan Siswa', icon: 'trend' },
  { id: 'pindah', label: 'Riwayat Siswa Pindah', icon: 'logout' },
  { sep: 'Penilaian' },
  { id: 'nilai', label: 'Bank Nilai', icon: 'table' },
  { id: 'rapor', label: 'Nilai Rapor', icon: 'report' },
  { id: 'normalisasi', label: 'Normalisasi & Cek', icon: 'chart' },
  { id: 'kirimwa', label: 'Kirim WA Walas', icon: 'whatsapp' },
  { id: 'arsip', label: 'Arsip Rapor', icon: 'archive' },
  { id: 'pengaturan', label: 'Pengaturan', icon: 'settings' }
];

let _started = false;
function startApp() {
  $('#login').classList.add('hidden');
  $('#app').classList.remove('hidden');
  paintShell();
  if (!_started) {
    _started = true;
    window.addEventListener('hashchange', route);
    $('#btn-logout').onclick = () => logout();
    // HP: menu geser keluar · Laptop: menu dilipat jadi ikon saja (diingat)
    const lebar = () => window.matchMedia('(min-width: 901px)').matches;
    const setMini = on => { document.body.classList.toggle('nav-mini', on); Store.set('navMini', on); $('#btn-menu').setAttribute('aria-label', on ? 'Tampilkan menu' : 'Sembunyikan menu'); $('#btn-menu').title = on ? 'Tampilkan menu' : 'Sembunyikan menu (jadi ikon saja)'; };
    if (Store.get('navMini')) setMini(true);
    $('#btn-menu').onclick = () => lebar() ? setMini(!document.body.classList.contains('nav-mini')) : document.body.classList.toggle('nav-open');
    $('#nav-scrim').onclick = () => document.body.classList.remove('nav-open');
    $('#periode-select').onchange = e => { State.periodeId = e.target.value; Store.set('periodeId', State.periodeId); route(); };
    window.addEventListener('beforeunload', e => { if (State.page && State.page.isDirty && State.page.isDirty()) { e.preventDefault(); e.returnValue = ''; } });
  }
  route();
}

function paintShell() {
  const s = D.settings();
  $('#brand-logo').innerHTML = s.logo ? `<img src="${s.logo}" alt="">` : icon('monitor', 26);
  $('#brand-name').textContent = s.nama_aplikasi || APP.NAMA;
  FontJudul.pasang(s);
  $('#credit').textContent = s.kredit || APP.KREDIT;
  $('#nav').innerHTML = NAV.map(n => n.sep ? `<div class="nav-sep">${n.sep}</div>` :
    `<a href="#/${n.id}" class="nav-item" data-nav="${n.id}" title="${esc(n.label)}">${icon(n.icon, 20)}<span>${n.label}</span></a>`).join('');
  const sel = $('#periode-select');
  const cur = D.periodeAktif().id_periode;
  sel.innerHTML = D.periode().map(p => `<option value="${esc(p.id_periode)}" ${p.id_periode === cur ? 'selected' : ''}>${esc(p.label)}</option>`).join('');
  $('#today').textContent = fmtTgl(todayISO(), true);
}

let _lastHash = '';
async function route() {
  const hash = location.hash || '#/dashboard';
  if (State.page && State.page.isDirty && State.page.isDirty() && hash !== _lastHash && _lastHash) {
    const ok = await confirmBox('Perubahan belum disimpan', 'Ada perubahan yang belum disimpan. Tinggalkan halaman ini?', 'Tinggalkan', true);
    if (!ok) { history.replaceState(null, '', _lastHash); return; }
  }
  _lastHash = hash;
  const [name, ...params] = hash.replace(/^#\/?/, '').split('/');
  const page = PAGES[name] || PAGES.dashboard;
  State.page && State.page.destroy && State.page.destroy();
  State.page = null;
  $$('.nav-item').forEach(a => a.classList.toggle('active', a.dataset.nav === (PAGES[name] ? name : 'dashboard')));
  document.body.classList.remove('nav-open');
  document.body.classList.toggle('with-aside', !!page.aside);
  $('#page-title').textContent = page.title;
  $('#page-sub').textContent = page.sub || '';
  $('#periode-wrap').classList.toggle('hidden', !page.periode);
  const main = $('#content');
  main.innerHTML = '';
  main.classList.remove('fade-in'); void main.offsetWidth; main.classList.add('fade-in');
  try { State.page = page.render(main, params.map(decodeURIComponent)) || null; }
  catch (err) { console.error(err); main.innerHTML = errorBox(err.message); }
  main.scrollTop = 0;
  window.scrollTo(0, 0);
}

function errorBox(msg) { return `<div class="card empty-state">${icon('alert', 32)}<p>${esc(msg)}</p></div>`; }
function skeleton(n = 3) { return Array(n).fill('<div class="skel"></div>').join(''); }

/** Pilihan kelas sebagai <select>. */
function kelasSelect(id, selected, withAll) {
  return `<label class="field-inline"><span>Kelas</span><select id="${id}" class="input">
    ${withAll ? `<option value="">Semua Kelas</option>` : ''}
    ${D.levels().map(lv => `<optgroup label="Kelas ${lv}">${D.kelasByLevel(lv).map(k => `<option value="${k.id_kelas}" ${k.id_kelas === selected ? 'selected' : ''}>${esc(k.nama_kelas)}</option>`).join('')}</optgroup>`).join('')}
  </select></label>`;
}
/** Select kelas dengan tombol ‹ › untuk pindah ke kelas sebelum/berikutnya. */
function kelasStep(id, selected, withAll) {
  return `<div class="kelas-step">
    <button type="button" class="btn-icon nav-btn sm" data-step="-1" data-for="${id}" aria-label="Kelas sebelumnya" data-tip="Kelas sebelumnya">${icon('left', 18)}</button>
    ${kelasSelect(id, selected, withAll)}
    <button type="button" class="btn-icon nav-btn sm" data-step="1" data-for="${id}" aria-label="Kelas berikutnya" data-tip="Kelas berikutnya">${icon('right', 18)}</button></div>`;
}
function bindKelasStep(root) {
  $$('[data-step]', root).forEach(b => {
    const sel = $('#' + b.dataset.for, root); if (!sel) return;
    const paint = () => $$(`[data-for="${b.dataset.for}"]`, root).forEach(x => { const i = sel.selectedIndex + +x.dataset.step; x.disabled = i < 0 || i >= sel.options.length; });
    b.onclick = () => {
      const i = sel.selectedIndex + +b.dataset.step;
      if (i < 0 || i >= sel.options.length) return;
      sel.selectedIndex = i; sel.dispatchEvent(new Event('change'));
      setTimeout(paint, 0);
    };
    sel.addEventListener('change', () => setTimeout(paint, 0));
    paint();
  });
}
function rememberKelas(v) { if (v) Store.set('kelasTerakhir', v); return v; }
function lastKelas() { const k = Store.get('kelasTerakhir'); return D.kelasById(k) ? k : (D.kelas()[0] || {}).id_kelas; }

function walasLink(token) { return new URL('walas.html', location.href).href.split('#')[0].replace(/index\.html.*$/, 'walas.html') + '?t=' + encodeURIComponent(token); }
function siswaLink() { return new URL('siswa.html', location.href).href.split('#')[0]; }

/* ============================================================
 *  DASHBOARD
 * ============================================================ */
PAGES.dashboard = {
  title: 'Dashboard', aside: true, periode: true,
  render(el) {
    const s = D.settings();
    const per = D.periodeAktif();
    const siswa = D.siswa();
    el.innerHTML = `
      <section class="hero card">
        <div class="hero-text">
          <p class="hero-hi">Assalamu'alaikum,</p>
          <h2>${esc(s.nama_guru || 'Guru TIK')}</h2>
          <p class="hero-sub">Selamat mengajar di lab hari ini. Periode aktif: <b>${esc(per.label || '-')}</b></p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="#/sesi">${icon('play', 18)}<span>Mulai Sesi Lab</span></a>
            <a class="btn btn-soft" href="#/absensi">${icon('check2', 18)}<span>Isi Absensi</span></a>
          </div>
        </div>
        <div class="hero-art" aria-hidden="true">${heroArt()}</div>
      </section>
      <section class="kpis" id="kpis">
        ${kpi('users', 'Total Siswa', siswa.length, `${siswa.filter(x => x.jk === 'L').length} L · ${siswa.filter(x => x.jk === 'P').length} P`, 'green')}
        ${kpi('monitor', 'Sesi Aktif', '–', 'memuat…', 'navy')}
        ${kpi('inbox', 'Tugas Belum Dinilai', '–', 'memuat…', 'amber')}
        ${kpi('send', 'Nilai Diterima Walas', '–', 'memuat…', 'teal')}
      </section>
      <section class="dash-grid">
        <div class="card chart-card" id="ch-hadir"><div class="card-head"><h3>${icon('chart', 18)} Kehadiran per Minggu</h3></div><div class="chart-body">${skeleton(1)}</div></div>
        <div class="card chart-card" id="ch-nilai"><div class="card-head"><h3>${icon('table', 18)} Rata-rata Nilai per Kelas</h3></div><div class="chart-body">${skeleton(1)}</div></div>
        <div class="card chart-card" id="ch-tugas"><div class="card-head"><h3>${icon('upload', 18)} Tugas Masuk</h3></div><div class="chart-body">${skeleton(1)}</div></div>
        <div class="card chart-card" id="ch-tp"><div class="card-head"><h3>${icon('target', 18)} Rata-rata per TP</h3></div><div class="chart-body">${skeleton(1)}</div></div>
        <div class="card chart-card span-2" id="ch-walas"><div class="card-head"><h3>${icon('send', 18)} Status Nilai ke Wali Kelas</h3><a class="link" href="#/rapor">Kelola rapor ${icon('right', 16)}</a></div><div class="chart-body">${skeleton(1)}</div></div>
      </section>`;
    renderAside();
    let alive = true;
    swr('dash:' + per.id_periode, async () => (await Api.call('dashboard', { id_periode: per.id_periode })).data, d => { if (alive) paintDashboard(d); })
      .catch(err => toast(err.message, 'error'));
    return { destroy() { alive = false; } };
  }
};

function kpi(ic, label, value, sub, tone) {
  return `<div class="kpi kpi-${tone}"><div class="kpi-ic">${icon(ic, 22)}</div><div><p class="kpi-label">${label}</p><p class="kpi-value">${value}</p><p class="kpi-sub">${sub}</p></div></div>`;
}

function paintDashboard(d) {
  const kpis = $('#kpis'); if (!kpis) return;
  const sAktif = d.sesiAktif || [];
  const diterima = (d.status || []).filter(x => x.status === 'DITERIMA').length;
  const siswa = D.siswa();
  kpis.innerHTML =
    kpi('users', 'Total Siswa', siswa.length, `${siswa.filter(x => x.jk === 'L').length} L · ${siswa.filter(x => x.jk === 'P').length} P`, 'green') +
    kpi('monitor', 'Sesi Aktif', sAktif.length, sAktif.length ? sAktif.map(x => x.nama_kelas).join(', ') : 'tidak ada sesi', 'navy') +
    kpi('inbox', 'Tugas Belum Dinilai', d.jumlahBelumDinilai || 0, 'dari semua sesi', 'amber') +
    kpi('send', 'Nilai Diterima Walas', `${diterima}/${(d.status || []).length}`, 'kelas periode ini', 'teal');

  // Kehadiran per minggu
  const wk = (d.minggu || []).map(w => ({ label: fmtTgl(w.minggu).split(' ').slice(0, 2).join(' '), value: w.persen, tip: `Minggu ${fmtTgl(w.minggu)}: ${w.persen}% hadir` }));
  setChart('#ch-hadir', wk.length ? barChart(wk, { max: 100, suffix: '%' }) : emptyChart('Belum ada data absensi.'),
    ['Minggu mulai', 'Hadir %'], (d.minggu || []).map(w => [fmtTgl(w.minggu), w.persen + '%']));

  // Rata-rata nilai per kelas
  const kl = (d.kelas || []).filter(k => k.rata_nilai !== null).sort(sortKelas);
  setChart('#ch-nilai', kl.length ? hbarChart(kl.map(k => ({ label: k.nama_kelas, value: k.rata_nilai, tip: `${k.nama_kelas}: rata-rata ${k.rata_nilai}` })), { max: 100 }) : emptyChart('Belum ada nilai di periode ini.'),
    ['Kelas', 'Rata-rata'], kl.map(k => [k.nama_kelas, k.rata_nilai]));

  // Tugas masuk vs total
  const tg = d.tugas || [];
  setChart('#ch-tugas', tg.length ? `<div class="prog-list">${tg.map(t => {
    const pct = t.total ? Math.round(t.masuk * 100 / t.total) : 0;
    return `<a class="prog" href="#/sesi/${t.id_sesi}" title="${esc(t.judul)} — ${t.masuk} dari ${t.total} siswa mengumpulkan">
      <div class="prog-top"><span class="prog-title">${esc(t.judul)}</span><span class="prog-val">${t.masuk}/${t.total}</span></div>
      <div class="prog-sub">${esc(t.nama_kelas || '')} · ${fmtTgl(t.tanggal)}</div>
      <div class="prog-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div></a>`;
  }).join('')}</div><div class="legend"><span><i class="lg lg-on"></i>Sudah mengumpulkan</span><span><i class="lg lg-off"></i>Belum</span></div>` : emptyChart('Belum ada sesi dengan tugas.'),
    ['Sesi', 'Kelas', 'Masuk', 'Total'], tg.map(t => [t.judul, t.nama_kelas, t.masuk, t.total]));

  // Per TP
  const tps = (d.tp || []).map(t => ({ ...t, tp: D.tpById(t.id_tp) })).filter(t => t.tp).sort((a, b) => String(a.tp.kode).localeCompare(String(b.tp.kode)));
  setChart('#ch-tp', tps.length ? hbarChart(tps.map(t => ({ label: t.tp.kode, value: t.rata, tip: `${t.tp.kode} — ${t.tp.deskripsi}: ${t.rata} (${t.n} nilai)` })), { max: 100 }) : emptyChart('Kaitkan penilaian ke TP untuk melihat grafik ini.'),
    ['TP', 'Rata-rata', 'Jumlah nilai'], tps.map(t => [t.tp.kode, t.rata, t.n]));

  // Status walas
  const st = (d.status || []).slice().sort(sortKelas);
  const badge = s => s === 'DITERIMA' ? `<span class="badge b-ok">${icon('check', 14)}Diterima</span>` : s === 'TERKIRIM' ? `<span class="badge b-info">${icon('send', 14)}Terkirim</span>` : `<span class="badge b-mute">${icon('clock', 14)}Belum dikirim</span>`;
  setChart('#ch-walas', `<div class="walas-grid">${st.map(x => `<div class="walas-item"><div><b>${esc(x.nama_kelas)}</b><small>${esc(x.nama_walas || 'Wali kelas belum diisi')}</small></div>${badge(x.status)}${x.waktu_terima ? `<small class="muted">${esc(x.waktu_terima.slice(0, 16))}</small>` : ''}</div>`).join('')}</div>`);

  renderAside(d);
}

function setChart(sel, html, head, rows) {
  const card = $(sel); if (!card) return;
  const body = $('.chart-body', card);
  body.innerHTML = html;
  const h = $('.card-head', card);
  $('.tbl-toggle', h)?.remove();
  if (head && rows && rows.length) {
    const b = document.createElement('button');
    b.className = 'btn-text tbl-toggle'; b.type = 'button'; b.textContent = 'Lihat tabel';
    b.onclick = () => {
      const showing = b.dataset.on === '1';
      b.dataset.on = showing ? '0' : '1'; b.textContent = showing ? 'Lihat tabel' : 'Lihat grafik';
      body.innerHTML = showing ? html : `<table class="mini-table"><thead><tr>${head.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    };
    h.appendChild(b);
  }
}
function emptyChart(msg) { return `<div class="chart-empty">${icon('chart', 28)}<p>${esc(msg)}</p></div>`; }

/** Grafik batang vertikal (satu seri). */
function barChart(items, o = {}) {
  const max = o.max || Math.max(...items.map(i => i.value), 1);
  return `<div class="vbars" role="list">${items.map(i => `<div class="vbar" role="listitem" tabindex="0" data-tip="${esc(i.tip || i.label + ': ' + i.value)}">
    <div class="vbar-track"><span style="height:${Math.max(2, i.value * 100 / max)}%"></span></div>
    <div class="vbar-val">${i.value}${o.suffix || ''}</div><div class="vbar-label">${esc(i.label)}</div></div>`).join('')}</div>`;
}
/** Grafik batang horizontal (satu seri). */
function hbarChart(items, o = {}) {
  const max = o.max || Math.max(...items.map(i => i.value), 1);
  return `<div class="hbars" role="list">${items.map(i => `<div class="hbar" role="listitem" tabindex="0" data-tip="${esc(i.tip || '')}">
    <span class="hbar-label">${esc(i.label)}</span><span class="hbar-track"><span style="width:${Math.max(1, i.value * 100 / max)}%"></span></span><span class="hbar-val">${i.value}</span></div>`).join('')}</div>`;
}

function renderAside(d) {
  const s = D.settings();
  const aside = $('#aside');
  const sesi = d ? d.sesiAktif || [] : null;
  const belum = d ? d.belumDinilai || [] : null;
  aside.innerHTML = `
    <div class="profile">
      <div class="avatar">${s.foto_guru ? `<img src="${s.foto_guru}" alt="Foto ${esc(s.nama_guru)}">` : icon('user', 40)}</div>
      <h3>${esc(s.nama_guru || 'Guru TIK')}</h3>
      <p class="role">Guru ${esc(s.mata_pelajaran || 'TIK')}</p>
      <div class="pstats">
        <div><b>${D.kelas().length}</b><span>Kelas</span></div>
        <div><b>${D.siswa().length}</b><span>Siswa</span></div>
        <div><b>${D.tp().length}</b><span>TP</span></div>
      </div>
    </div>
    <div class="aside-sec">
      <h4>Sesi Aktif</h4>
      ${sesi === null ? skeleton(1) : sesi.length ? sesi.map(x => `<a class="aside-item" href="#/sesi/${x.id_sesi}"><span class="live-dot" aria-hidden="true"></span><div><b>${esc(x.judul)}</b><small>${esc(x.nama_kelas || '')} · ${x.login} siswa masuk</small></div>${icon('right', 16)}</a>`).join('') : `<p class="muted small">Tidak ada sesi aktif.</p><a class="btn btn-soft btn-sm" href="#/sesi">${icon('plus', 16)}<span>Buat sesi</span></a>`}
    </div>
    <div class="aside-sec">
      <h4>Tugas Belum Dinilai</h4>
      ${belum === null ? skeleton(2) : belum.length ? belum.map(x => `<a class="aside-item task" href="#/sesi/${x.id_sesi}"><span class="chk" aria-hidden="true"></span><div><b>${esc(x.nama || '-')}</b><small>${esc(x.judul || '')} · ${esc(x.nama_kelas || '')}</small></div></a>`).join('') : `<p class="muted small">Semua tugas sudah dinilai.</p>`}
    </div>`;
}

function heroArt() {
  return `<svg viewBox="0 0 260 170" width="260" height="170">
    <ellipse cx="140" cy="158" rx="110" ry="10" fill="#c8ead6"/>
    <rect x="58" y="30" width="150" height="96" rx="10" fill="#1F2A44"/>
    <rect x="66" y="38" width="134" height="80" rx="6" fill="#45BE7A"/>
    <rect x="76" y="50" width="60" height="8" rx="4" fill="#fff" opacity=".9"/>
    <rect x="76" y="64" width="90" height="6" rx="3" fill="#fff" opacity=".6"/>
    <rect x="76" y="76" width="70" height="6" rx="3" fill="#fff" opacity=".6"/>
    <rect x="150" y="84" width="10" height="24" rx="2" fill="#fff" opacity=".85"/><rect x="164" y="74" width="10" height="34" rx="2" fill="#fff"/><rect x="178" y="92" width="10" height="16" rx="2" fill="#fff" opacity=".7"/>
    <rect x="120" y="126" width="26" height="18" fill="#1F2A44"/><rect x="100" y="142" width="66" height="8" rx="4" fill="#1F2A44"/>
    <circle cx="222" cy="40" r="14" fill="#F5B83D"/><circle cx="36" cy="60" r="8" fill="#9ED9B6"/><circle cx="228" cy="112" r="6" fill="#9ED9B6"/>
  </svg>`;
}

/* ============================================================
 *  SEMUA KELAS & DETAIL KELAS
 * ============================================================ */
PAGES.kelas = {
  title: 'Semua Kelas', sub: '12 rombel kelas 4, 5, dan 6', periode: true,
  render(el, [id, tab]) {
    if (id) return renderKelasDetail(el, id, tab || 'siswa');
    const per = D.periodeAktif();
    const draw = d => {
      const byId = {}; (d && d.kelas || []).forEach(k => { byId[k.id_kelas] = k; });
      const st = {}; (d && d.status || []).forEach(k => { st[k.id_kelas] = k.status; });
      el.innerHTML = D.levels().map(lv => `<section class="level-sec"><h3 class="level-title">Kelas ${lv}</h3><div class="kelas-grid">
        ${D.kelasByLevel(lv).map(k => {
          const sk = D.siswa(k.id_kelas); const x = byId[k.id_kelas] || {};
          return `<a class="kelas-card card" href="#/kelas/${k.id_kelas}">
            <div class="kc-top"><span class="kc-level">${lv}</span><div><h4>${esc(k.nama_kelas)}</h4><small>${esc(k.nama_walas || 'Wali kelas belum diisi')}</small></div></div>
            <div class="kc-stats">
              <div><b>${sk.length}</b><span>${sk.filter(s => s.jk === 'L').length} L · ${sk.filter(s => s.jk === 'P').length} P</span></div>
              <div><b>${x.persen_hadir != null ? x.persen_hadir + '%' : '–'}</b><span>Kehadiran</span></div>
              <div><b>${x.rata_nilai != null ? x.rata_nilai : '–'}</b><span>Rata nilai</span></div>
            </div>
            <div class="kc-foot">${st[k.id_kelas] === 'DITERIMA' ? `<span class="badge b-ok">${icon('check', 14)}Nilai diterima</span>` : st[k.id_kelas] === 'TERKIRIM' ? `<span class="badge b-info">${icon('send', 14)}Terkirim</span>` : `<span class="badge b-mute">${icon('clock', 14)}Belum dikirim</span>`}${icon('right', 18)}</div>
          </a>`;
        }).join('')}</div></section>`).join('');
    };
    draw(Store.get('dash:' + per.id_periode));
    let alive = true;
    swr('dash:' + per.id_periode, async () => (await Api.call('dashboard', { id_periode: per.id_periode })).data, d => alive && draw(d)).catch(() => {});
    return { destroy() { alive = false; } };
  }
};

const KELAS_TABS = [
  ['siswa', 'Siswa', 'users'], ['denah', 'Peta Duduk', 'seat'], ['absensi', 'Absensi', 'check2'],
  ['jurnal', 'Jurnal', 'book'], ['nilai', 'Nilai', 'table'], ['rapor', 'Rapor', 'report']
];
function renderKelasDetail(el, id, tab) {
  const k = D.kelasById(id);
  if (!k) { el.innerHTML = errorBox('Kelas tidak ditemukan.'); return; }
  rememberKelas(id);
  $('#page-title').textContent = 'Kelas ' + k.nama_kelas;
  $('#page-sub').textContent = 'Wali kelas: ' + (k.nama_walas || '—');
  el.innerHTML = `<div class="tabs" role="tablist">
      <a class="btn-icon back" href="#/kelas" aria-label="Kembali ke semua kelas">${icon('left')}</a>
      ${KELAS_TABS.map(([t, l, ic]) => `<a role="tab" class="tab ${t === tab ? 'active' : ''}" aria-selected="${t === tab}" href="#/kelas/${id}/${t}">${icon(ic, 18)}<span>${l}</span></a>`).join('')}
      <button class="btn btn-soft btn-sm push-right" id="copy-walas">${icon('link', 16)}<span>Salin link walas</span></button>
    </div><div id="tab-body"></div>`;
  $('#copy-walas').onclick = async () => { await copyText(walasLink(k.token_walas)); toast('Link wali kelas ' + k.nama_kelas + ' tersalin'); };
  const page = PAGES[tab];
  return page.render($('#tab-body'), [], { kelasId: id });
}

/* ============================================================
 *  PENGATURAN
 * ============================================================ */
PAGES.pengaturan = {
  title: 'Pengaturan', sub: 'Profil, sekolah, tahun ajaran, kelas & wali kelas',
  render(el) {
    const s = D.settings();
    el.innerHTML = `
    <div class="settings-grid">
      <section class="card">
        <div class="card-head"><h3>${icon('user', 18)} Profil Guru</h3></div>
        <div class="img-pick">
          <div class="avatar lg" id="foto-prev">${s.foto_guru ? `<img src="${s.foto_guru}" alt="">` : icon('user', 40)}</div>
          <label class="btn btn-soft btn-sm">${icon('upload', 16)}<span>Unggah foto</span><input type="file" accept="image/*" id="foto-file" hidden></label>
          ${s.foto_guru ? `<button class="btn-text danger" id="foto-del">Hapus</button>` : ''}
        </div>
        ${field('nama_guru', 'Nama Guru TIK', s.nama_guru)}
        ${field('nip_guru', 'NIP (opsional)', s.nip_guru)}
        ${field('mata_pelajaran', 'Mata Pelajaran', s.mata_pelajaran)}
        <label class="field-label">Tanda tangan (scan)</label>
        <div class="ttd-pick">
          <div class="ttd-prev" id="ttd-prev">${s.ttd_guru ? `<img src="${s.ttd_guru}" alt="Tanda tangan">` : 'Belum ada tanda tangan'}</div>
          <div class="stack-sm">
            <label class="btn btn-soft btn-sm">${icon('upload', 16)}<span>Unggah tanda tangan</span><input type="file" accept="image/*" id="ttd-file" hidden></label>
            ${s.ttd_guru ? `<button class="btn-text danger" id="ttd-del">Hapus</button>` : ''}
            <small class="muted">Foto tanda tangan di kertas putih. Latar putih otomatis dihapus; tampil di halaman wali kelas & PDF.</small>
          </div>
        </div>
      </section>
      <section class="card">
        <div class="card-head"><h3>${icon('school', 18)} Sekolah & Kop Rapor</h3></div>
        <div class="img-pick">
          <div class="logo-prev" id="logo-prev">${s.logo ? `<img src="${s.logo}" alt="Logo">` : icon('school', 36)}</div>
          <label class="btn btn-soft btn-sm">${icon('upload', 16)}<span>Unggah logo</span><input type="file" accept="image/*" id="logo-file" hidden></label>
          ${s.logo ? `<button class="btn-text danger" id="logo-del">Hapus</button>` : ''}
        </div>
        ${field('nama_aplikasi', 'Nama Aplikasi', s.nama_aplikasi || APP.NAMA)}
        ${field('nama_sekolah', 'Nama Sekolah', s.nama_sekolah)}
        <div class="font-pick">
          <div class="fp-prev f-judul" id="fp-prev">${esc(s.nama_sekolah || 'Nama Sekolah')}<small id="fp-info">${s.font_judul_ver ? 'Font judul: <b>' + esc(s.font_judul_nama || '') + '</b>' : 'Font judul: bawaan. Unggah file font (mis. Renfrew) untuk nama sekolah di kop rapor &amp; halaman siswa.'}</small></div>
          <label class="btn btn-soft btn-sm">${icon('upload', 16)}<span>Unggah font</span><input type="file" accept=".ttf,.otf,.woff,.woff2" id="font-file" hidden></label>
          ${s.font_judul_ver ? `<button class="btn-text danger" id="font-del">Hapus</button>` : ''}
        </div>
        ${field('kota_ttd', 'Kota (tanda tangan)', s.kota_ttd)}
        ${field('nama_kepsek', 'Nama Kepala Sekolah', s.nama_kepsek)}
        ${field('nip_kepsek', 'NIP Kepala Sekolah (opsional)', s.nip_kepsek)}
      </section>
    </div>
    <div class="sticky-save"><button class="btn btn-primary" id="save-set">${icon('save', 18)}<span>Simpan Profil & Sekolah</span></button></div>

    <section class="card">
      <div class="card-head"><h3>${icon('calendar', 18)} Tahun Ajaran & Periode</h3>
        <label class="field-inline"><span>Periode aktif</span><select class="input" id="per-aktif">${D.periode().map(p => `<option value="${p.id_periode}" ${p.id_periode === s.id_periode_aktif ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label></div>
      <p class="muted small">Periode <b>STS</b> tidak punya NR. NR hanya ada di periode <b>SAS</b>. Tanggal TTD dipakai di kaki Daftar Nilai Rapor.</p>
      <div class="two-col">
        <div><h4 class="sub-h">Tahun Ajaran</h4><div id="g-ta"></div></div>
        <div><h4 class="sub-h">Periode</h4><div id="g-per"></div></div>
      </div>
      <div class="toolbar"><button class="btn btn-ghost btn-sm" id="add-ta">${icon('plus', 16)}<span>Tahun ajaran</span></button><button class="btn btn-ghost btn-sm" id="add-per">${icon('plus', 16)}<span>Periode</span></button><span class="grow"></span><button class="btn btn-primary btn-sm" id="save-per">${icon('save', 16)}<span>Simpan</span></button></div>
    </section>

    <section class="card">
      <div class="card-head"><h3>${icon('school', 18)} Kelas & Wali Kelas</h3><button class="btn btn-primary btn-sm" id="save-kelas">${icon('save', 16)}<span>Simpan</span></button></div>
      <p class="muted small">Isi/tempel nama wali kelas. Setiap kelas punya <b>link khusus</b> — bagikan ke wali kelasnya. Reset link bila link lama tersebar.
        Kelas baru: klik <b>Tambah kelas</b>, isi Level (angka, mis. 3) &amp; Rombel — Nama Kelas terisi otomatis. Kelas yang tidak dipakai lagi cukup dijadikan <b>Nonaktif</b> (data nilainya tetap tersimpan).</p>
      <div id="g-kelas"></div>
      <div class="toolbar"><button class="btn btn-ghost btn-sm" id="add-kelas">${icon('plus', 16)}<span>Tambah kelas</span></button></div>
    </section>

    <section class="card">
      <div class="card-head"><h3>${icon('key', 18)} Keamanan Login</h3></div>
      <form id="pw-form" class="form-row">
        ${field('pw_user', 'Username baru (opsional)', '', 'text', 'username')}
        ${field('pw_lama', 'Sandi lama', '', 'password', 'current-password')}
        ${field('pw_baru', 'Sandi baru', '', 'password', 'new-password')}
        <button class="btn btn-primary" type="submit">${icon('key', 18)}<span>Ganti Sandi</span></button>
      </form>
      <p class="muted small">Sandi disimpan di sheet <b>Users</b> pada spreadsheet database — bila lupa, buka sheet itu dan ubah langsung. Jangan bagikan file spreadsheet ke orang lain.</p>
    </section>
    <p class="about muted small">${esc(APP.NAMA)} v${APP.VERSI} · ${esc(s.kredit || APP.KREDIT)}</p>`;

    // Gambar
    const pending = {};
    const pick = (inputId, prevId, key, max) => {
      $(inputId).onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        try {
          const url = await resizeImage(f, max);
          if (url.length > 45000) { toast('Gambar terlalu detail, coba gambar lain.', 'error'); return; }
          pending[key] = url; $(prevId).innerHTML = `<img src="${url}" alt="">`;
          toast('Gambar siap — klik Simpan', 'info');
        } catch (err) { toast(err.message, 'error'); }
      };
    };
    pick('#foto-file', '#foto-prev', 'foto_guru', 220);
    pick('#logo-file', '#logo-prev', 'logo', 180);
    $('#foto-del') && ($('#foto-del').onclick = () => { pending.foto_guru = ''; $('#foto-prev').innerHTML = icon('user', 40); });
    $('#ttd-file').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        let url = await prosesTtd(f, 480);
        if (url.length > 45000) url = await prosesTtd(f, 320);
        if (url.length > 45000) { toast('Gambar terlalu besar, potong agar hanya tanda tangannya.', 'error'); return; }
        pending.ttd_guru = url; $('#ttd-prev').innerHTML = `<img src="${url}" alt="Tanda tangan">`;
        toast('Tanda tangan siap — klik Simpan', 'info');
      } catch (err) { toast(err.message, 'error'); }
    };
    $('#ttd-del') && ($('#ttd-del').onclick = () => { pending.ttd_guru = ''; $('#ttd-prev').textContent = 'Belum ada tanda tangan'; });
    $('#logo-del') && ($('#logo-del').onclick = () => { pending.logo = ''; $('#logo-prev').innerHTML = icon('school', 36); });

    // Font judul: langsung diunggah (tidak menunggu tombol Simpan)
    const setFont = (patch, f) => {
      Object.assign(State.boot.settings, patch); Store.set('boot', State.boot);
      FontJudul._ver = patch.font_judul_ver; FontJudul._mem = f; FontJudul.terapkan(f);
      if (f) Store.set('fontJudul', f); else Store.del('fontJudul');
      route();
    };
    $('#f-nama_sekolah').addEventListener('input', e => { const p = $('#fp-prev'); p.firstChild.textContent = e.target.value || 'Nama Sekolah'; });
    $('#font-file').onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      const mime = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' }[ext];
      if (!mime) { toast('Pilih file font .ttf, .otf, .woff, atau .woff2', 'error'); return; }
      if (file.size > 1.5 * 1024 * 1024) { toast('File font lebih dari 1,5 MB.', 'error'); return; }
      const buf = await file.arrayBuffer();
      try { await new FontFace('CekFont', buf).load(); } catch (err) { toast('File ini bukan font yang valid.', 'error'); return; }
      let bin = ''; const u8 = new Uint8Array(buf);
      for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      const base64 = btoa(bin);
      const nama = file.name.replace(/\.[^.]+$/, '').replace(/[-_ ]?(Regular|Reg|Normal|Book)$/i, '').replace(/[-_]+/g, ' ').trim() || 'Font Judul';
      $('#fp-info').textContent = 'Mengunggah font…';
      try {
        const r = await Api.call('uploadFont', { base64, nama_file: file.name, nama_font: nama, mime });
        setFont(r.data, { nama: r.data.font_judul_nama, ver: r.data.font_judul_ver, mime, base64 });
        toast('Font "' + nama + '" dipasang untuk nama sekolah', 'success');
      } catch (err) { toast(err.message, 'error'); $('#fp-info').textContent = 'Gagal mengunggah font.'; }
    };
    $('#font-del') && ($('#font-del').onclick = async () => {
      if (!await confirmBox('Hapus font', 'Hapus font judul? Nama sekolah kembali memakai font bawaan.', 'Hapus')) return;
      try { await Api.call('uploadFont', { base64: '' }); setFont({ font_judul_id: '', font_judul_nama: '', font_judul_ver: '', font_judul_mime: '' }, null); toast('Font dihapus'); }
      catch (err) { toast(err.message, 'error'); }
    });

    $('#save-set').onclick = e => withBusy(e.currentTarget, async () => {
      const data = Object.assign({}, pending);
      ['nama_guru', 'nip_guru', 'mata_pelajaran', 'nama_aplikasi', 'nama_sekolah', 'kota_ttd', 'nama_kepsek', 'nip_kepsek'].forEach(k => { data[k] = $('#f-' + k).value.trim(); });
      Object.assign(State.boot.settings, data); Store.set('boot', State.boot); paintShell();
      try { await Api.call('saveSettings', data); toast('Pengaturan tersimpan'); } catch (err) { toast(err.message, 'error'); }
    });

    // Tahun ajaran & periode
    const gTa = new Grid($('#g-ta'), {
      columns: [{ key: 'label', title: 'Tahun Ajaran', width: 130 }],
      data: JSON.parse(JSON.stringify(D.b.tahunAjaran || [])), newRow: () => ({ id_ta: uid('TA'), aktif: 'TRUE' })
    });
    const gPer = new Grid($('#g-per'), {
      columns: [
        { key: 'id_ta', title: 'Tahun Ajaran', width: 120, options: () => (D.b.tahunAjaran || []).concat(gTa.getData()).map(t => ({ value: t.id_ta, label: t.label })) },
        { key: 'semester', title: 'Semester', width: 90, options: OPT.semester },
        { key: 'jenis', title: 'Jenis', width: 70, options: ['STS', 'SAS'], upper: true },
        { key: 'label', title: 'Label', width: 190 },
        { key: 'tgl_ttd', title: 'Tgl TTD', width: 120, type: 'date', format: v => v ? fmtTgl(v) : '', parse: parseTanggal }
      ],
      data: JSON.parse(JSON.stringify(D.periode())), newRow: () => ({ id_periode: uid('PER'), aktif: 'FALSE' })
    });
    $('#add-ta').onclick = () => gTa.addRows(1);
    $('#add-per').onclick = () => gPer.addRows(1);
    $('#save-per').onclick = e => withBusy(e.currentTarget, async () => {
      try {
        const ta = gTa.getDirty().map(clean);
        const per = gPer.getDirty().map(p => clean(Object.assign(p, { ada_nr: String(p.jenis).toUpperCase() === 'SAS' ? 'TRUE' : 'FALSE' })));
        if (ta.length) await Api.call('saveRows', { table: 'TahunAjaran', rows: ta, deletes: gTa.takeDeleted().map(x => x.id_ta) });
        if (per.length || gPer.isDirty()) await Api.call('saveRows', { table: 'Periode', rows: per, deletes: gPer.takeDeleted().map(x => x.id_periode) });
        const aktif = $('#per-aktif').value;
        if (aktif !== s.id_periode_aktif) { await Api.call('saveSettings', { id_periode_aktif: aktif }); State.periodeId = aktif; Store.set('periodeId', aktif); }
        gTa.markClean(); gPer.markClean();
        await refreshBoot(); toast('Tahun ajaran & periode tersimpan');
      } catch (err) { toast(err.message, 'error'); }
    });

    // Kelas & walas
    const gK = new Grid($('#g-kelas'), {
      columns: [
        { key: 'level', title: 'Level', width: 60, align: 'center', validate: v => !/^\d{1,2}$/.test(String(v ?? '').trim()) ? 'Level harus angka (mis. 4)' : null },
        { key: 'rombel', title: 'Rombel', width: 120, upper: true, validate: v => !String(v ?? '').trim() ? 'Rombel wajib diisi' : null },
        { key: 'nama_kelas', title: 'Nama Kelas', width: 130, validate: (v, row, data) => v && data.some(x => x !== row && String(x.nama_kelas).trim().toLowerCase() === String(v).trim().toLowerCase()) ? 'Nama kelas sudah dipakai' : null },
        { key: 'nama_walas', title: 'Nama Wali Kelas', width: 230 },
        { key: 'no_wa_walas', title: 'No. WA Walas', width: 140, parse: v => normWa(v), validate: v => v && !/^62\d{8,13}$/.test(String(v)) ? 'Nomor WA tidak valid (mis. 0812…)' : null },
        { key: 'token_walas', title: 'Link Wali Kelas', width: 230, readOnly: true, html: (v, r) => v ? `<span class="link-cell"><button class="btn-chip" data-copy="${esc(v)}">${icon('copy', 14)}Salin</button><button class="btn-chip" data-open="${esc(v)}">${icon('eye', 14)}Buka</button><button class="btn-chip warn" data-reset="${esc(r.id_kelas)}">${icon('refresh', 14)}Reset</button></span>` : '<small class="muted">Simpan untuk membuat link</small>', format: v => v ? walasLink(v) : '' }
      ],
      data: JSON.parse(JSON.stringify((D.b.kelas || []).slice().sort(sortKelas))), newRow: () => ({ id_kelas: uid('K'), aktif: 'TRUE' })
    });
    // kolom Aktif disisipkan sebelum kolom link
    gK.setColumns(gK.o.columns.slice(0, 5).concat([{ key: 'aktif', title: 'Status', width: 95, align: 'center', options: [{ value: 'TRUE', label: 'Aktif' }, { value: 'FALSE', label: 'Nonaktif' }], format: v => String(v).toUpperCase() === 'FALSE' ? 'Nonaktif' : 'Aktif', parse: v => /^(false|nonaktif|tidak|0)$/i.test(String(v).trim()) ? 'FALSE' : 'TRUE' }], gK.o.columns.slice(5)));
    $('#add-kelas').onclick = () => gK.addRows(1);
    $('#g-kelas').addEventListener('click', async e => {
      const c = e.target.closest('[data-copy]'), o = e.target.closest('[data-open]'), r = e.target.closest('[data-reset]');
      if (c) { await copyText(walasLink(c.dataset.copy)); toast('Link wali kelas tersalin'); }
      if (o) window.open(walasLink(o.dataset.open), '_blank');
      if (r && await confirmBox('Reset link', 'Link lama untuk kelas ini tidak akan berlaku lagi. Lanjutkan?', 'Reset', true)) {
        try { await Api.call('resetToken', { id_kelas: r.dataset.reset }); await refreshBoot(); toast('Link baru dibuat'); } catch (err) { toast(err.message, 'error'); }
      }
    });
    $('#save-kelas').onclick = e => withBusy(e.currentTarget, async () => {
      try {
        const titleCase = t => String(t).toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase());
        const batch = [], ci = gK.cols.findIndex(c => c.key === 'nama_kelas');
        gK.data.forEach((r, i) => {
          if (r.level && r.rombel && !String(r.nama_kelas || '').trim()) gK.setCell(i, ci, String(r.level).trim() + ' ' + titleCase(r.rombel), batch);
        });
        gK._commitBatch(batch, true);
        if (hasGridErrors($('#g-kelas'))) return;
        const rows = gK.getDirty().map(clean);
        if (!rows.length) return toast('Tidak ada perubahan', 'info');
        await Api.call('saveRows', { table: 'Kelas', rows, deletes: [] });
        gK.markClean(); await refreshBoot(); toast('Data kelas tersimpan');
      } catch (err) { toast(err.message, 'error'); }
    });

    $('#pw-form').onsubmit = async e => {
      e.preventDefault();
      await withBusy(e.submitter, async () => {
        try {
          await Api.call('gantiSandi', { lama: $('#f-pw_lama').value, baru: $('#f-pw_baru').value, username: $('#f-pw_user').value.trim() });
          toast('Sandi berhasil diganti'); e.target.reset();
        } catch (err) { toast(err.message, 'error'); }
      });
    };
    return { isDirty: () => gTa.isDirty() || gPer.isDirty() || gK.isDirty() || Object.keys(pending).length > 0 };
  }
};

function field(id, label, value = '', type = 'text', ac = 'off') {
  return `<label class="field"><span>${label}</span><input class="input" id="f-${id}" type="${type}" value="${esc(value)}" autocomplete="${ac}"></label>`;
}

/** Buang properti internal grid sebelum dikirim. */
function clean(r) { const o = {}; Object.keys(r).forEach(k => { if (!k.startsWith('__')) o[k] = r[k]; }); return o; }

/** Terima tanggal "2026-08-12", "12/08/2026", atau "12 Agustus 2026". */
function parseTanggal(v) {
  v = String(v || '').trim(); if (!v) return '';
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = v.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (m) { const b = BULAN.findIndex(x => x.toLowerCase().startsWith(m[2].toLowerCase().slice(0, 3))); if (b >= 0) return `${m[3]}-${String(b + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return v;
}
function parseJam(v) { const m = String(v || '').trim().match(/^(\d{1,2})[:.](\d{2})/); return m ? m[1].padStart(2, '0') + ':' + m[2] : String(v || '').trim(); }
