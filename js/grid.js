/* ============================================================
 *  GRID — Tabel ala spreadsheet
 *  - Blok sel (klik-seret / Shift+panah), Ctrl+A
 *  - Ctrl+C / Ctrl+V dari & ke Excel / Google Sheets (TSV)
 *  - Ketik langsung untuk mengubah, Enter/Tab/panah untuk pindah
 *  - Delete mengosongkan, Ctrl+Z membatalkan
 *  - Penanda sel berubah & validasi (sel merah)
 * ============================================================ */
class Grid {
  constructor(container, opt) {
    this.el = typeof container === 'string' ? $(container) : container;
    this.o = Object.assign({ columns: [], data: [], readOnly: false, allowInsert: true, rowNumbers: true, freeze: 0, newRow: () => ({}), height: '' }, opt);
    this.cols = this.o.columns;
    this.data = this.o.data || [];
    this.dirty = new Set();
    this.undoStack = [];
    this.anchor = null; this.focus = null;
    this.editing = null;
    this._build();
    this.render();
  }

  /* ---------- Struktur DOM ---------- */
  _build() {
    this.el.classList.add('grid-host');
    this.el.innerHTML = '';
    this.wrap = document.createElement('div');
    this.wrap.className = 'grid-wrap' + (this.o.readOnly ? ' ro' : '');
    if (this.o.height) this.wrap.style.maxHeight = this.o.height;
    this.table = document.createElement('table');
    this.table.className = 'grid';
    this.sink = document.createElement('textarea');
    this.sink.className = 'grid-sink';
    this.sink.setAttribute('aria-label', 'Tabel data. Gunakan panah untuk berpindah, Ctrl+C untuk menyalin, Ctrl+V untuk menempel.');
    this.wrap.appendChild(this.table);
    this.el.appendChild(this.sink);
    this.el.appendChild(this.wrap);
    // datalist untuk kolom dengan pilihan
    this.cols.forEach((c, i) => {
      if (!c.options) return;
      const dl = document.createElement('datalist');
      dl.id = 'dl-' + Math.random().toString(36).slice(2);
      c._dl = dl.id;
      this.el.appendChild(dl);
      c._dlEl = dl;
    });
    this._fillDatalists();
    this._events();
  }

  _opts(c, row) {
    const o = typeof c.options === 'function' ? c.options(row) : c.options;
    return (o || []).map(x => typeof x === 'object' ? x : { value: x, label: x });
  }
  _fillDatalists() {
    this.cols.forEach(c => { if (c._dlEl) c._dlEl.innerHTML = this._opts(c, {}).map(o => `<option value="${esc(o.label)}">`).join(''); });
  }

  /* ---------- Render ---------- */
  render() {
    const rn = this.o.rowNumbers;
    let head = '<thead>';
    if (this.o.groups) {
      head += '<tr class="grp">' + (rn ? '<th class="rn" rowspan="2"></th>' : '');
      this.o.groups.forEach(g => {
        head += `<th colspan="${g.span || 1}" ${g.merge ? 'rowspan="2"' : ''} class="${g.merge ? 'hd' : ''}" ${g.merge ? `data-c="${g.col}"` : ''}>${esc(g.title)}</th>`;
      });
      head += '</tr>';
    }
    head += '<tr>' + (rn && !this.o.groups ? '<th class="rn" title="Pilih semua">#</th>' : '');
    const merged = new Set((this.o.groups || []).filter(g => g.merge).map(g => g.col));
    this.cols.forEach((c, i) => {
      if (merged.has(i)) return;
      head += `<th class="hd ${c.cls || ''}" data-c="${i}" style="${this._colStyle(i, true)}">${c.headerHtml ? c.headerHtml(c) : esc(c.title)}</th>`;
    });
    head += '</tr></thead>';
    this.table.innerHTML = head + '<tbody></tbody><tfoot></tfoot>';
    this.tbody = $('tbody', this.table);
    this.tfoot = $('tfoot', this.table);
    this.renderBody();
  }

  _colStyle(i, isHead) {
    const c = this.cols[i];
    let s = c.width ? `min-width:${c.width}px;width:${c.width}px;` : '';
    if (i < this.o.freeze) {
      let left = this.o.rowNumbers ? 44 : 0;
      for (let k = 0; k < i; k++) left += this.cols[k].width || 100;
      s += `position:sticky;left:${left}px;z-index:${isHead ? 4 : 2};`;
    }
    if (c.align) s += `text-align:${c.align};`;
    return s;
  }

  renderBody() {
    const rn = this.o.rowNumbers;
    const html = [];
    this.data.forEach((row, r) => {
      let tr = `<tr data-r="${r}" class="${this.o.rowClass ? this.o.rowClass(row) : ''}">` + (rn ? `<td class="rn">${r + 1}</td>` : '');
      this.cols.forEach((c, ci) => { tr += this._cellHtml(row, r, c, ci); });
      html.push(tr + '</tr>');
    });
    if (!this.data.length) html.push(`<tr class="empty"><td colspan="${this.cols.length + (rn ? 1 : 0)}">${this.o.emptyText || 'Belum ada data. Tempel (Ctrl+V) dari Excel atau klik Tambah Baris.'}</td></tr>`);
    this.tbody.innerHTML = html.join('');
    this.renderFooter();
    this._paintSel();
  }

  _cellHtml(row, r, c, ci) {
    const v = row[c.key];
    const disp = this._display(c, v, row);
    const err = c.validate && !this.o.readOnly ? c.validate(v, row, this.data) : null;
    const ro = this.o.readOnly || c.readOnly;
    const cls = ['cell', ro ? 'ro' : '', err ? 'err' : '', this._isDirty(row, c.key) ? 'chg' : '', c.cls || '', c.cellClass ? c.cellClass(v, row) : ''].join(' ');
    const content = c.html ? c.html(v, row) : esc(disp);
    return `<td class="${cls}" data-r="${r}" data-c="${ci}" style="${this._colStyle(ci)}"${err ? ` title="${esc(err)}"` : ''}>${content}</td>`;
  }

  renderFooter() {
    if (!this.o.footer) { this.tfoot.innerHTML = ''; return; }
    const rows = this.o.footer(this.data) || [];
    const rn = this.o.rowNumbers ? '<td class="rn"></td>' : '';
    this.tfoot.innerHTML = rows.map(fr => '<tr>' + rn + fr.map(cell => {
      const o = typeof cell === 'object' && cell !== null ? cell : { v: cell };
      return `<td colspan="${o.span || 1}" class="${o.cls || ''}" style="${o.align ? 'text-align:' + o.align : ''}">${esc(o.v ?? '')}</td>`;
    }).join('') + '</tr>').join('');
  }

  _display(c, v, row) {
    if (c.format) return c.format(v, row);
    if (c.options) { const o = this._opts(c, row).find(x => String(x.value) === String(v)); return o ? o.label : (v ?? ''); }
    return v ?? '';
  }

  _parse(c, text, row) {
    let v = String(text ?? '').trim();
    if (c.parse) return c.parse(v, row);
    if (c.options && v !== '') {
      const o = this._opts(c, row).find(x => String(x.label).toLowerCase() === v.toLowerCase() || String(x.value).toLowerCase() === v.toLowerCase());
      return o ? o.value : v;
    }
    if (c.upper) v = v.toUpperCase();
    if (c.type === 'number' && v !== '') v = v.replace(',', '.');
    return v;
  }

  _isDirty(row, key) { return row.__chg && row.__chg[key]; }

  /* ---------- Data API ---------- */
  setData(data) { this.data = data; this.dirty.clear(); this.undoStack = []; this.anchor = this.focus = null; this._fillDatalists(); this.renderBody(); }
  getData() { return this.data; }
  getDirty() { return Array.from(this.dirty); }
  isDirty() { return this.dirty.size > 0 || !!this._deleted?.length; }
  markClean() { this.data.forEach(r => delete r.__chg); this.dirty.clear(); this._deleted = []; this.renderBody(); }
  takeDeleted() { const d = this._deleted || []; this._deleted = []; return d; }
  refresh() { this._fillDatalists(); this.renderBody(); }
  setColumns(cols, groups) { this.cols = this.o.columns = cols; if (groups !== undefined) this.o.groups = groups; this._build(); this.render(); }

  addRows(n = 1) {
    for (let i = 0; i < n; i++) { const r = this.o.newRow(); r.__new = true; this.data.push(r); this.dirty.add(r); }
    this.renderBody();
    this.select(this.data.length - n, 0);
    this._emit();
  }

  deleteSelectedRows() {
    const s = this._rect(); if (!s) return [];
    const removed = this.data.splice(s.r1, s.r2 - s.r1 + 1);
    this._deleted = (this._deleted || []).concat(removed.filter(r => !r.__new));
    removed.forEach(r => this.dirty.delete(r));
    this.anchor = this.focus = null;
    this.renderBody(); this._emit();
    return removed;
  }

  setCell(r, ci, value, batch) {
    const c = this.cols[ci], row = this.data[r];
    if (!c || !row || c.readOnly || this.o.readOnly) return;
    const nv = this._parse(c, value, row);
    const old = row[c.key] ?? '';
    if (String(old) === String(nv)) return;
    row[c.key] = nv;
    row.__chg = row.__chg || {}; row.__chg[c.key] = true;
    this.dirty.add(row);
    batch && batch.push({ row, key: c.key, old, nv });
  }

  _commitBatch(batch, rerender = true) {
    if (!batch.length) return;
    this.undoStack.push(batch);
    if (this.undoStack.length > 100) this.undoStack.shift();
    if (rerender) this.renderBody(); else this._refreshCells(batch);
    this._emit(batch);
  }

  _refreshCells(batch) {
    const rows = new Set(batch.map(b => b.row));
    rows.forEach(row => {
      const r = this.data.indexOf(row);
      const tr = this.tbody.querySelector(`tr[data-r="${r}"]`);
      if (!tr) return;
      this.cols.forEach((c, ci) => {
        const td = tr.querySelector(`td[data-c="${ci}"]`);
        if (td) td.outerHTML = this._cellHtml(row, r, c, ci);
      });
    });
    // validasi lintas-baris (mis. nomor duduk ganda) → render ulang cepat
    if (this.cols.some(c => c.crossValidate)) this.renderBody(); else { this.renderFooter(); this._paintSel(); }
  }

  undo() {
    const b = this.undoStack.pop(); if (!b) return;
    b.forEach(x => { x.row[x.key] = x.old; });
    this.renderBody(); this._emit(b);
    toast('Perubahan dibatalkan', 'info', 1200);
  }

  _emit(batch) { this.o.onChange && this.o.onChange(batch || [], this); }

  /* ---------- Seleksi ---------- */
  select(r, c, extend) {
    r = Math.max(0, Math.min(this.data.length - 1, r));
    c = Math.max(0, Math.min(this.cols.length - 1, c));
    if (this.data.length === 0) return;
    this.focus = { r, c };
    if (!extend || !this.anchor) this.anchor = { r, c };
    this._paintSel();
    const td = this._td(r, c);
    td && td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  selectAll() { if (!this.data.length) return; this.anchor = { r: 0, c: 0 }; this.focus = { r: this.data.length - 1, c: this.cols.length - 1 }; this._paintSel(); }
  selectColumn(c) { if (!this.data.length) return; this.anchor = { r: 0, c }; this.focus = { r: this.data.length - 1, c }; this._paintSel(); }
  selectRow(r) { this.anchor = { r, c: 0 }; this.focus = { r, c: this.cols.length - 1 }; this._paintSel(); }

  _rect() {
    if (!this.anchor || !this.focus) return null;
    return { r1: Math.min(this.anchor.r, this.focus.r), r2: Math.max(this.anchor.r, this.focus.r), c1: Math.min(this.anchor.c, this.focus.c), c2: Math.max(this.anchor.c, this.focus.c) };
  }
  _td(r, c) { return this.tbody.querySelector(`td[data-r="${r}"][data-c="${c}"]`); }

  _paintSel() {
    $$('.sel,.act', this.tbody).forEach(td => td.classList.remove('sel', 'act'));
    $$('th.hsel', this.table).forEach(th => th.classList.remove('hsel'));
    const s = this._rect(); if (!s) return;
    for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) { const td = this._td(r, c); td && td.classList.add('sel'); }
    const a = this._td(this.focus.r, this.focus.c); a && a.classList.add('act');
    for (let c = s.c1; c <= s.c2; c++) { const th = this.table.querySelector(`th[data-c="${c}"]`); th && th.classList.add('hsel'); }
    if (this.o.onSelect) this.o.onSelect(s, this);
  }

  /** Teks TSV dari seleksi (untuk Ctrl+C). */
  selectionTSV() {
    const s = this._rect(); if (!s) return '';
    const out = [];
    for (let r = s.r1; r <= s.r2; r++) {
      const line = [];
      for (let c = s.c1; c <= s.c2; c++) line.push(this._display(this.cols[c], this.data[r][this.cols[c].key], this.data[r]));
      out.push(line);
    }
    return toTSV(out);
  }
  columnTSV(ci) { return toTSV(this.data.map(row => [this._display(this.cols[ci], row[this.cols[ci].key], row)])); }
  allTSV(withHeader = true) {
    const rows = this.data.map(row => this.cols.map(c => this._display(c, row[c.key], row)));
    if (withHeader) rows.unshift(this.cols.map(c => c.title));
    return toTSV(rows);
  }

  /* ---------- Tempel ---------- */
  paste(text) {
    if (this.o.readOnly) return;
    const s = this._rect();
    if (!s) { toast('Klik sel tujuan dulu, lalu tempel (Ctrl+V).', 'info'); return; }
    const block = parseTSV(text);
    const batch = [];
    let grew = false;
    if (block.length === 1 && block[0].length === 1 && (s.r2 > s.r1 || s.c2 > s.c1)) {
      // satu nilai → isi seluruh area terpilih (seperti Excel)
      for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) this.setCell(r, c, block[0][0], batch);
    } else {
      block.forEach((line, i) => {
        const r = s.r1 + i;
        if (r >= this.data.length) {
          if (!this.o.allowInsert) return;
          const nr = this.o.newRow(); nr.__new = true; this.data.push(nr); this.dirty.add(nr); grew = true;
        }
        line.forEach((val, j) => { const c = s.c1 + j; if (c < this.cols.length) this.setCell(r, c, val, batch); });
      });
      this.anchor = { r: s.r1, c: s.c1 };
      this.focus = { r: Math.min(this.data.length - 1, s.r1 + block.length - 1), c: Math.min(this.cols.length - 1, s.c1 + Math.max(...block.map(l => l.length)) - 1) };
    }
    this._commitBatch(batch, true);
    if (!batch.length && grew) this.renderBody();
    const n = block.length;
    toast(`${n} baris ditempel`, 'info', 1400);
  }

  clearSelection() {
    const s = this._rect(); if (!s || this.o.readOnly) return;
    const batch = [];
    for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) this.setCell(r, c, '', batch);
    this._commitBatch(batch, false);
  }

  /* ---------- Edit sel ---------- */
  startEdit(initial) {
    if (this.o.readOnly || !this.focus) return;
    const { r, c } = this.focus;
    const col = this.cols[c];
    if (col.readOnly) return;
    const td = this._td(r, c); if (!td) return;
    const row = this.data[r];
    const inp = document.createElement('input');
    inp.className = 'cell-input';
    const native = initial == null && (col.type === 'date' || col.type === 'time');
    if (native) inp.type = col.type;
    inp.value = initial != null ? initial : native ? (row[col.key] ?? '') : this._display(col, row[col.key], row);
    if (col._dl) inp.setAttribute('list', col._dl);
    td.innerHTML = ''; td.appendChild(inp); td.classList.add('editing');
    this.editing = { r, c, inp, td };
    inp.focus();
    if (initial == null && inp.type === 'text') inp.select();
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); this.commitEdit(); this.select(r + (e.shiftKey ? -1 : 1), c); }
      else if (e.key === 'Tab') { e.preventDefault(); this.commitEdit(); this.select(r, c + (e.shiftKey ? -1 : 1)); }
      else if (e.key === 'Escape') { e.preventDefault(); this.cancelEdit(); }
      else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !col._dl && inp.type === 'text') { e.preventDefault(); this.commitEdit(); this.select(r + (e.key === 'ArrowDown' ? 1 : -1), c); }
    });
    inp.addEventListener('paste', e => {
      const t = e.clipboardData.getData('text/plain');
      if (/[\t\n]/.test(t.trim())) { e.preventDefault(); this.cancelEdit(); this.paste(t); }
    });
    inp.addEventListener('blur', () => { if (this.editing && this.editing.inp === inp) this.commitEdit(true); });
  }
  commitEdit(fromBlur) {
    const ed = this.editing; if (!ed) return;
    this.editing = null;
    const batch = [];
    this.setCell(ed.r, ed.c, ed.inp.value, batch);
    if (batch.length) this._commitBatch(batch, false);
    else { const row = this.data[ed.r]; ed.td.outerHTML = this._cellHtml(row, ed.r, this.cols[ed.c], ed.c); this._paintSel(); }
    if (!fromBlur) this._focusSink();
  }
  cancelEdit() {
    const ed = this.editing; if (!ed) return;
    this.editing = null;
    const row = this.data[ed.r];
    ed.td.outerHTML = this._cellHtml(row, ed.r, this.cols[ed.c], ed.c);
    this._paintSel(); this._focusSink();
  }
  _focusSink() { this.sink.value = ' '; this.sink.select(); this.sink.focus({ preventScroll: true }); }

  /* ---------- Event ---------- */
  _events() {
    let dragging = false;
    this.wrap.addEventListener('mousedown', e => {
      const th = e.target.closest('th');
      if (th && !e.target.closest('button,input,label')) {
        if (th.classList.contains('rn')) { this.selectAll(); this._focusSink(); e.preventDefault(); return; }
        if (th.dataset.c != null) { this.selectColumn(+th.dataset.c); this._focusSink(); e.preventDefault(); }
        return;
      }
      const td = e.target.closest('td');
      if (!td || !this.tbody.contains(td)) return;
      if (td.classList.contains('editing')) return;
      if (e.target.closest('a,button')) return;
      if (td.classList.contains('rn')) { this.selectRow(+td.parentElement.dataset.r); this._focusSink(); e.preventDefault(); return; }
      if (td.dataset.r == null) return;
      if (this.editing) this.commitEdit(true);
      e.preventDefault();
      if (e.button === 2) {           // klik kanan: pertahankan blok bila diklik di dalamnya
        const s = this._rect(), r = +td.dataset.r, c = +td.dataset.c;
        if (!(s && r >= s.r1 && r <= s.r2 && c >= s.c1 && c <= s.c2)) this.select(r, c);
        this._focusSink(); return;
      }
      this.select(+td.dataset.r, +td.dataset.c, e.shiftKey);
      dragging = true;
      this._focusSink();
    });
    this.wrap.addEventListener('mouseover', e => {
      if (!dragging) return;
      const td = e.target.closest('td[data-c]');
      if (td && td.dataset.r != null) { this.focus = { r: +td.dataset.r, c: +td.dataset.c }; this._paintSel(); }
    });
    document.addEventListener('mouseup', () => { dragging = false; });
    this.wrap.addEventListener('contextmenu', e => {
      const td = e.target.closest('td[data-c]');
      if (!td || td.dataset.r == null || !this.tbody.contains(td) || td.classList.contains('editing')) return;
      e.preventDefault();
      this._menu(e.clientX, e.clientY);
    });
    this.wrap.addEventListener('dblclick', e => {
      const td = e.target.closest('td[data-c]');
      if (td && !this.o.readOnly) { this.select(+td.dataset.r, +td.dataset.c); this.startEdit(); }
    });

    const s = this.sink;
    s.addEventListener('copy', e => { const t = this.selectionTSV(); if (!t) return; e.clipboardData.setData('text/plain', t); e.preventDefault(); toast('Tersalin — tempel di Excel / Spreadsheet', 'success', 1500); });
    s.addEventListener('cut', e => { const t = this.selectionTSV(); e.clipboardData.setData('text/plain', t); e.preventDefault(); this.clearSelection(); });
    s.addEventListener('paste', e => { e.preventDefault(); this.paste(e.clipboardData.getData('text/plain')); this._focusSink(); });
    s.addEventListener('keydown', e => {
      if (!this.focus) return;
      const { r, c } = this.focus;
      const ctrl = e.ctrlKey || e.metaKey;
      const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (mv) { e.preventDefault(); this.select(r + mv[0], c + mv[1], e.shiftKey); return; }
      if (e.key === 'Tab') { e.preventDefault(); this.select(r, c + (e.shiftKey ? -1 : 1)); return; }
      if (e.key === 'Enter') { e.preventDefault(); if (this.o.readOnly) this.select(r + 1, c); else this.startEdit(); return; }
      if (e.key === 'F2') { e.preventDefault(); this.startEdit(); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.clearSelection(); return; }
      if (ctrl && e.key.toLowerCase() === 'a') { e.preventDefault(); this.selectAll(); return; }
      if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); this.undo(); return; }
      if (ctrl) return; // biarkan Ctrl+C / Ctrl+V / Ctrl+X ditangani event bawaan
      if (e.key.length === 1 && !this.o.readOnly) { e.preventDefault(); this.startEdit(e.key); }
    });
  }
}

/* ---------- Menu klik kanan (seperti Excel) ---------- */
Grid.prototype._menu = function (x, y) {
  closeGridMenu();
  const s = this._rect(); if (!s) return;
  const ro = this.o.readOnly;
  const n = (s.r2 - s.r1 + 1) * (s.c2 - s.c1 + 1);
  const items = [
    { k: 'copy', ic: 'copy', label: n > 1 ? `Salin ${n} sel` : 'Salin', key: 'Ctrl+C' },
    { k: 'copyHead', ic: 'copy', label: 'Salin dengan judul kolom' },
    ...(ro ? [] : [
      { sep: true },
      { k: 'cut', ic: 'x', label: 'Potong', key: 'Ctrl+X' },
      { k: 'paste', ic: 'layers', label: 'Tempel', key: 'Ctrl+V' },
      { k: 'clear', ic: 'trash', label: 'Hapus isi', key: 'Delete' },
      { k: 'undo', ic: 'undo', label: 'Urungkan', key: 'Ctrl+Z', off: !this.undoStack.length }
    ]),
    { sep: true },
    { k: 'all', ic: 'table', label: 'Pilih semua', key: 'Ctrl+A' }
  ];
  const m = document.createElement('div');
  m.className = 'grid-menu'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map(it => it.sep ? '<div class="gm-sep" role="separator"></div>'
    : `<button type="button" role="menuitem" data-k="${it.k}" ${it.off ? 'disabled' : ''}>${icon(it.ic, 15)}<span>${it.label}</span>${it.key ? `<kbd>${it.key}</kbd>` : ''}</button>`).join('');
  document.body.appendChild(m);
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(6, Math.min(x, innerWidth - w - 6)) + 'px';
  m.style.top = Math.max(6, Math.min(y, innerHeight - h - 6)) + 'px';
  requestAnimationFrame(() => m.classList.add('show'));
  m.addEventListener('mousedown', e => e.preventDefault());
  m.addEventListener('click', async e => {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    closeGridMenu();
    const k = b.dataset.k;
    if (k === 'copy') { await copyText(this.selectionTSV()); toast('Tersalin — tempel di Excel / aplikasi rapor', 'success', 1500); }
    if (k === 'copyHead') {
      const t = this.selectionTSV(); const head = this.cols.slice(s.c1, s.c2 + 1).map(c => c.title);
      await copyText(toTSV([head]) + '\n' + t); toast('Tersalin beserta judul kolom', 'success', 1500);
    }
    if (k === 'cut') { await copyText(this.selectionTSV()); this.clearSelection(); }
    if (k === 'paste') {
      try { const t = await navigator.clipboard.readText(); this.paste(t); }
      catch (err) { toast('Browser tidak mengizinkan tempel dari menu. Tekan Ctrl+V.', 'info', 3000); }
    }
    if (k === 'clear') this.clearSelection();
    if (k === 'undo') this.undo();
    if (k === 'all') this.selectAll();
    this._focusSink();
  });
};
function closeGridMenu() { $$('.grid-menu').forEach(m => m.remove()); }
['mousedown', 'scroll', 'resize', 'blur'].forEach(ev => window.addEventListener(ev, e => {
  if (ev === 'mousedown' && e.target.closest && e.target.closest('.grid-menu')) return;
  closeGridMenu();
}, true));
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeGridMenu(); });

/** Toolbar standar untuk grid: Tambah, Hapus, Salin semua, Unduh Excel. */
function gridHint() {
  return `<div class="hint">${icon('info', 16)}<span>Blok sel lalu <kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>Ctrl</kbd>+<kbd>V</kbd> seperti Excel. Ketik langsung untuk mengubah, <kbd>Delete</kbd> mengosongkan, <kbd>Ctrl</kbd>+<kbd>Z</kbd> membatalkan. <b>Klik kanan</b> untuk menu salin/tempel.</span></div>`;
}
