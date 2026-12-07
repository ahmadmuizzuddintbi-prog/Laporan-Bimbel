/**
 * SERVER LAPORAN BELAJAR BIMBEL (Google Apps Script)
 * ---------------------------------------------------------------
 * Database = Google Spreadsheet tempat skrip ini dipasang.
 * Cara pasang: lihat README.md (ringkas: Extensions > Apps Script > tempel kode ini >
 * jalankan fungsi setup() sekali > Deploy > New deployment > Web app).
 *
 * Keamanan:
 *  - Sandi siswa dan tutor TIDAK disimpan sebagai teks: disimpan sebagai hash + salt + pepper rahasia.
 *  - Setiap siswa hanya menerima datanya sendiri dari server (bukan sekadar disembunyikan di tampilan).
 *  - Token masuk bertanda tangan HMAC dan kedaluwarsa otomatis.
 *  - Percobaan login gagal dibatasi, lalu dikunci sementara.
 */

// ====== PENGATURAN (boleh diubah sebelum menjalankan setup) ======
const CFG = {
  TUTOR_AWAL: { user: 'tutor', pass: 'GANTI-SANDI-INI-123', kode: '123456' }, // dipakai sekali oleh setup(); ganti dulu!
  TOKEN_SISWA_JAM: 12,
  TOKEN_TUTOR_JAM: 3,
  MAX_GAGAL: 5,        // percobaan gagal sebelum dikunci
  KUNCI_MENIT: 15,     // lama penguncian
  ITERASI: 200         // kekuatan hash sandi
};

const SHEETS = {
  siswa:  { name: 'Data_Siswa',      cols: ['ID Siswa', 'Nama', 'Program', 'Kelompok', 'Asal Sekolah', 'Username', 'Wali', 'Kontak Wali', 'Salt', 'Hash Sandi'], num: [] },
  tes:    { name: 'Data_Tes',        cols: ['ID Tes', 'Tanggal', 'Bimbel', 'Subtes', 'Nama Tes', 'Jumlah Soal', 'Link Soal', 'Link Pembahasan', 'Link Materi'], num: [5] },
  nilai:  { name: 'Data_Nilai',      cols: ['ID Tes', 'ID Siswa', 'Benar', 'Poin TKP', 'Catatan'], num: [2] },
  hadir:  { name: 'Data_Kehadiran',  cols: ['Tanggal', 'ID Siswa', 'Status'], num: [] },
  jurnal: { name: 'Data_Jurnal',     cols: ['Tanggal', 'ID Siswa', 'Subtes', 'Materi', 'Catatan Perkembangan', 'Pemahaman', 'Tindak Lanjut'], num: [] },
  jadwal: { name: 'Data_Jadwal',     cols: ['Bimbel', 'Program', 'Kelompok', 'Hari', 'Mulai', 'Selesai', 'Fokus', 'Lokasi'], num: [] },
  pemb:   { name: 'Data_Pembahasan', cols: ['ID Tes', 'No', 'Topik', 'Kunci', 'Ringkasan', 'Tips'], num: [1] }
};
const TEKS_SHEET = 'Teks_Halaman';
const TEKS_DEFAULT = [
 [
  "badge",
  "Laporan Belajar Siswa",
  "Lencana kecil di atas judul - Teks pada lencana kuning di atas judul besar"
 ],
 [
  "judul1",
  "Setiap latihan,",
  "Judul baris 1 - Baris pertama judul (warna gelap)"
 ],
 [
  "judul2",
  "satu langkah maju.",
  "Judul baris 2 - Baris kedua judul (warna ungu)"
 ],
 [
  "sub",
  "Lihat perkembangan nilai, kehadiran, catatan guru, dan pembahasan soal dalam satu tempat yang mudah dibaca.",
  "Kalimat pengantar - Paragraf di bawah judul"
 ],
 [
  "ketik",
  "Belajar jadi lebih terarah.|Nilai naik, percaya diri ikut naik.|Kebiasaan kecil, hasil besar.|Dibimbing satu per satu.",
  "Kalimat berjalan (ketikan) - Pisahkan antar kalimat dengan tanda | (garis tegak)"
 ],
 [
  "sapa_pagi",
  "Selamat pagi",
  "Sapaan pagi - Tampil pukul 00.00-10.59"
 ],
 [
  "sapa_siang",
  "Selamat siang",
  "Sapaan siang - Tampil pukul 11.00-14.59"
 ],
 [
  "sapa_sore",
  "Selamat sore",
  "Sapaan sore - Tampil pukul 15.00-17.59"
 ],
 [
  "sapa_malam",
  "Selamat malam",
  "Sapaan malam - Tampil pukul 18.00-23.59"
 ],
 [
  "login_sub",
  "Masuk untuk melihat laporan perkembangan belajar.",
  "Keterangan di kartu login - Di bawah sapaan pada kartu login"
 ],
 [
  "lbl_user",
  "Nama pengguna",
  "Label kolom nama pengguna"
 ],
 [
  "ph_user",
  "nama pengguna Anda",
  "Contoh isi kolom nama pengguna - Teks samar di dalam kolom"
 ],
 [
  "lbl_pass",
  "Kata sandi",
  "Label kolom kata sandi"
 ],
 [
  "tombol",
  "Masuk ke Laporan →",
  "Tulisan tombol masuk"
 ],
 [
  "aman",
  "🔒 Setiap siswa memiliki akun sendiri dan hanya dapat melihat laporannya sendiri. Lupa sandi? Hubungi tutor.",
  "Catatan keamanan di bawah tombol"
 ],
 [
  "err_login",
  "Nama pengguna atau kata sandi belum cocok.",
  "Pesan jika login gagal - Muncul di bawah kolom sandi"
 ],
 [
  "maskot",
  "Halo! Aku Kak Hoo 🦉 Siap menemani belajarmu.|Membaca satu bab kecil setiap hari lebih baik daripada satu malam penuh.|Menulis merapikan pikiran. Mulai dari satu paragraf saja!|Salah itu bagian belajar: periksa, pahami, ulangi.|Nilai adalah petunjuk arah, bukan penentu harga dirimu.|Pembahasan soal membantu melihat pola. Jangan dilewatkan ya!|Istirahat cukup juga bagian dari persiapan ujian 😴",
  "Kalimat maskot yang berganti-ganti - Pisahkan antar kalimat dengan tanda |"
 ],
 [
  "maskot_awal",
  "Halo! Aku Kak Hoo 🦉 Sentuh aku untuk menyapa.",
  "Maskot: sapaan pertama - Muncul saat halaman dibuka"
 ],
 [
  "maskot_user",
  "Ketik nama penggunamu, lalu sandinya ya.",
  "Maskot: saat mengisi nama pengguna"
 ],
 [
  "maskot_sandi",
  "Sandimu rahasia. Aku tidak mengintip! 🙈",
  "Maskot: saat mengisi sandi - Maskot menutup mata"
 ],
 [
  "maskot_siap",
  "Siap masuk? Aku tunggu di dalam ya!",
  "Maskot: setelah selesai mengisi sandi"
 ],
 [
  "maskot_salah",
  "Hmm, belum cocok. Coba periksa lagi pelan-pelan 🤔",
  "Maskot: saat login gagal"
 ]
];

// ====== TITIK MASUK ======
function doGet(e) {
  try {
    const a = (e && e.parameter && e.parameter.action) || 'rev';
    if (a === 'teks') return out_({ ok: true, teks: teks_(), rev: rev_() });
    return out_({ ok: true, rev: rev_() });
  } catch (err) { return out_({ ok: false, error: String(err.message || err) }); }
}

function doPost(e) {
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    switch (b.action) {
      case 'login': return out_(login_(b));
      case 'tutor_login': return out_(tutorLogin_(b));
      case 'me': return out_(me_(b));
      case 'tutor_save': return out_(tutorSave_(b));
      case 'tutor_creds': return out_(tutorCreds_(b));
      default: return out_({ ok: false, error: 'Aksi tidak dikenal.' });
    }
  } catch (err) {
    const m = String(err && err.message || err);
    return out_({ ok: false, error: m, code: err && err.code });
  }
}

// Mencatat perubahan manual di spreadsheet agar website ikut menyegarkan diri.
function onEdit() { try { bump_(); CacheService.getScriptCache().remove('teks'); } catch (e) {} }

// ====== SETUP (jalankan SEKALI dari editor Apps Script) ======
function setup() {
  const ss = ss_();
  Object.keys(SHEETS).forEach(k => {
    const d = SHEETS[k];
    let sh = ss.getSheetByName(d.name) || ss.insertSheet(d.name);
    sh.getRange(1, 1, 1, d.cols.length).setValues([d.cols]).setFontWeight('bold').setBackground('#1F3A5F').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
    d.cols.forEach((c, i) => { if (d.num.indexOf(i) < 0) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@'); });
    if (k === 'siswa') { sh.hideColumns(9, 2); }
  });
  let t = ss.getSheetByName(TEKS_SHEET) || ss.insertSheet(TEKS_SHEET);
  if (t.getLastRow() < 2) {
    t.getRange(1, 1, 1, 3).setValues([['Kunci', 'Teks', 'Keterangan']]).setFontWeight('bold');
    t.getRange(2, 1, TEKS_DEFAULT.length, 3).setValues(TEKS_DEFAULT.map(r => [r[0], r[1], r[2]]));
  }
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('SECRET')) p.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  if (!p.getProperty('PEPPER')) p.setProperty('PEPPER', Utilities.getUuid() + Utilities.getUuid());
  if (!p.getProperty('TUTOR_HASH')) {
    const a = CFG.TUTOR_AWAL;
    if (!a.pass || a.pass.indexOf('GANTI-SANDI') === 0) throw new Error('Ubah CFG.TUTOR_AWAL.pass (dan kode) dahulu, lalu jalankan setup() lagi.');
    const salt = Utilities.getUuid();
    p.setProperty('TUTOR_SALT', salt);
    p.setProperty('TUTOR_HASH', hash_(salt, tutorSecret_(a.user, a.pass, a.kode)));
    p.setProperty('TUTOR_USER', norm_(a.user));
  }
  if (!p.getProperty('REV')) p.setProperty('REV', '1');
  Logger.log('Setup selesai. Sekarang: Deploy > New deployment > Web app.');
}

// ====== LOGIN ======
function login_(b) {
  const user = norm_(b.user), pass = String(b.pass || '');
  guard_('s:' + user);
  const s = rows_('siswa').filter(r => norm_(r.user) === user)[0];
  const ok = s && s.salt && s.hash && safeEq_(hash_(s.salt, pass), s.hash);
  if (!ok) { fail_('s:' + user); throw coded_('Nama pengguna atau kata sandi belum cocok.', 'AUTH'); }
  clear_('s:' + user);
  return { ok: true, token: token_({ r: 's', s: s.id }, CFG.TOKEN_SISWA_JAM), sid: s.id, data: sliceSiswa_(s.id), rev: rev_() };
}

function tutorLogin_(b) {
  guard_('tutor');
  const p = PropertiesService.getScriptProperties();
  const user = norm_(b.user);
  const ok = user === p.getProperty('TUTOR_USER') &&
    safeEq_(hash_(p.getProperty('TUTOR_SALT'), tutorSecret_(b.user, String(b.pass || ''), String(b.kode || ''))), p.getProperty('TUTOR_HASH'));
  if (!ok) { fail_('tutor'); throw coded_('Data akses tutor tidak sesuai.', 'AUTH'); }
  clear_('tutor');
  const d = allData_(true);
  d.rev = rev_();
  return { ok: true, token: token_({ r: 't' }, CFG.TOKEN_TUTOR_JAM), data: d, rev: rev_() };
}

function me_(b) {
  const t = verify_(b.token);
  if (t.r === 't') { const d = allData_(true); d.rev = rev_(); return { ok: true, data: d, rev: rev_() }; }
  if (!rows_('siswa').some(r => r.id === t.s)) throw coded_('Akun tidak aktif.', 'AUTH');
  return { ok: true, data: sliceSiswa_(t.s), rev: rev_() };
}

// ====== DATA ======
function sliceSiswa_(sid) {
  const bim = bimOf_(sid);
  const me = rows_('siswa').filter(r => r.id === sid)[0];
  const nilai = rows_('nilai').filter(r => r.sid === sid);
  const done = {}; nilai.forEach(n => done[n.tes] = 1);
  const pemb = {}; rows_('pemb').forEach(r => { if (done[r.id]) (pemb[r.id] = pemb[r.id] || []).push({ no: r.no, topik: r.topik, kunci: r.kunci, ring: r.ring, tips: r.tips }); });
  Object.keys(pemb).forEach(k => pemb[k].sort((a, b) => a.no - b.no));
  return {
    siswa: [pubSiswa_(me)],
    tes: rows_('tes').filter(r => r.bim === bim),
    nilai: nilai,
    kehadiran: rows_('hadir').filter(r => r.sid === sid),
    jurnal: rows_('jurnal').filter(r => r.sid === sid),
    jadwal: rows_('jadwal').filter(r => r.bim === bim && r.prog === me.prog && r.kel === me.kel),
    pemb: pemb
  };
}

function allData_() {
  const pemb = {}; rows_('pemb').forEach(r => (pemb[r.id] = pemb[r.id] || []).push({ no: r.no, topik: r.topik, kunci: r.kunci, ring: r.ring, tips: r.tips }));
  Object.keys(pemb).forEach(k => pemb[k].sort((a, b) => a.no - b.no));
  return { siswa: rows_('siswa').map(pubSiswa_), tes: rows_('tes'), nilai: rows_('nilai'), kehadiran: rows_('hadir'), jurnal: rows_('jurnal'), jadwal: rows_('jadwal'), pemb: pemb };
}

function pubSiswa_(r) { return { id: r.id, nama: r.nama, prog: r.prog, kel: r.kel, asal: r.asal, user: r.user, wali: r.wali, hp: r.hp }; }

function tutorSave_(b) {
  const t = verify_(b.token);
  if (t.r !== 't') throw coded_('Hanya tutor yang boleh menyimpan.', 'AUTH');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (String(b.baseRev) !== String(rev_())) throw coded_('Data di spreadsheet berubah sejak Anda memuatnya. Data dimuat ulang; ulangi perubahan Anda.', 'REV');
    const d = b.data || {};
    const old = {}; rows_('siswa').forEach(r => old[r.id] = r);
    const seen = {}, users = {};
    const siswa = (d.siswa || []).map(s => {
      const id = String(s.id || '').trim();
      if (!/^(GNZ|SS|RB)-\d{3,}$/.test(id)) throw new Error('ID siswa tidak valid: ' + id);
      if (seen[id]) throw new Error('ID siswa ganda: ' + id); seen[id] = 1;
      const u = norm_(s.user);
      if (!/^[a-z0-9._-]{3,30}$/.test(u)) throw new Error('Username "' + u + '" tidak valid (3-30 huruf kecil/angka/titik/strip).');
      if (users[u]) throw new Error('Username ganda: ' + u); users[u] = 1;
      let salt = old[id] ? old[id].salt : '', hash = old[id] ? old[id].hash : '';
      if (s._pw) { if (String(s._pw).length < 6) throw new Error('Sandi minimal 6 karakter.'); salt = Utilities.getUuid(); hash = hash_(salt, String(s._pw)); }
      return [id, c_(s.nama), c_(s.prog), c_(s.kel), c_(s.asal), u, c_(s.wali), c_(s.hp), salt, hash];
    });
    const tesIds = {}; const tes = (d.tes || []).map(r => { tesIds[r.id] = 1; return [c_(r.id), dt_(r.tgl), c_(r.bim), c_(r.sub), c_(r.nama), +r.n || 0, c_(r.linkS), c_(r.linkP), c_(r.linkM)]; });
    const nilai = (d.nilai || []).filter(r => seen[r.sid] && tesIds[r.tes]).map(r => [c_(r.tes), c_(r.sid), r.benar == null || r.benar === '' ? '' : +r.benar, r.poin ? r.poin.join(' ') : '', c_(r.cat)]);
    const hadir = (d.kehadiran || []).filter(r => seen[r.sid]).map(r => [dt_(r.tgl), c_(r.sid), c_(r.st)]);
    const jurnal = (d.jurnal || []).filter(r => seen[r.sid]).map(r => [dt_(r.tgl), c_(r.sid), c_(r.sub), c_(r.materi), c_(r.cat), c_(r.pem), c_(r.tl)]);
    const jadwal = (d.jadwal || []).map(r => [c_(r.bim), c_(r.prog), c_(r.kel), c_(r.hari), c_(r.m), c_(r.s), c_(r.sub), c_(r.lok)]);
    const pemb = []; Object.keys(d.pemb || {}).forEach(id => { if (tesIds[id]) (d.pemb[id] || []).forEach(x => pemb.push([c_(id), +x.no || 0, c_(x.topik), c_(x.kunci), c_(x.ring), c_(x.tips)])); });
    write_('siswa', siswa); write_('tes', tes); write_('nilai', nilai); write_('hadir', hadir); write_('jurnal', jurnal); write_('jadwal', jadwal); write_('pemb', pemb);
    if (b.teks) saveTeks_(b.teks);
    const r = bump_();
    CacheService.getScriptCache().remove('teks');
    return { ok: true, rev: r };
  } finally { lock.releaseLock(); }
}

function tutorCreds_(b) {
  const t = verify_(b.token);
  if (t.r !== 't') throw coded_('Hanya tutor.', 'AUTH');
  const u = norm_(b.user), pw = String(b.pass || ''), kode = String(b.kode || '');
  if (!u || pw.length < 8 || !/^\d{6}$/.test(kode)) throw new Error('Isi nama pengguna, sandi min. 8 karakter, dan kode 6 angka.');
  const p = PropertiesService.getScriptProperties(), salt = Utilities.getUuid();
  p.setProperty('TUTOR_SALT', salt); p.setProperty('TUTOR_USER', u); p.setProperty('TUTOR_HASH', hash_(salt, tutorSecret_(u, pw, kode)));
  return { ok: true };
}

// ====== TEKS HALAMAN ======
function teks_() {
  const cache = CacheService.getScriptCache(), c = cache.get('teks');
  if (c) return JSON.parse(c);
  const sh = ss_().getSheetByName(TEKS_SHEET), o = {};
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => { const k = String(r[0]).trim(), v = String(r[1]); if (k && v.trim()) o[k] = v; });
  cache.put('teks', JSON.stringify(o), 60);
  return o;
}
function saveTeks_(obj) {
  const sh = ss_().getSheetByName(TEKS_SHEET); if (!sh) return;
  const n = sh.getLastRow(), keys = n > 1 ? sh.getRange(2, 1, n - 1, 1).getValues().map(r => String(r[0]).trim()) : [];
  Object.keys(obj).forEach(k => {
    const v = c_(obj[k]); const i = keys.indexOf(k);
    if (i >= 0) { const cell = sh.getRange(i + 2, 2); cell.setNumberFormat('@'); cell.setValue(v); }
    else { sh.appendRow([k, v, '']); keys.push(k); sh.getRange(sh.getLastRow(), 2).setNumberFormat('@').setValue(v); }
  });
}

// ====== LEMBAR KERJA ======
function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function str_(v) {
  if (v instanceof Date) {
    const tz = Session.getScriptTimeZone();
    return v.getFullYear() < 1950 ? Utilities.formatDate(v, tz, 'HH:mm') : Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  }
  return v === null || v === undefined ? '' : String(v);
}
function raw_(key) {
  const d = SHEETS[key], sh = ss_().getSheetByName(d.name);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, d.cols.length).getValues().filter(r => r.some(c => c !== '' && c !== null));
}
function rows_(key) {
  const R = raw_(key);
  switch (key) {
    case 'siswa': return R.map(r => ({ id: str_(r[0]), nama: str_(r[1]), prog: str_(r[2]), kel: str_(r[3]), asal: str_(r[4]), user: str_(r[5]), wali: str_(r[6]), hp: str_(r[7]), salt: str_(r[8]), hash: str_(r[9]) }));
    case 'tes': return R.map(r => ({ id: str_(r[0]), tgl: str_(r[1]), bim: str_(r[2]), sub: str_(r[3]), nama: str_(r[4]), n: +r[5] || 0, linkS: str_(r[6]), linkP: str_(r[7]), linkM: str_(r[8]) }));
    case 'nilai': return R.map(r => { const o = { tes: str_(r[0]), sid: str_(r[1]), cat: str_(r[4]) }; const pt = str_(r[3]).trim(); if (pt) o.poin = pt.split(/\s+/).map(Number); else o.benar = +r[2] || 0; return o; });
    case 'hadir': return R.map(r => ({ tgl: str_(r[0]), sid: str_(r[1]), st: str_(r[2]) }));
    case 'jurnal': return R.map(r => ({ tgl: str_(r[0]), sid: str_(r[1]), sub: str_(r[2]), materi: str_(r[3]), cat: str_(r[4]), pem: str_(r[5]), tl: str_(r[6]) }));
    case 'jadwal': return R.map(r => ({ bim: str_(r[0]), prog: str_(r[1]), kel: str_(r[2]), hari: str_(r[3]), m: str_(r[4]), s: str_(r[5]), sub: str_(r[6]), lok: str_(r[7]) }));
    case 'pemb': return R.map(r => ({ id: str_(r[0]), no: +r[1] || 0, topik: str_(r[2]), kunci: str_(r[3]), ring: str_(r[4]), tips: str_(r[5]) }));
  }
  return [];
}
function write_(key, rows) {
  const d = SHEETS[key], sh = ss_().getSheetByName(d.name);
  if (!sh) throw new Error('Sheet ' + d.name + ' belum ada. Jalankan setup().');
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, d.cols.length).clearContent();
  if (!rows.length) return;
  if (sh.getMaxRows() < rows.length + 1) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 1 - sh.getMaxRows());
  d.cols.forEach((c, i) => { if (d.num.indexOf(i) < 0) sh.getRange(2, i + 1, rows.length, 1).setNumberFormat('@'); });
  sh.getRange(2, 1, rows.length, d.cols.length).setValues(rows);
}

// ====== UTILITAS ======
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function coded_(m, c) { const e = new Error(m); e.code = c; return e; }
function norm_(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
function c_(v) { return v == null ? '' : String(v).slice(0, 3000); }
function dt_(v) { const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v || '')); return m ? m[1] : ''; }
function bimOf_(id) { return String(id).split('-')[0]; }
function hex_(bytes) { return bytes.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); }
function safeEq_(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
function pepper_() { return PropertiesService.getScriptProperties().getProperty('PEPPER'); }
function secret_() { return PropertiesService.getScriptProperties().getProperty('SECRET'); }
function tutorSecret_(u, p, k) { return 'tutor|' + norm_(u) + '|' + p + '|' + k; }
function hash_(salt, pw) {
  let h = salt + '|' + pw;
  for (let i = 0; i < CFG.ITERASI; i++) h = hex_(Utilities.computeHmacSha256Signature(h, pepper_()));
  return h;
}
function token_(payload, jam) {
  payload.e = Date.now() + jam * 3600 * 1000;
  const b = Utilities.base64EncodeWebSafe(JSON.stringify(payload));
  return b + '.' + Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(b, secret_()));
}
function verify_(t) {
  const parts = String(t || '').split('.');
  if (parts.length !== 2) throw coded_('Sesi tidak valid. Silakan masuk lagi.', 'AUTH');
  const sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(parts[0], secret_()));
  if (!safeEq_(sig, parts[1])) throw coded_('Sesi tidak valid. Silakan masuk lagi.', 'AUTH');
  const p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString());
  if (!p.e || Date.now() > p.e) throw coded_('Sesi berakhir. Silakan masuk lagi.', 'AUTH');
  return p;
}
function rev_() { return PropertiesService.getScriptProperties().getProperty('REV') || '1'; }
function bump_() { const r = String(Date.now()); PropertiesService.getScriptProperties().setProperty('REV', r); return r; }
function key_(k) { return 'g_' + hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, k)).slice(0, 30); }
function guard_(k) {
  const n = +(CacheService.getScriptCache().get(key_(k)) || 0);
  if (n >= CFG.MAX_GAGAL) throw coded_('Terlalu banyak percobaan gagal. Coba lagi dalam ' + CFG.KUNCI_MENIT + ' menit.', 'LOCK');
}
function fail_(k) { const c = CacheService.getScriptCache(), kk = key_(k); c.put(kk, String((+c.get(kk) || 0) + 1), CFG.KUNCI_MENIT * 60); }
function clear_(k) { CacheService.getScriptCache().remove(key_(k)); }
