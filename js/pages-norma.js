/* ============================================================
 *  NORMALISASI & CEK KELAYAKAN NILAI RAPOR
 *  Dipakai sebelum Daftar Nilai Rapor dikirim ke wali kelas.
 *  Pengaturan disimpan di Pengaturan → key "normalisasi" (JSON per periode|level).
 * ============================================================ */

function normSemua() { try { return JSON.parse(D.settings().normalisasi || '{}') || {}; } catch (e) { return {}; } }
function normCfg(per, level) { return Object.assign({}, NORMA_DEFAULT, normSemua()[per.id_periode + '|' + level] || {}); }
async function simpanNormCfg(per, level, cfg) {
  const all = normSemua();
  all[per.id_periode + '|' + level] = cfg;
  const v = JSON.stringify(all);
  await Api.call('saveSettings', { normalisasi: v });
  setSetting({ normalisasi: v });
}

/** Susunan kolom & rumus NR yang sudah disimpan untuk periode + level. */
function susunanTersimpan(per, level) {
  const adaNR = isTrue(per.ada_nr);
  const kolom = (D.b.susunan || []).filter(r => r.id_periode === per.id_periode && String(r.level) === String(level))
    .sort((a, b) => num(a.urutan) - num(b.urutan)).filter(r => adaNR || r.tipe !== 'ASAS')
    .map(r => ({ label_kolom: r.label_kolom, tipe: r.tipe, sumber_penilaian: r.sumber_penilaian || '', metode_gabung: r.metode_gabung || 'RATA2' }));
  const rumus = Object.assign({ metode: 'RATA2', bobot_materi: '50', bobot_asts: '25', bobot_asas: '25' },
    (D.b.rumus || []).find(r => r.id_periode === per.id_periode && String(r.level) === String(level)) || {});
  return { kolom, rumus };
}

/** Hitung rapor beberapa kelas sekaligus lalu normalisasi sesuai lingkup. → { id_kelas: hasil } */
function hitungRaporNorm({ per, kelasIds, kolom, rumus, nilaiMap, cfg, koreksi }) {
  const map = {};
  kelasIds.forEach(id => {
    map[id] = hitungRapor({ periode: per, kelasId: id, siswa: D.anggota(id, per), penilaian: D.b.penilaian || [], nilaiMap: nilaiMap || {}, kolom, rumus });
  });
  if (cfg && cfg.lingkup === 'KELAS') kelasIds.forEach(id => terapkanNorma([map[id]], cfg));
  else terapkanNorma(kelasIds.map(id => map[id]), cfg);
  // koreksi manual guru (dari tabel Nilai Rapor) dipasang paling akhir
  if (koreksi !== false) kelasIds.forEach(id => terapkanKoreksi(map[id], typeof koreksi === 'function' ? koreksi(id) : koreksiKelas(per, id)));
  return map;
}

/* ---------- Koreksi manual nilai rapor ----------
 * Disimpan di Pengaturan, kunci "koreksi_<id_periode>":
 * { id_kelas: { id_siswa: { "<label kolom>": nilai, "NR": nilai } } }
 * Nilai di Bank Nilai tidak berubah. */
function koreksiSemua(per) { try { return JSON.parse(D.settings()['koreksi_' + per.id_periode] || '{}') || {}; } catch (e) { return {}; } }
function koreksiKelas(per, idK) { return koreksiSemua(per)[idK] || {}; }
async function simpanKoreksi(per, idK, map) {
  const all = koreksiSemua(per);
  Object.keys(map || {}).forEach(id => { if (!Object.keys(map[id]).length) delete map[id]; });
  if (map && Object.keys(map).length) all[idK] = map; else delete all[idK];
  const key = 'koreksi_' + per.id_periode, v = JSON.stringify(all);
  if (v.length > 48000) throw new Error('Koreksi terlalu banyak untuk satu periode. Perbaiki sebagian langsung di Bank Nilai.');
  await Api.call('saveSettings', { [key]: v });
  State.boot.settings = Object.assign({}, State.boot.settings, { [key]: v }); Store.set('boot', State.boot);
}
/** Pasang koreksi ke hasil hitungRapor. Nilai sebelum koreksi disimpan di r.koreksi[key]. */
function terapkanKoreksi(h, map) {
  if (!h || !map || !Object.keys(map).length) return h;
  let ada = false;
  h.rows.forEach(r => {
    const ov = map[r.id_siswa]; if (!ov) return;
    const lama = r.vals.slice(), nrLama = r.nr, kor = {};
    h.kolom.forEach((k, i) => { const v = num(ov[k.label]); if (v !== null && v !== r.vals[i]) { kor['v' + i] = r.vals[i]; r.vals[i] = v; } });
    if (h.adaNR) {
      const vn = num(ov.NR);
      if (vn !== null) { if (vn !== r.nr) { kor.nr = r.nr; r.nr = vn; } }
      else if (Object.keys(kor).length) {
        // NR ikut menyesuaikan perubahan kolom (selisih katrol normalisasi tetap dipertahankan)
        const a = hitungNR(h.kolom, lama, h.rumus || {}), b = hitungNR(h.kolom, r.vals, h.rumus || {});
        r.nr = nrLama !== null && a !== null && b !== null ? Math.max(0, Math.min(100, nrLama + b - a)) : b;
      }
    }
    if (Object.keys(kor).length) { r.koreksi = kor; ada = true; }
  });
  if (ada) h.summary = ringkasanRapor(h.rows, h.kolom.length, h.adaNR);
  return h;
}

/** Rentang tanggal semester (perkiraan) untuk menghitung kehadiran. */
function rentangSemester(per) {
  const ta = String(D.ta(per.id_ta).label || '');
  const m = /(\d{4})\D+(\d{4})/.exec(ta);
  if (!m) return null;
  return /genap/i.test(per.semester) ? [m[2] + '-01-01', m[2] + '-06-30'] : [m[1] + '-07-01', m[1] + '-12-31'];
}

PAGES.normalisasi = {
  title: 'Normalisasi & Cek Nilai', sub: 'Samakan standar semua kelas dan periksa kewajaran nilai sebelum dikirim ke wali kelas', periode: true,
  render(el) {
    const per = D.periodeAktif();
    const adaNR = isTrue(per.ada_nr);
    let level = Store.get('raporLevel') || D.levels()[0];
    let cfg = normCfg(per, level), base = JSON.stringify(cfg);
    let nilaiMap = null, absen = null, kiriman = [];
    let tabK = null, filter = Store.get('normFilter') || 'cek';
    let hasil = {};

    el.innerHTML = `
      <div class="toolbar card-flat">
        <div class="seg">${D.levels().map(lv => `<button class="seg-btn ${lv === level ? 'active' : ''}" data-lv="${lv}">Kelas ${lv}</button>`).join('')}</div>
        <span class="grow"></span><span class="muted small">Periode: <b>${esc(per.label || '-')}</b>${adaNR ? '' : ' · STS (tanpa NR)'}</span>
      </div>
      <div id="nm-body">${skeleton(4)}</div>`;

    const kelasLevel = () => D.kelasByLevel(level).filter(k => k.aktif !== 'FALSE' || D.anggota(k.id_kelas, per).length);
    const dirty = () => JSON.stringify(cfg) !== base;
    const hadirMap = () => {
      if (!absen) return null;
      const rg = rentangSemester(per);
      const m = {};
      absen.forEach(a => {
        if (rg && (a.tanggal < rg[0] || a.tanggal > rg[1])) return;
        const x = m[a.id_siswa] = m[a.id_siswa] || { H: 0, S: 0, I: 0, A: 0, n: 0 };
        if (x[a.status] !== undefined) { x[a.status]++; x.n++; }
      });
      Object.values(m).forEach(x => { x.pct = x.n ? Math.round(x.H / x.n * 100) : 100; });
      return m;
    };

    const hitungSemua = () => {
      const { kolom, rumus } = susunanTersimpan(per, level);
      if (!kolom.length || !nilaiMap) return null;
      const ks = kelasLevel();
      hasil = hitungRaporNorm({ per, kelasIds: ks.map(k => k.id_kelas), kolom, rumus, nilaiMap, cfg });
      const hm = hadirMap();
      const kk = num(cfg.kktp) ?? 75;
      const kelas = ks.map(k => {
        const h = hasil[k.id_kelas];
        const asli = h.rows.map(r => nilaiAkhir(r, true)).filter(v => v !== null);
        const akhir = h.rows.map(r => nilaiAkhir(r)).filter(v => v !== null);
        const mean = asli.length ? asli.reduce((a, b) => a + b, 0) / asli.length : 0;
        const sd = asli.length > 1 ? Math.sqrt(asli.reduce((a, b) => a + (b - mean) ** 2, 0) / (asli.length - 1)) : 0;
        h.rows.forEach(r => { r.cek = cekKelayakan(r, h, { kktp: kk, mean, sd, hadir: hm ? hm[r.id_siswa] || null : null }); r.hadir = hm ? hm[r.id_siswa] || null : null; });
        const avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;
        return {
          k, h, n: h.rows.length, rataAsli: avg(asli), rata: avg(akhir),
          min: akhir.length ? Math.min(...akhir) : null, max: akhir.length ? Math.max(...akhir) : null,
          tuntasAsli: asli.filter(v => v >= kk).length, tuntas: akhir.filter(v => v >= kk).length, terisi: akhir.length,
          merah: h.rows.filter(r => r.cek.lvl === 2).length, kuning: h.rows.filter(r => r.cek.lvl === 1).length
        };
      });
      return { kolom: hasil[ks[0] && ks[0].id_kelas] ? hasil[ks[0].id_kelas].kolom : [], kelas, kk };
    };

    const cfgHtml = () => `
      <section class="card nm-cfg">
        <div class="card-head"><h3>${icon('settings', 18)} Normalisasi Kelas ${esc(level)}</h3>${saveBtn('nm-save', 'Simpan Pengaturan')}</div>
        <div class="nm-cfg-grid">
          <label class="field"><span>KKTP (batas tuntas)</span><input class="input" type="number" min="0" max="100" id="nm-kktp" value="${esc(cfg.kktp)}"></label>
          <div class="field"><span>Cara normalisasi</span><div class="seg wrap" id="nm-metode">${Object.keys(NORMA_METODE).map(m => `<button class="seg-btn ${cfg.metode === m ? 'active' : ''}" data-m="${m}">${NORMA_METODE[m]}</button>`).join('')}</div></div>
        </div>
        <p class="muted small nm-desc">${{
          NONE: 'Nilai dikirim apa adanya. Halaman ini tetap memeriksa kewajaran nilai.',
          SKALA: 'Nilai terendah dinaikkan ke KKTP, nilai tertinggi tetap (atau ke target atas), dan nilai di antaranya ikut naik <b>sebanding</b>, jadi urutan peringkat siswa tidak berubah. Nilai tidak pernah diturunkan.',
          BAWAH: 'Hanya nilai di bawah KKTP yang dinaikkan tepat ke KKTP. Nilai lain tidak berubah.',
          GESER: 'Semua nilai ditambah angka yang sama sampai rata-rata mencapai target (maks. 100). Cocok bila soal terlalu sulit untuk semua siswa.'
        }[cfg.metode]}</p>
        ${cfg.metode === 'NONE' ? '' : `<div class="nm-cfg-grid">
          ${cfg.metode === 'SKALA' ? `<label class="field"><span>Target nilai tertinggi (opsional)</span><input class="input" type="number" min="0" max="100" id="nm-atas" placeholder="tetap" value="${esc(cfg.atas)}"></label>` : ''}
          ${cfg.metode === 'GESER' ? `<label class="field"><span>Target rata-rata</span><input class="input" type="number" min="0" max="100" id="nm-rata" value="${esc(cfg.rata)}"></label>` : ''}
          <div class="field"><span>Lingkup</span><div class="seg" id="nm-lingkup"><button class="seg-btn ${cfg.lingkup !== 'KELAS' ? 'active' : ''}" data-l="LEVEL">Semua kelas ${esc(level)} bersama</button><button class="seg-btn ${cfg.lingkup === 'KELAS' ? 'active' : ''}" data-l="KELAS">Tiap kelas sendiri</button></div></div>
          ${adaNR ? `<div class="field"><span>Diterapkan ke</span><div class="seg" id="nm-ke"><button class="seg-btn ${cfg.ke !== 'SEMUA' ? 'active' : ''}" data-k="NR">NR saja</button><button class="seg-btn ${cfg.ke === 'SEMUA' ? 'active' : ''}" data-k="SEMUA">Semua kolom</button></div></div>` : ''}
        </div>`}
        <p class="hint">${icon('info', 16)}<span>Setelah disimpan, <b>Nilai Rapor</b>, Excel, dan nilai yang <b>dikirim ke wali kelas</b> memakai hasil normalisasi ini. Nilai di Bank Nilai tidak berubah.</span></p>
      </section>`;

    const draw = () => {
      const body = $('#nm-body');
      const { kolom } = susunanTersimpan(per, level);
      if (!kolom.length) {
        body.innerHTML = `<div class="card empty-state">${icon('layers', 34)}<p>Susunan kolom rapor Kelas ${esc(level)} untuk ${esc(per.label)} belum dibuat.</p><a class="btn btn-primary" href="#/rapor">${icon('report', 18)}<span>Buka Nilai Rapor</span></a></div>`;
        return;
      }
      if (!nilaiMap) { body.innerHTML = cfgHtml() + skeleton(3); bindCfg(); return; }
      const d = hitungSemua();
      if (!tabK || !d.kelas.some(x => x.k.id_kelas === tabK)) tabK = (d.kelas[0] || {}).k && d.kelas[0].k.id_kelas;
      const tot = (f) => d.kelas.reduce((a, x) => a + (x[f] || 0), 0);
      const all = d.kelas.flatMap(x => x.h.rows);
      const avgOf = asli => { const v = all.map(r => nilaiAkhir(r, asli)).filter(x => x !== null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : '–'; };
      const terisi = tot('terisi');
      const pct = n => terisi ? Math.round(n / terisi * 100) + '%' : '–';
      const st = id => kiriman.filter(x => x.id_periode === per.id_periode && x.id_kelas === id).sort((a, b) => num(b.versi) - num(a.versi))[0];
      const rataLevel = avgOf(false);
      const maxBar = 100;
      body.innerHTML = cfgHtml() + `
        <section class="kpis">
          ${kpi('chart', 'Rata-rata Kelas ' + esc(level), rataLevel, cfg.metode === 'NONE' ? 'tanpa normalisasi' : 'asli ' + avgOf(true), 'green')}
          ${kpi('check', 'Tuntas (≥ ' + d.kk + ')', pct(tot('tuntas')), cfg.metode === 'NONE' ? tot('tuntas') + ' dari ' + terisi + ' siswa' : 'sebelum normalisasi ' + pct(tot('tuntasAsli')), 'teal')}
          ${kpi('alert', 'Perlu tindakan', tot('merah'), 'nilai kosong / belum tuntas', 'amber')}
          ${kpi('eye', 'Perlu diperiksa', tot('kuning'), 'nilai tidak wajar / kehadiran', 'navy')}
        </section>

        <section class="card">
          <div class="card-head"><h3>${icon('layers', 18)} Perbandingan Antar Kelas</h3>
            <div class="btn-row"><button class="btn btn-ghost btn-sm" id="nm-xls">${icon('download', 16)}<span>Excel</span></button><button class="btn btn-primary btn-sm" id="nm-send">${icon('send', 16)}<span>Kirim ke Wali Kelas</span></button></div></div>
          ${cfg.metode !== 'NONE' ? `<div class="nm-legend"><span><i class="sw asli"></i>Rata-rata asli</span><span><i class="sw akhir"></i>Rata-rata setelah normalisasi</span><span><i class="sw kktp"></i>KKTP ${d.kk}</span></div>` : `<div class="nm-legend"><span><i class="sw akhir"></i>Rata-rata NR</span><span><i class="sw kktp"></i>KKTP ${d.kk}</span></div>`}
          <div class="match-wrap"><table class="mini-table nm-table">
            <thead><tr><th>Kelas</th><th>Siswa</th><th class="nm-bar-h">Rata-rata</th><th>Min – Maks</th><th>Tuntas</th><th>Perlu tindakan</th><th>Perlu diperiksa</th><th>Kiriman</th></tr></thead>
            <tbody>${d.kelas.map(x => {
              const s = st(x.k.id_kelas);
              const beda = typeof rataLevel === 'number' && x.rata !== null && Math.abs(x.rata - rataLevel) >= 5;
              return `<tr class="${x.k.id_kelas === tabK ? 'on' : ''}" data-tab="${x.k.id_kelas}">
                <td><b>${esc(x.k.nama_kelas)}</b></td><td>${x.n}</td>
                <td class="nm-bar-c"><div class="nm-bars" role="img" aria-label="Rata-rata ${esc(x.k.nama_kelas)} ${x.rata ?? '-'}">
                  ${cfg.metode !== 'NONE' ? `<span class="b asli" style="width:${(x.rataAsli || 0) / maxBar * 100}%"></span>` : ''}
                  <span class="b akhir" style="width:${(x.rata || 0) / maxBar * 100}%"></span><span class="kk" style="left:${d.kk}%"></span></div>
                  <span class="nm-val">${x.rata ?? '–'}${cfg.metode !== 'NONE' && x.rataAsli !== null ? ` <small class="muted">(asli ${x.rataAsli})</small>` : ''}${beda ? ` <span class="badge b-warn" data-tip="Selisih ≥ 5 dari rata-rata level">beda jauh</span>` : ''}</span></td>
                <td>${x.min ?? '–'} – ${x.max ?? '–'}</td>
                <td>${x.terisi ? Math.round(x.tuntas / x.terisi * 100) + '%' : '–'}</td>
                <td>${x.merah ? `<span class="badge b-danger">${x.merah}</span>` : '<span class="muted">0</span>'}</td>
                <td>${x.kuning ? `<span class="badge b-warn">${x.kuning}</span>` : '<span class="muted">0</span>'}</td>
                <td>${s ? `<span class="badge ${s.status === 'DITERIMA' ? 'b-ok' : 'b-info'}">${s.status === 'DITERIMA' ? 'Diterima' : 'Terkirim'} v${s.versi}</span>` : '<span class="badge b-mute">Belum</span>'}</td></tr>`;
            }).join('')}</tbody></table></div>
          <p class="muted small">Klik baris kelas untuk melihat siswanya. Tanda <b>beda jauh</b> muncul bila rata-rata kelas berbeda 5 poin atau lebih dari rata-rata level, misalnya karena soal atau penilaian kelas itu lebih sulit.</p>
        </section>
        <section class="card" id="nm-detail"></section>`;
      drawDetail(d);
      bindCfg();
      $$('.nm-table tbody tr', body).forEach(tr => tr.onclick = () => { tabK = tr.dataset.tab; $$('.nm-table tbody tr', body).forEach(x => x.classList.toggle('on', x === tr)); drawDetail(d); });
      $('#nm-xls').onclick = () => excel(d);
      $('#nm-send').onclick = () => kirim(d, st);
    };

    const drawDetail = d => {
      const x = d.kelas.find(y => y.k.id_kelas === tabK); const box = $('#nm-detail');
      if (!x) { box.innerHTML = ''; return; }
      const h = x.h;
      const rows = h.rows.filter(r => filter === 'semua' || r.cek.lvl > 0).sort((a, b) => filter === 'semua' ? 0 : b.cek.lvl - a.cek.lvl);
      const lbl = ['Wajar', 'Periksa', 'Tindak'], cls = ['b-ok', 'b-warn', 'b-danger'];
      const showN = cfg.metode !== 'NONE';
      box.innerHTML = `
        <div class="card-head"><h3>${icon('users', 18)} Cek Kelayakan — ${esc(x.k.nama_kelas)}</h3>
          <div class="seg seg-sm" id="nm-filter"><button class="seg-btn ${filter === 'cek' ? 'active' : ''}" data-f="cek">Perlu dicek (${x.merah + x.kuning})</button><button class="seg-btn ${filter === 'semua' ? 'active' : ''}" data-f="semua">Semua (${x.n})</button></div></div>
        ${rows.length ? `<div class="match-wrap tall"><table class="mini-table nm-siswa">
          <thead><tr><th>No</th><th>Nama Siswa</th>${h.kolom.map(k => `<th class="c">${esc(k.label)}</th>`).join('')}<th class="c">${h.adaNR ? 'NR' : 'Rata2'}${showN ? ' asli' : ''}</th>${showN ? `<th class="c">${h.adaNR ? 'NR' : 'Rata2'} akhir</th>` : ''}<th class="c">Hadir</th><th>Status</th><th>Catatan</th></tr></thead>
          <tbody>${rows.map(r => {
            const asli = nilaiAkhir(r, true), akhir = nilaiAkhir(r);
            const vals = r.vals_asli || r.vals;
            return `<tr class="lvl-${r.cek.lvl}"><td>${r.no}</td><td><b>${esc(r.nama)}</b></td>
              ${vals.map((v, i) => `<td class="c ${v === null || v === undefined ? 'kosong' : v < d.kk ? 'kurang' : ''}">${v ?? '–'}${showN && cfg.ke === 'SEMUA' && r.vals[i] !== v && r.vals[i] !== null ? `<small class="naik">→${r.vals[i]}</small>` : ''}</td>`).join('')}
              <td class="c ${asli !== null && asli < d.kk ? 'kurang' : ''}"><b>${asli ?? '–'}</b></td>
              ${showN ? `<td class="c"><b>${akhir ?? '–'}</b>${akhir !== null && asli !== null && akhir > asli ? `<small class="naik">+${akhir - asli}</small>` : ''}</td>` : ''}
              <td class="c">${r.hadir ? `<span class="${r.hadir.pct < 75 ? 'kurang' : ''}">${r.hadir.pct}%</span>` : '<span class="muted">–</span>'}</td>
              <td><span class="badge ${cls[r.cek.lvl]}">${lbl[r.cek.lvl]}</span></td>
              <td class="nm-cat">${r.cek.alasan.map(a => `<span>${esc(a)}</span>`).join('') || '<span class="muted">—</span>'}</td></tr>`;
          }).join('')}</tbody></table></div>`
          : `<div class="empty-state">${icon('check', 30)}<p>Semua nilai di ${esc(x.k.nama_kelas)} tampak wajar.</p></div>`}
        <details class="nm-aturan"><summary>Aturan pengecekan</summary><ul>
          <li><b class="t-red">Tindak</b>: ada kolom nilai yang kosong, atau nilai akhir di bawah KKTP.</li>
          <li><b class="t-amber">Periksa</b>: dikatrol 10 poin atau lebih · selisih antar-kolom 30 poin atau lebih (mungkin salah input) · ASAS berbeda 25 poin atau lebih dari rata-rata nilai harian · nilai jauh di bawah rata-rata kelas (2 simpangan baku) · kehadiran di bawah 75% atau alpa 3 kali atau lebih · nilai tinggi (≥ 90) padahal jarang hadir.</li>
          <li>Kehadiran dihitung dari menu Absensi semester ini (minimal 4 pertemuan tercatat).</li></ul></details>`;
      $$('#nm-filter [data-f]', box).forEach(b => b.onclick = () => { filter = b.dataset.f; Store.set('normFilter', filter); drawDetail(d); });
    };

    const bindCfg = () => {
      const upd = () => { updateSaveBtn($('#nm-save'), dirty() ? 1 : 0); };
      const rerender = () => { draw(); };
      $$('#nm-metode [data-m]', el).forEach(b => b.onclick = () => { cfg.metode = b.dataset.m; rerender(); });
      $$('#nm-lingkup [data-l]', el).forEach(b => b.onclick = () => { cfg.lingkup = b.dataset.l; rerender(); });
      $$('#nm-ke [data-k]', el).forEach(b => b.onclick = () => { cfg.ke = b.dataset.k; rerender(); });
      [['#nm-kktp', 'kktp'], ['#nm-atas', 'atas'], ['#nm-rata', 'rata']].forEach(([s, k]) => { const i = $(s); if (i) i.onchange = () => { cfg[k] = i.value.trim(); rerender(); }; });
      const sv = $('#nm-save');
      if (sv) sv.onclick = e => withBusy(e.currentTarget, async () => {
        const kk = num(cfg.kktp);
        if (kk === null || kk < 0 || kk > 100) return toast('KKTP harus angka 0–100', 'error');
        try { await simpanNormCfg(per, level, cfg); base = JSON.stringify(cfg); upd(); toast('Pengaturan normalisasi tersimpan. Nilai Rapor & kiriman memakai hasil ini.'); }
        catch (err) { toast(err.message, 'error'); }
      });
      upd();
    };

    const excel = d => {
      const showN = cfg.metode !== 'NONE';
      const head = ['Kelas', 'No', 'NIS', 'NISN', 'Nama Siswa', ...d.kolom.map(k => k.label), adaNR ? 'NR asli' : 'Rata2 asli', ...(showN ? [adaNR ? 'NR akhir' : 'Rata2 akhir', 'Kenaikan'] : []), 'Hadir %', 'Status', 'Catatan'];
      const aoa = [head];
      d.kelas.forEach(x => x.h.rows.forEach(r => {
        const asli = nilaiAkhir(r, true), akhir = nilaiAkhir(r);
        aoa.push([x.k.nama_kelas, r.no, r.nis || '', r.nisn || '', r.nama, ...(r.vals_asli || r.vals).map(v => v ?? ''), asli ?? '',
          ...(showN ? [akhir ?? '', akhir !== null && asli !== null ? akhir - asli : ''] : []), r.hadir ? r.hadir.pct : '', ['Wajar', 'Periksa', 'Tindak'][r.cek.lvl], r.cek.alasan.join('; ')]);
      }));
      const ring = [['Kelas', 'Siswa', 'Rata-rata asli', 'Rata-rata akhir', 'Min', 'Maks', 'Tuntas asli', 'Tuntas akhir', 'Perlu tindakan', 'Perlu diperiksa'],
        ...d.kelas.map(x => [x.k.nama_kelas, x.n, x.rataAsli ?? '', x.rata ?? '', x.min ?? '', x.max ?? '', x.tuntasAsli, x.tuntas, x.merah, x.kuning])];
      exportXlsx(`Normalisasi & Cek Nilai Kelas ${level} ${per.label}`, [
        { name: 'Ringkasan', aoa: [[`Normalisasi: ${NORMA_METODE[cfg.metode]} · KKTP ${d.kk}${cfg.metode !== 'NONE' ? ' · lingkup ' + (cfg.lingkup === 'KELAS' ? 'tiap kelas' : 'satu level') : ''}`], [], ...ring], cols: [16, 8, 14, 14, 8, 8, 12, 12, 14, 14].map(w => ({ wch: w })) },
        { name: 'Per Siswa', aoa, textCols: [2, 3], cols: head.map((h, i) => ({ wch: i === 4 ? 30 : i === head.length - 1 ? 60 : 11 })) }
      ]);
    };

    const kirim = (d, st) => {
      if (dirty()) return toast('Simpan pengaturan normalisasi dulu sebelum mengirim.', 'warn');
      const merah = d.kelas.reduce((a, x) => a + x.merah, 0);
      modal({
        title: 'Kirim Nilai ke Wali Kelas',
        body: `${merah ? `<div class="hint warn">${icon('alert', 16)}<span>Masih ada <b>${merah} siswa</b> berstatus <b>Tindak</b> (nilai kosong / belum tuntas). Tetap bisa dikirim, dan Anda bisa kirim ulang nanti.</span></div>` : ''}
          <p class="muted small">Dikirim ${cfg.metode === 'NONE' ? 'tanpa normalisasi' : 'dengan normalisasi <b>' + esc(NORMA_METODE[cfg.metode]) + '</b>'} untuk ${esc(per.label)}. Wali kelas selalu melihat versi kiriman terbaru.</p>
          <div class="send-list">${d.kelas.map(x => { const s = st(x.k.id_kelas); return `<label class="check send-item"><input type="checkbox" value="${x.k.id_kelas}" checked><span><b>${esc(x.k.nama_kelas)}</b><small>${esc(x.k.nama_walas || 'wali kelas belum diisi')}${x.merah ? ' · ' + x.merah + ' perlu tindakan' : ''}</small></span>${s ? `<span class="badge ${s.status === 'DITERIMA' ? 'b-ok' : 'b-info'}">${s.status === 'DITERIMA' ? 'Diterima' : 'Terkirim'} v${s.versi}</span>` : '<span class="badge b-mute">Belum</span>'}</label>`; }).join('')}</div>`,
        actions: [{ label: 'Batal' }, { label: 'Kirim', cls: 'btn-primary', icon: 'send', onClick: btn => withBusy(btn, async () => {
          const ids = $$('.send-item input:checked').map(i => i.value);
          if (!ids.length) { toast('Pilih minimal satu kelas', 'error'); return false; }
          try {
            const r = await Api.call('kirimNilai', { id_periode: per.id_periode, items: ids.map(id => ({ id_kelas: id, data: snapshotRapor(hasil[id]) })) });
            kiriman = kiriman.concat(r.data.map(x => Object.assign({ id_periode: per.id_periode }, x))); Store.set('kiriman', kiriman);
            Store.del('dash:' + per.id_periode);
            toast(r.message); draw();
          } catch (err) { toast(err.message, 'error'); return false; }
        }) }]
      });
    };

    $$('[data-lv]', el).forEach(b => b.onclick = async () => {
      if (dirty() && !await confirmBox('Pengaturan belum disimpan', 'Ganti level dan buang perubahan pengaturan?', 'Buang', true)) return;
      level = b.dataset.lv; Store.set('raporLevel', level); $$('[data-lv]', el).forEach(x => x.classList.toggle('active', x === b));
      cfg = normCfg(per, level); base = JSON.stringify(cfg); tabK = null; draw();
    });

    draw();
    loadNilai(per.id_periode, map => { nilaiMap = map; draw(); }).catch(err => toast(err.message, 'error'));
    swr('absenSemua', async () => (await Api.call('getAbsensi', {})).data, d => { absen = d || []; if (nilaiMap) draw(); }).catch(() => {});
    swr('kiriman', async () => (await Api.call('getKiriman')).data, d => { kiriman = d || []; if (nilaiMap) draw(); }).catch(() => {});
    return { isDirty: dirty };
  }
};
