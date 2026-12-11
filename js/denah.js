/* ============================================================
 *  DENAH LAB — 33 kursi (A1–F6), sesuai denah sekolah
 *  Tampilan dari sudut pandang guru: meja guru & pintu di bawah
 * ============================================================ */
const DENAH = {
  // Baris dari atas (6) ke bawah (1). null = tidak ada kursi.
  blok: [
    { nama: 'Kiri', kolom: ['F', 'E'], baris: [6, 5, 4, 3, 2, 1] },
    { nama: 'Tengah', kolom: ['D', 'C'], baris: [6, 5, 4, 3, 2, 1] },
    { nama: 'Kanan', kolom: ['B', 'A'], baris: [6, 5, 4, 3, 2, 1] }
  ],
  ada: new Set(['A1','A2','A3','A4','A5','B1','B2','B3','B4','B5','B6','C1','C2','C3','C4','C5',
                'D1','D2','D3','D4','D5','E1','E2','E3','E4','E5','E6','F1','F2','F3','F4','F5','F6']),
  semua() { return Array.from(this.ada); }
};

/**
 * Render denah.
 * @param {Object} o
 *  - seats: { 'A1': {id_siswa, nama, jk}, ... }
 *  - lit:   { id_siswa: {waktu} }  → kursi menyala (sudah login)
 *  - selected: kode kursi terpilih
 *  - mode: 'guru' | 'siswa' | 'atur'
 *  - showNames: true
 */
function denahHTML(o = {}) {
  const seats = o.seats || {};
  const lit = o.lit || {};
  const blok = DENAH.blok.map(b => {
    const cells = [];
    b.baris.forEach(r => b.kolom.forEach(k => {
      const code = k + r;
      if (!DENAH.ada.has(code)) { cells.push('<div class="seat none" aria-hidden="true"></div>'); return; }
      const s = seats[code];
      const on = s && lit[s.id_siswa];
      const cls = ['seat', s ? 'filled' : 'empty', s && s.jk === 'P' ? 'p' : '', s && s.jk === 'L' ? 'l' : '', on ? 'lit' : '', o.selected === code ? 'selected' : ''].join(' ');
      const nama = s ? esc(shortName(s.nama)) : (o.mode === 'siswa' ? '' : 'Kosong');
      const tip = s ? `${code} · ${s.nama}${on ? ' · masuk ' + fmtWaktu(lit[s.id_siswa].waktu) : ''}` : code + ' kosong';
      const tag = o.mode === 'view' ? 'div' : 'button';
      cells.push(`<${tag} class="${cls}" data-seat="${code}" ${s ? `data-id="${s.id_siswa}"` : ''} ${tag === 'button' ? 'type="button"' : ''} title="${esc(tip)}" aria-label="${esc(tip)}" ${o.mode === 'atur' && s ? 'draggable="true"' : ''}>
        <span class="seat-code">${code}</span><span class="seat-name">${nama}</span>${on ? '<span class="seat-dot" aria-hidden="true"></span>' : ''}</${tag}>`);
    }));
    return `<div class="denah-blok" aria-label="Blok ${b.nama}">${cells.join('')}</div>`;
  }).join('');
  return `<div class="denah ${o.mode ? 'denah-' + o.mode : ''}">
    <div class="denah-grid">${blok}</div>
    <div class="denah-front">
      <div class="meja-guru">${icon('monitor', 16)} Meja Guru</div>
      <div class="pintu">${icon('door', 16)} Pintu</div>
    </div>
  </div>`;
}

function shortName(n) {
  const p = String(n || '').trim().split(/\s+/);
  if (p.length <= 2) return p.join(' ');
  return p[0] + ' ' + p[1] + ' ' + p.slice(2).map(x => x[0] + '.').join('');
}

/** Ubah daftar siswa jadi peta kursi. */
function seatMap(siswa) {
  const m = {};
  siswa.forEach(s => { if (s.no_duduk) m[String(s.no_duduk).toUpperCase()] = s; });
  return m;
}
