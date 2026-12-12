/* ============================================================
 *  CORE — API, cache lokal, ikon, toast, modal, util
 *  Dipakai oleh halaman Guru, Siswa, dan Wali Kelas
 * ============================================================ */

/* ---------- Penyimpanan lokal (agar halaman tampil instan) ---------- */
const Store = {
  prefix: 'nlk:',
  get(key, def = null) {
    try { const v = localStorage.getItem(this.prefix + key); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
  },
  set(key, val) {
    try { localStorage.setItem(this.prefix + key, JSON.stringify(val)); } catch (e) { /* kuota penuh: abaikan */ }
  },
  del(key) { localStorage.removeItem(this.prefix + key); },
  clearAll() { Object.keys(localStorage).filter(k => k.startsWith(this.prefix)).forEach(k => localStorage.removeItem(k)); }
};

/* ---------- API ke Google Apps Script ---------- */
const Api = {
  token: Store.get('token'),
  onAuthExpired: null,

  /**
   * Panggil action di GAS. POST + text/plain (tanpa preflight CORS).
   * Otomatis mencoba ulang bila jaringan putus / server sibuk.
   */
  async call(action, data = {}, opts = {}) {
    const retries = opts.retries ?? 2;
    let lastErr;
    for (let i = 0; i <= retries; i++) {
      try {
        const res = await fetch(GAS_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action, data, token: this.token })
        });
        const text = await res.text();
        let json;
        try { json = JSON.parse(text); } catch (e) { throw Object.assign(new Error('Respon server tidak valid'), { busy: true }); }
        if (json.success) return json;
        if (json.code === 'AUTH' && !opts.public) { this.onAuthExpired && this.onAuthExpired(); }
        if (json.code === 'BUSY') throw Object.assign(new Error(json.message), { busy: true });
        const err = new Error(json.message || 'Terjadi kesalahan');
        err.code = json.code;
        throw err;
      } catch (err) {
        lastErr = err;
        const retryable = err.busy || err.name === 'TypeError'; // TypeError = gagal jaringan
        if (!retryable || i === retries) break;
        await sleep(500 * Math.pow(2, i) + Math.random() * 600);
      }
    }
    if (lastErr && lastErr.name === 'TypeError') lastErr.message = 'Tidak dapat terhubung ke server. Periksa internet.';
    throw lastErr;
  },

  setToken(t) { this.token = t; t ? Store.set('token', t) : Store.del('token'); }
};

/**
 * Stale-while-revalidate: tampilkan data cache SEKARANG,
 * lalu ambil versi terbaru di belakang layar dan panggil onData lagi bila berubah.
 */
async function swr(key, fetcher, onData) {
  const cached = Store.get(key);
  if (cached != null) onData(cached, true);
  try {
    const fresh = await fetcher();
    if (JSON.stringify(fresh) !== JSON.stringify(cached)) { Store.set(key, fresh); onData(fresh, false); }
    return fresh;
  } catch (err) {
    if (cached == null) throw err;
    return cached;
  }
}

/* ---------- Util ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
const isTrue = v => v === true || String(v).toUpperCase() === 'TRUE';
const num = v => { if (v === '' || v == null) return null; const n = Number(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
function fmtTgl(iso, withDay = false) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso || '';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return (withDay ? HARI[d.getDay()] + ', ' : '') + (+m[3]) + ' ' + BULAN[+m[2] - 1] + ' ' + m[1];
}
function fmtWaktu(s) { const m = String(s || '').match(/(\d{2}):(\d{2})/); return m ? m[1] + ':' + m[2] : ''; }
function sortKelas(a, b) { return String(a.level).localeCompare(String(b.level)) || String(a.nama_kelas).localeCompare(String(b.nama_kelas)); }

/** Pecah teks TSV dari Excel/Sheets (mendukung sel berkutip & baris baru dalam sel). */
function parseTSV(text) {
  text = String(text || '').replace(/\r\n?/g, '\n');
  if (text.endsWith('\n')) text = text.slice(0, -1);
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === '\t') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  row.push(cell); rows.push(row);
  return rows;
}
function toTSV(rows) {
  return rows.map(r => r.map(v => {
    const s = String(v ?? '');
    return /[\t\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join('\t')).join('\n');
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  }
}

/* ---------- Muat pustaka hanya saat dibutuhkan (lazy) ---------- */
const _scripts = {};
function loadScript(src) {
  if (!_scripts[src]) _scripts[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('Gagal memuat ' + src));
    document.head.appendChild(s);
  });
  return _scripts[src];
}

/**
 * Unduh .xlsx — sheets: [{name, aoa:[[...]], merges:[{s:{r,c},e:{r,c}}], cols:[{wch}],
 *   rows:[{hpt}], textCols:[c], style:(r,c,v)=>styleObj|null}]
 * Pakai xlsx-js-style (SheetJS + dukungan font, warna, border).
 */
async function exportXlsx(filename, sheets) {
  toast('Menyiapkan file Excel…', 'info', 1200);
  await loadScript('https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js');
  const wb = XLSX.utils.book_new();
  sheets.forEach(sh => {
    // Angka jadi number (kecuali kolom teks seperti NIS/NISN agar 0 di depan tidak hilang).
    // Sel kosong dibiarkan null agar teks panjang di sebelahnya bisa "meluber" seperti di Excel.
    const aoa = sh.aoa.map(r => r.map((v, c) => {
      if (v === '' || v == null) return null;
      if ((sh.textCols || []).includes(c)) return String(v);
      return /^-?\d+([.,]\d+)?$/.test(String(v).trim()) ? num(v) : v;
    }));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    if (sh.merges) ws['!merges'] = sh.merges;
    if (sh.cols) ws['!cols'] = sh.cols;
    if (sh.rows) ws['!rows'] = sh.rows;
    if (sh.margins) ws['!margins'] = sh.margins;
    if (sh.style) {
      const width = Math.max(...sh.aoa.map(r => r.length));
      sh.aoa.forEach((row, r) => {
        for (let c = 0; c < width; c++) {
          const st = sh.style(r, c, row[c]);
          if (!st) continue;
          const a = XLSX.utils.encode_cell({ r, c });
          if (!ws[a]) {
            if (!st.border && !st.fill) continue; // sel kosong tanpa border dibiarkan, agar teks tetap meluber
            ws[a] = { t: 's', v: '' };
          }
          ws[a].s = st;
        }
      });
    }
    XLSX.utils.book_append_sheet(wb, ws, String(sh.name || 'Sheet1').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  });
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : filename + '.xlsx');
}

function fileToBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = () => rej(new Error('Gagal membaca file'));
    r.readAsDataURL(file);
  });
}

/** Perkecil gambar (logo/foto) jadi dataURL ringan agar bisa disimpan di Sheet. */
function resizeImage(file, max = 192, type = 'image/webp', quality = 0.86) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let url = c.toDataURL(type, quality);
      if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/png');
      URL.revokeObjectURL(img.src);
      res(url);
    };
    img.onerror = () => rej(new Error('File bukan gambar'));
    img.src = URL.createObjectURL(file);
  });
}

function deviceId() {
  let id = Store.get('device');
  if (!id) { id = uid('PC'); Store.set('device', id); }
  return id;
}

/* ---------- Ikon SVG (garis, gaya Lucide) ---------- */
const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  school: '<path d="M14 22v-4a2 2 0 1 0-4 0v4"/><path d="m18 10 4 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8l4-2"/><path d="M18 5v17"/><path d="m4 6 8-4 8 4"/><path d="M6 5v17"/><circle cx="12" cy="9" r="2"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  seat: '<path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3"/><path d="M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M5 18v2"/><path d="M19 18v2"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  check2: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/>',
  report: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
  settings: '<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M1 14h6"/><path d="M9 8h6"/><path d="M17 16h6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  whatsapp: '<path d="M3.5 20.5l1.2-4.3A8.5 8.5 0 1 1 8 19.4z"/><path d="M9 8.6c0 3.4 3 6.4 6.4 6.4l1.1-1.4-2-1-1 .9a5 5 0 0 1-2.9-2.9l.9-1-1-2z"/>',
  sortdown: '<path d="M7 4v16"/><path d="M3 16l4 4 4-4"/><path d="M14 5h7"/><path d="M14 10h5"/><path d="M14 15h3"/>',
  sortup: '<path d="M7 20V4"/><path d="M3 8l4-4 4 4"/><path d="M14 5h3"/><path d="M14 10h5"/><path d="M14 15h7"/>',
  sortnone: '<path d="M7 4v16"/><path d="M3 8l4-4 4 4"/><path d="M3 16l4 4 4-4"/><path d="M14 8h6"/><path d="M14 16h6"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  refresh: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.4 10.4 0 0 1 12 5c7 0 10 7 10 7a13 13 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.39-1.61"/><path d="m2 2 20 20"/>',
  play: '<path d="M6 3l14 9-14 9z"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  user: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
  door: '<path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3"/><path d="M13 20h9"/><path d="M10 12v.01"/><path d="M13 4.56v16.16a1 1 0 0 1-1.24.97L5 20V5.56a2 2 0 0 1 1.51-1.94l4-1A2 2 0 0 1 13 4.56Z"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 16v-5"/><path d="M12 16V8"/><path d="M17 16v-9"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  trend: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  grad: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>'
};
function icon(name, size = 20, cls = '') {
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

/* ---------- Toast ---------- */
function toast(msg, type = 'success', ms = 2800) {
  let wrap = $('#toasts');
  if (!wrap) { wrap = document.createElement('div'); wrap.id = 'toasts'; wrap.setAttribute('role', 'status'); wrap.setAttribute('aria-live', 'polite'); document.body.appendChild(wrap); }
  const t = document.createElement('div');
  const ic = { success: 'check', error: 'alert', info: 'info', warn: 'alert' }[type] || 'info';
  t.className = 'toast toast-' + type;
  t.innerHTML = icon(ic, 18) + '<span>' + esc(msg) + '</span>';
  wrap.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 250); }, ms);
}

/* ---------- Modal ---------- */
function modal({ title = '', body = '', actions = [], wide = false, onClose } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-head"><h3>${esc(title)}</h3><button class="btn-icon" data-close aria-label="Tutup">${icon('x')}</button></div>
    <div class="modal-body"></div><div class="modal-foot"></div></div>`;
  const bodyEl = $('.modal-body', back);
  if (typeof body === 'string') bodyEl.innerHTML = body; else bodyEl.appendChild(body);
  const foot = $('.modal-foot', back);
  if (!actions.length) foot.remove();
  const close = () => { back.classList.remove('show'); document.removeEventListener('keydown', onKey); setTimeout(() => back.remove(), 200); onClose && onClose(); };
  actions.forEach(a => {
    const b = document.createElement('button');
    b.className = 'btn ' + (a.cls || 'btn-ghost');
    b.innerHTML = (a.icon ? icon(a.icon, 18) : '') + '<span>' + esc(a.label) + '</span>';
    b.onclick = async () => { if (a.onClick) { const r = await a.onClick(b); if (r === false) return; } close(); };
    foot.appendChild(b);
  });
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('mousedown', e => { if (e.target === back) close(); });
  $('[data-close]', back).onclick = close;
  document.body.appendChild(back);
  requestAnimationFrame(() => back.classList.add('show'));
  setTimeout(() => { const f = $('input,select,textarea', bodyEl); f && f.focus(); }, 60);
  return { el: back, body: bodyEl, close };
}

function confirmBox(title, message, okLabel = 'Ya, lanjutkan', danger = false) {
  return new Promise(res => {
    let done = false;
    modal({
      title, body: `<p class="muted pre">${esc(message)}</p>`,
      actions: [
        { label: 'Batal', onClick: () => { done = true; res(false); } },
        { label: okLabel, cls: danger ? 'btn-danger' : 'btn-primary', onClick: () => { done = true; res(true); } }
      ],
      onClose: () => { if (!done) res(false); }
    });
  });
}

/** Tombol dengan status loading. */
async function withBusy(btn, fn) {
  if (!btn) return fn();
  if (btn.disabled) return;
  btn.disabled = true; btn.classList.add('loading');
  try { return await fn(); } finally { btn.disabled = false; btn.classList.remove('loading'); }
}

/* ---------- Font judul (mis. Renfrew untuk nama sekolah) ----------
 * Font diunggah guru di Pengaturan, disimpan di Drive, lalu disimpan di
 * browser (localStorage) per versi — jadi hanya diunduh sekali. */
const FontJudul = {
  css: '', nama: '', _ver: null, _mem: null,
  async pasang(s) {
    s = s || {};
    const ver = s.font_judul_ver || '';
    if (ver === this._ver) return;
    this._ver = ver;
    if (!ver) { this.terapkan(null); Store.del('fontJudul'); return; }
    let f = this._mem || Store.get('fontJudul');
    if (f && f.ver === ver) { this.terapkan(f); return; }
    try {
      const r = await Api.call('fontJudul');
      f = r.data;
      if (f && f.base64) { this._mem = f; Store.set('fontJudul', f); this.terapkan(f); }
    } catch (e) { /* gagal unduh: pakai font bawaan */ }
  },
  terapkan(f) {
    let st = document.getElementById('font-judul-css');
    if (!f) { if (st) st.remove(); this.css = ''; this.nama = ''; document.documentElement.classList.remove('ada-font-judul'); return; }
    this.nama = f.nama || '';
    this.css = `@font-face{font-family:'FontJudul';src:url(data:${f.mime || 'font/ttf'};base64,${f.base64});font-display:swap}`;
    if (!st) { st = document.createElement('style'); st.id = 'font-judul-css'; document.head.appendChild(st); }
    st.textContent = this.css;
    document.documentElement.classList.add('ada-font-judul');
  }
};

/* ---------- Cari & urutkan siswa (Absensi, Bank Nilai) ---------- */
const URUT_SISWA = [{ k: 'absen', label: 'No absen' }, { k: 'duduk', label: 'Tempat duduk' }, { k: 'nama', label: 'Nama' }];
/** A1 → 6501, B3 → 6603 …; tanpa kursi di paling bawah. */
function kunciKursi(k) { const m = /^([A-Z])(\d+)$/i.exec(String(k || '').trim()); return m ? m[1].toUpperCase().charCodeAt(0) * 100 + Number(m[2]) : 1e9; }
function urutSiswa(list, mode) {
  const a = list.slice();
  const absen = s => Number(s.no_absen) || 999;
  if (mode === 'duduk') a.sort((x, y) => kunciKursi(x.no_duduk) - kunciKursi(y.no_duduk) || absen(x) - absen(y));
  else if (mode === 'nama') a.sort((x, y) => String(x.nama).localeCompare(String(y.nama), 'id'));
  else a.sort((x, y) => absen(x) - absen(y) || String(x.nama).localeCompare(String(y.nama), 'id'));
  return a;
}
function cocokSiswa(s, q) {
  q = String(q || '').trim().toLowerCase(); if (!q) return true;
  return String(s.nama || '').toLowerCase().includes(q) || [s.nis, s.nisn].some(v => v && String(v).includes(q)) || String(s.no_duduk || '').toLowerCase() === q;
}
function cariUrutHtml(id, mode, q = '') {
  return `<div class="cari-urut">
    <label class="field-inline search"><span class="sr-only">Cari siswa</span>${icon('search', 16)}<input class="input" id="${id}-cari" placeholder="Cari nama / NIS / kursi (mis. B3)" autocomplete="off" value="${esc(q)}"></label>
    <div class="seg seg-sm" id="${id}-urut" role="group" aria-label="Urutkan">${URUT_SISWA.map(u => `<button type="button" class="seg-btn ${u.k === mode ? 'active' : ''}" data-urut="${u.k}">${u.label}</button>`).join('')}</div>
    <span class="cari-info muted small" id="${id}-info"></span></div>`;
}

/* ---------- Tanda tangan guru (scan) ---------- */
function ttdGuruImg(s) { return s && s.ttd_guru ? `<img class="ttd-img" src="${s.ttd_guru}" alt="Tanda tangan ${esc(s.nama_guru || 'guru')}">` : ''; }
/** Kecilkan scan tanda tangan & buat latar putih/abu terang menjadi transparan. */
function prosesTtd(file, maxW = 480) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, maxW / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        const l = (p[i] + p[i + 1] + p[i + 2]) / 3;
        if (l > 200) p[i + 3] = 0;                                   // latar kertas → transparan
        else if (l > 150) p[i + 3] = Math.round(p[i + 3] * (200 - l) / 50); // tepi halus
      }
      g.putImageData(d, 0, 0);
      URL.revokeObjectURL(img.src);
      let url = c.toDataURL('image/webp', 0.9);
      if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/png');
      res(url);
    };
    img.onerror = () => rej(new Error('File bukan gambar'));
    img.src = URL.createObjectURL(file);
  });
}

/* ---------- Unduh PDF (html2pdf dimuat hanya saat dibutuhkan) ---------- */
const PDF_LIB = 'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.3/dist/html2pdf.bundle.min.js';
function muatScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`) && window.html2pdf) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Gagal memuat pembuat PDF'));
    document.head.appendChild(s);
  });
}
async function unduhPdf(el, filename) {
  toast('Menyiapkan PDF…', 'info', 2500);
  try {
    await muatScript(PDF_LIB);
    document.body.classList.add('pdf-mode');
    await new Promise(r => setTimeout(r, 60));
    // Halaman PDF selebar isi kertas (berproporsi A4), jadi tidak ada kolom terpotong;
    // saat dicetak, "sesuaikan ke halaman" membuatnya pas di A4.
    const mm = px => px * 25.4 / 96, w = Math.max(el.scrollWidth, el.offsetWidth), m = 28;
    const pw = mm(w + m * 2), ph = pw * 297 / 210;
    await window.html2pdf().set({
      margin: mm(m), filename: filename.replace(/[\\/:*?"<>|]+/g, '-') + '.pdf',
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0 },
      jsPDF: { unit: 'mm', format: [pw, ph], orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.paper-ttd'] }
    }).from(el).save();
    toast('PDF terunduh', 'success');
  } catch (err) {
    toast('PDF gagal dibuat, dibuka jendela cetak — pilih "Simpan sebagai PDF".', 'warn', 5000);
    window.print();
  } finally { document.body.classList.remove('pdf-mode'); }
}
