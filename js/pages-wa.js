/* ============================================================
   Kirim WA Wali Kelas — kirim link Daftar Nilai lewat WhatsApp.
   Dirancang untuk HP: kartu per kelas, tombol besar, satu ketukan.
   ============================================================ */

const WA_TEMPLATE_DEFAULT = `Assalamu'alaikum warahmatullahi wabarakatuh, {walas}.

Berikut Daftar Nilai *{mapel}* kelas *{kelas}* untuk *{periode}*:
{link}

*Panduan singkat:*
1. Klik link di atas (tanpa login).
2. Tekan *Salin nilai* lalu tempel (paste) langsung ke aplikasi rapor. Perlu sebagian saja? Blok sel lalu klik kanan → Salin.
3. Bisa juga *Unduh Excel* atau *Unduh PDF* (sudah bertanda tangan).
4. Setelah selesai, tekan *Nilai sudah saya terima*.

Jazakumullahu khairan.
{guru}`;

/** Normalisasi nomor WA → format internasional tanpa + (62…). */
function normWa(v) {
  let d = String(v ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return d;
}
function tampilWa(no) {
  const d = normWa(no); if (!d) return '';
  const lokal = '0' + d.slice(2);
  return lokal.replace(/(\d{4})(\d{4})(\d+)/, '$1-$2-$3');
}
function isiPesanWa(tpl, k, per) {
  const s = D.settings();
  const map = {
    walas: k.nama_walas ? 'Bapak/Ibu ' + k.nama_walas : 'Bapak/Ibu Wali Kelas',
    kelas: k.nama_kelas || '', mapel: s.mata_pelajaran || 'TIK', periode: per.label || '',
    link: k.token_walas ? walasLink(k.token_walas) : '(link belum dibuat — simpan kelas di Pengaturan)',
    guru: s.nama_guru || 'Guru TIK', sekolah: s.nama_sekolah || ''
  };
  return String(tpl || WA_TEMPLATE_DEFAULT).replace(/\{(\w+)\}/g, (m, key) => key in map ? map[key] : m);
}
function waUrl(no, text) {
  const d = normWa(no);
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

PAGES.kirimwa = {
  title: 'Kirim WA Wali Kelas', sub: 'Kirim link Daftar Nilai ke wali kelas lewat WhatsApp', periode: true,
  render(el) {
    const per = D.periodeAktif();
    const s = D.settings();
    let level = Store.get('waLevel') || 'all';
    let tpl = s.wa_template || WA_TEMPLATE_DEFAULT;
    let kiriman = Store.get('kiriman') || [];
    const log = Store.get('waLog') || {};
    const logKey = id => per.id_periode + '|' + id;
    const tersimpan = {}; // id_kelas → true setelah nomor disimpan (agar tanda tidak hilang saat digambar ulang)

    el.innerHTML = `
      <div class="wa-page">
        <div class="seg wa-seg" role="tablist">
          <button class="seg-btn ${level === 'all' ? 'active' : ''}" data-lv="all">Semua</button>
          ${D.levels().map(lv => `<button class="seg-btn ${lv === level ? 'active' : ''}" data-lv="${lv}">Kelas ${lv}</button>`).join('')}
        </div>
        <div class="wa-sum" id="wa-sum"></div>
        <div class="wa-list" id="wa-list"></div>
        <details class="card wa-tpl">
          <summary>${icon('edit', 16)}<span>Ubah isi pesan</span></summary>
          <p class="muted small">Kata dalam kurung kurawal diganti otomatis: <code>{walas}</code> <code>{kelas}</code> <code>{mapel}</code> <code>{periode}</code> <code>{link}</code> <code>{guru}</code> <code>{sekolah}</code>. Teks di antara *bintang* jadi tebal di WhatsApp.</p>
          <textarea class="input wa-textarea" id="wa-tpl" rows="14">${esc(tpl)}</textarea>
          <div class="btn-row">
            <button class="btn btn-ghost btn-sm" id="wa-tpl-reset">${icon('undo', 16)}<span>Kembalikan bawaan</span></button>
            <button class="btn btn-primary btn-sm" id="wa-tpl-save">${icon('save', 16)}<span>Simpan pesan</span></button>
          </div>
        </details>
      </div>`;

    const status = id => kiriman.filter(x => x.id_periode === per.id_periode && x.id_kelas === id).sort((a, b) => num(b.versi) - num(a.versi))[0];
    const badge = st => !st ? `<span class="badge b-mute">${icon('clock', 13)}Nilai belum dikirim</span>`
      : st.status === 'DITERIMA' ? `<span class="badge b-ok">${icon('check', 13)}Diterima walas</span>`
      : `<span class="badge b-info">${icon('send', 13)}Nilai terkirim v${esc(st.versi)}</span>`;

    const daftar = () => (level === 'all' ? D.kelas() : D.kelasByLevel(level));

    const draw = () => {
      const fokus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.no : null;
      const ks = daftar();
      const adaNo = ks.filter(k => normWa(k.no_wa_walas)).length;
      const sudah = ks.filter(k => log[logKey(k.id_kelas)]).length;
      $('#wa-sum').innerHTML = `<span>${icon('school', 15)}${ks.length} kelas</span><span>${icon('user', 15)}${adaNo} nomor tersimpan</span><span>${icon('whatsapp', 15)}${sudah} sudah dikirimi WA</span>`;
      $('#wa-list').innerHTML = ks.length ? ks.map(k => {
        const st = status(k.id_kelas), no = normWa(k.no_wa_walas), sent = log[logKey(k.id_kelas)];
        return `<article class="wa-card ${sent ? 'sent' : ''}" data-id="${k.id_kelas}">
          <div class="wa-head">
            <span class="kc-level">${esc(k.level)}</span>
            <div class="wa-who"><h4>${esc(k.nama_kelas)}</h4><small>${esc(k.nama_walas || 'Wali kelas belum diisi')}</small></div>
            ${badge(st)}
          </div>
          <label class="wa-no">
            <span>No. WhatsApp wali kelas</span>
            <div class="wa-no-row">
              <input class="input" type="tel" inputmode="tel" autocomplete="off" placeholder="0812-3456-7890" value="${esc(tampilWa(no))}" data-no="${k.id_kelas}" aria-label="Nomor WhatsApp ${esc(k.nama_walas || k.nama_kelas)}">
              <span class="wa-saved ${tersimpan[k.id_kelas] ? 'ok' : ''}" data-saved="${k.id_kelas}" aria-live="polite">${tersimpan[k.id_kelas] ? '✓ Tersimpan' : ''}</span>
            </div>
          </label>
          ${!k.token_walas ? `<p class="hint warn">${icon('alert', 15)}<span>Link wali kelas belum ada. Simpan kelas ini di Pengaturan dulu.</span></p>` : ''}
          <a class="btn wa-btn" href="${waUrl(no, isiPesanWa(tpl, k, per))}" target="_blank" rel="noopener" data-wa="${k.id_kelas}">${icon('whatsapp', 22)}<span>${no ? 'Kirim WhatsApp' : 'Pilih kontak di WhatsApp'}</span></a>
          <div class="wa-actions">
            <button class="btn btn-ghost btn-sm" data-copy-msg="${k.id_kelas}">${icon('copy', 16)}<span>Salin pesan</span></button>
            <button class="btn btn-ghost btn-sm" data-copy-link="${k.id_kelas}" ${k.token_walas ? '' : 'disabled'}>${icon('link', 16)}<span>Salin link</span></button>
            <a class="btn btn-ghost btn-sm" ${k.token_walas ? `href="${walasLink(k.token_walas)}" target="_blank" rel="noopener"` : 'aria-disabled="true"'}>${icon('eye', 16)}<span>Lihat</span></a>
          </div>
          ${sent ? `<small class="wa-log">${icon('check', 13)}WA dibuka ${esc(sent)}</small>` : ''}
        </article>`;
      }).join('') : `<div class="empty card">${icon('school', 32)}<p>Belum ada kelas aktif. Tambahkan di Pengaturan.</p></div>`;
      if (fokus) { const i = el.querySelector(`[data-no="${fokus}"]`); i && i.focus(); }
    };
    draw();

    // level
    el.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => {
      level = b.dataset.lv; Store.set('waLevel', level);
      el.querySelectorAll('[data-lv]').forEach(x => x.classList.toggle('active', x === b)); draw();
    });

    // nomor WA: simpan otomatis saat selesai diketik
    const simpanNo = async inp => {
      const k = D.kelasById(inp.dataset.no); if (!k) return;
      const no = normWa(inp.value), tanda = el.querySelector(`[data-saved="${k.id_kelas}"]`);
      if (no && !/^62\d{8,13}$/.test(no)) { tanda.textContent = 'Nomor belum benar'; tanda.className = 'wa-saved err'; return; }
      if (no === normWa(k.no_wa_walas)) { inp.value = tampilWa(no); return; }
      tanda.textContent = 'Menyimpan…'; tanda.className = 'wa-saved';
      try {
        const row = Object.assign({}, k, { no_wa_walas: no });
        await Api.call('saveRows', { table: 'Kelas', rows: [row], deletes: [] });
        D.patch('kelas', list => list.map(x => x.id_kelas === k.id_kelas ? Object.assign({}, x, { no_wa_walas: no }) : x));
        tersimpan[k.id_kelas] = true;
        draw();
      } catch (err) { tanda.textContent = 'Gagal menyimpan'; tanda.className = 'wa-saved err'; toast(err.message, 'error'); }
    };
    $('#wa-list').addEventListener('change', e => { const i = e.target.closest('[data-no]'); if (i) simpanNo(i); });
    $('#wa-list').addEventListener('keydown', e => { const i = e.target.closest('[data-no]'); if (i && e.key === 'Enter') { e.preventDefault(); i.blur(); } });

    $('#wa-list').addEventListener('click', async e => {
      const w = e.target.closest('[data-wa]'), cm = e.target.closest('[data-copy-msg]'), cl = e.target.closest('[data-copy-link]');
      if (w) {
        const k = D.kelasById(w.dataset.wa);
        w.href = waUrl(k.no_wa_walas, isiPesanWa(tpl, k, per)); // pastikan teks & nomor terbaru
        log[logKey(k.id_kelas)] = new Date().toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        Store.set('waLog', log); setTimeout(draw, 400);
      }
      if (cm) { await copyText(isiPesanWa(tpl, D.kelasById(cm.dataset.copyMsg), per)); toast('Pesan tersalin — tempel di WhatsApp'); }
      if (cl) { await copyText(walasLink(D.kelasById(cl.dataset.copyLink).token_walas)); toast('Link wali kelas tersalin'); }
    });

    // template pesan
    $('#wa-tpl').oninput = e => { tpl = e.target.value; };
    $('#wa-tpl-reset').onclick = () => { tpl = WA_TEMPLATE_DEFAULT; $('#wa-tpl').value = tpl; draw(); };
    $('#wa-tpl-save').onclick = e => withBusy(e.currentTarget, async () => {
      tpl = $('#wa-tpl').value.trim() || WA_TEMPLATE_DEFAULT;
      State.boot.settings.wa_template = tpl; Store.set('boot', State.boot); draw();
      try { await Api.call('saveSettings', { wa_template: tpl }); toast('Isi pesan tersimpan'); } catch (err) { toast(err.message, 'error'); }
    });

    swr('kiriman', async () => (await Api.call('getKiriman')).data, d => { kiriman = d || []; draw(); }).catch(() => {});
  }
};
