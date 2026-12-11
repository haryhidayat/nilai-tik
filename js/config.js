/**
 * ============================================================
 *  KONFIGURASI — WAJIB DIISI SEBELUM UPLOAD KE GITHUB PAGES
 * ============================================================
 *  Ganti GAS_URL dengan URL Web App dari Apps Script
 *  (Deploy → New deployment → Web app → salin URL yang berakhiran /exec)
 */
const GAS_URL = 'https://script.google.com/macros/s/GANTI_DENGAN_ID_DEPLOYMENT_ANDA/exec';

const APP = {
  NAMA: 'Nilai Labkomku',
  VERSI: '1.0.0',
  KREDIT: 'Dirancang oleh @haryhidayat',
  MAX_UPLOAD_MB: 10,
  POLL_MONITOR_MS: 8000 // interval cek kursi menyala di layar guru
};
