require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
if (ADMIN_PASSWORD.length < 6) {
  console.error('Isi ADMIN_PASSWORD (minimal 6 karakter) di file .env');
  process.exit(1);
}
const SECRET = process.env.TOKEN_SECRET || crypto.createHash('sha256').update('love:' + ADMIN_PASSWORD).digest('hex');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ---------- database JSON sederhana ---------- */
const DEFAULT_DB = {
  nama: 'sayangku',
  wa: '',
  pesan: 'terimakasih sayangg akuu jugaa mencintai muu, lovee youu 🤍🤍',
  photos: [],
  tracks: [],
  music: null
};
function loadDb() {
  let loaded;
  try { loaded = Object.assign({}, DEFAULT_DB, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); }
  catch { return JSON.parse(JSON.stringify(DEFAULT_DB)); }
  if (!Array.isArray(loaded.photos)) loaded.photos = [];
  if (!Array.isArray(loaded.tracks)) loaded.tracks = [];
  // Migrasi otomatis dari field `music` lama ke playlist `tracks`
  if (loaded.music && typeof loaded.music === 'string' && loaded.tracks.length === 0) {
    loaded.tracks.push({
      id: crypto.randomBytes(6).toString('hex'),
      title: 'Lagu Spesial Kita',
      artist: '',
      file: path.basename(loaded.music),
      cover: null
    });
    loaded.music = null;
    try { saveDb(loaded); } catch {}
  }
  return loaded;
}
function saveDb(db) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
let db = loadDb();

/* ---------- token admin (HMAC, kedaluwarsa 12 jam) ---------- */
const b64 = (s) => Buffer.from(s).toString('base64url');
function signToken() {
  const payload = b64(JSON.stringify({ exp: Date.now() + 12 * 3600 * 1000 }));
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}
function verifyToken(t) {
  if (typeof t !== 'string' || !t.includes('.')) return false;
  const [payload, sig] = t.split('.');
  const good = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig || ''), b = Buffer.from(good);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now(); }
  catch { return false; }
}
function auth(req, res, next) {
  const h = req.get('authorization') || '';
  if (verifyToken(h.replace(/^Bearer\s+/i, ''))) return next();
  res.status(401).json({ error: 'Belum login atau sesi habis.' });
}
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/* batasi percobaan login: 10x per 15 menit per IP */
const tries = new Map();
function loginLimit(req, res, next) {
  const ip = req.ip, now = Date.now();
  const t = tries.get(ip) || { n: 0, reset: now + 15 * 60 * 1000 };
  if (now > t.reset) { t.n = 0; t.reset = now + 15 * 60 * 1000; }
  if (t.n >= 10) return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' });
  t.n++; tries.set(ip, t); next();
}

/* ---------- upload ---------- */
const IMG = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const AUD = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/x-aac': '.aac',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/webm': '.webm',
  'audio/flac': '.flac',
  'audio/x-flac': '.flac'
};
const AUD_EXT = { '.mp3': '.mp3', '.m4a': '.m4a', '.aac': '.aac', '.ogg': '.ogg', '.wav': '.wav', '.webm': '.webm', '.flac': '.flac' };
const IMG_EXT = { '.jpg': '.jpg', '.jpeg': '.jpg', '.png': '.png', '.webp': '.webp', '.gif': '.gif' };
function extFor(file, map, extMap) {
  if (map[file.mimetype]) return map[file.mimetype];
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (file.mimetype === 'application/octet-stream' && extMap[ext]) return extMap[ext];
  return null;
}
function uploader(map, maxMB, field, multi) {
  const m = multer({
    storage: multer.diskStorage({
      destination: UPLOAD_DIR,
      filename: (req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + (extFor(file, map, map === IMG ? IMG_EXT : AUD_EXT) || ''))
    }),
    fileFilter: (req, file, cb) => extFor(file, map, map === IMG ? IMG_EXT : AUD_EXT) ? cb(null, true) : cb(new Error('Tipe file tidak didukung.')),
    limits: { fileSize: maxMB * 1024 * 1024, files: 12 }
  });
  return multi ? m.array(field, 12) : m.single(field);
}
const upPhotos = uploader(IMG, 12, 'photos', true);
const upTrack = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => {
      const isCover = file.fieldname === 'cover';
      const ext = isCover ? extFor(file, IMG, IMG_EXT) : extFor(file, AUD, AUD_EXT);
      cb(null, crypto.randomBytes(12).toString('hex') + (ext || ''));
    }
  }),
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'cover') {
      return extFor(file, IMG, IMG_EXT) ? cb(null, true) : cb(new Error('Format foto cover harus JPG, PNG, WebP, atau GIF.'));
    }
    if (file.fieldname === 'audio') {
      return extFor(file, AUD, AUD_EXT) ? cb(null, true) : cb(new Error('Format lagu tidak didukung (gunakan MP3, M4A, AAC, OGG, WAV, FLAC, WebM).'));
    }
    cb(new Error('Field file tidak dikenal.'));
  },
  limits: { fileSize: 25 * 1024 * 1024, files: 2 }
}).fields([{ name: 'audio', maxCount: 1 }, { name: 'cover', maxCount: 1 }]);
const rmFile = (f) => { if (f) fs.unlink(path.join(UPLOAD_DIR, path.basename(f)), () => {}); };
const titleFromFile = (name) => path.basename(String(name || ''), path.extname(String(name || ''))).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

/* ---------- app ---------- */
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'"
  });
  next();
});
app.use(express.json({ limit: '20kb' }));

/* publik */
app.get('/api/config', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const tracks = db.tracks.map((t) => ({
    id: t.id,
    title: t.title,
    artist: t.artist || '',
    url: '/media/' + t.file,
    coverUrl: t.cover ? '/media/' + t.cover : null
  }));
  res.json({
    nama: db.nama,
    wa: db.wa,
    pesan: db.pesan,
    photos: db.photos.map((p) => ({ id: p.id, url: '/media/' + p.file, caption: p.caption })),
    tracks,
    music: tracks.length ? tracks[0].url : null
  });
});

/* admin */
app.post('/api/admin/login', loginLimit, (req, res) => {
  if (safeEqual(req.body && req.body.password, ADMIN_PASSWORD)) return res.json({ token: signToken() });
  res.status(401).json({ error: 'Password salah.' });
});
app.get('/api/admin/check', auth, (req, res) => res.json({ ok: true }));

app.put('/api/admin/config', auth, (req, res) => {
  const { nama, wa, pesan } = req.body || {};
  const n = String(nama || '').trim(), w = String(wa || '').replace(/\D/g, ''), p = String(pesan || '').trim();
  if (!n || n.length > 40) return res.status(400).json({ error: 'Nama wajib diisi (maks 40 karakter).' });
  if (w && (w.length < 8 || w.length > 16)) return res.status(400).json({ error: 'Nomor WhatsApp tidak valid (contoh 6281234567890).' });
  if (!p || p.length > 300) return res.status(400).json({ error: 'Pesan WhatsApp wajib diisi (maks 300 karakter).' });
  db.nama = n; db.wa = w; db.pesan = p; saveDb(db);
  res.json({ ok: true });
});

app.post('/api/admin/photos', auth, (req, res) => {
  upPhotos(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    const files = req.files || [];
    if (db.photos.length + files.length > 24) {
      files.forEach((f) => rmFile(f.filename));
      return res.status(400).json({ error: 'Maksimal 24 foto.' });
    }
    files.forEach((f) => db.photos.push({ id: crypto.randomBytes(6).toString('hex'), file: f.filename, caption: '' }));
    saveDb(db);
    res.json({ ok: true, added: files.length });
  });
});
app.patch('/api/admin/photos/:id', auth, (req, res) => {
  const p = db.photos.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Foto tidak ditemukan.' });
  p.caption = String((req.body && req.body.caption) || '').trim().slice(0, 60);
  saveDb(db); res.json({ ok: true });
});
app.delete('/api/admin/photos/:id', auth, (req, res) => {
  const i = db.photos.findIndex((x) => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Foto tidak ditemukan.' });
  rmFile(db.photos[i].file); db.photos.splice(i, 1); saveDb(db);
  res.json({ ok: true });
});
app.post('/api/admin/photos/:id/move', auth, (req, res) => {
  const i = db.photos.findIndex((x) => x.id === req.params.id);
  const j = i + (req.body && req.body.dir === 'up' ? -1 : 1);
  if (i < 0 || j < 0 || j >= db.photos.length) return res.json({ ok: true });
  [db.photos[i], db.photos[j]] = [db.photos[j], db.photos[i]]; saveDb(db);
  res.json({ ok: true });
});

app.post('/api/admin/tracks', auth, (req, res) => {
  upTrack(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    const audioFile = req.files && req.files.audio && req.files.audio[0];
    const coverFile = req.files && req.files.cover && req.files.cover[0];
    const cleanup = () => { if (audioFile) rmFile(audioFile.filename); if (coverFile) rmFile(coverFile.filename); };
    if (!audioFile) { cleanup(); return res.status(400).json({ error: 'Pilih file lagu dulu dari folder.' }); }
    if (coverFile && coverFile.size > 12 * 1024 * 1024) { cleanup(); return res.status(400).json({ error: 'Foto cover maksimal 12 MB.' }); }
    if (db.tracks.length >= 20) { cleanup(); return res.status(400).json({ error: 'Maksimal 20 lagu di playlist.' }); }
    const rawTitle = String((req.body && req.body.title) || '').trim();
    const title = (rawTitle || titleFromFile(audioFile.originalname) || 'Lagu Tanpa Judul').slice(0, 80);
    const artist = String((req.body && req.body.artist) || '').trim().slice(0, 60);
    const track = {
      id: crypto.randomBytes(6).toString('hex'),
      title,
      artist,
      file: audioFile.filename,
      cover: coverFile ? coverFile.filename : null
    };
    db.tracks.push(track);
    saveDb(db);
    res.json({ ok: true, id: track.id });
  });
});

app.patch('/api/admin/tracks/:id', auth, (req, res) => {
  const ct = req.get('content-type') || '';
  const handle = () => {
    const t = db.tracks.find((x) => x.id === req.params.id);
    const audioFile = req.files && req.files.audio && req.files.audio[0];
    const coverFile = req.files && req.files.cover && req.files.cover[0];
    const cleanup = () => { if (audioFile) rmFile(audioFile.filename); if (coverFile) rmFile(coverFile.filename); };
    if (!t) { cleanup(); return res.status(404).json({ error: 'Lagu tidak ditemukan.' }); }
    if (coverFile && coverFile.size > 12 * 1024 * 1024) { cleanup(); return res.status(400).json({ error: 'Foto cover maksimal 12 MB.' }); }
    if (req.body && typeof req.body.title === 'string') {
      const nextTitle = req.body.title.trim().slice(0, 80);
      if (!nextTitle) { cleanup(); return res.status(400).json({ error: 'Judul lagu wajib diisi.' }); }
      t.title = nextTitle;
    }
    if (req.body && typeof req.body.artist === 'string') {
      t.artist = req.body.artist.trim().slice(0, 60);
    }
    if (req.body && (req.body.removeCover === 'true' || req.body.removeCover === true)) {
      rmFile(t.cover); t.cover = null;
    }
    if (coverFile) { rmFile(t.cover); t.cover = coverFile.filename; }
    if (audioFile) { rmFile(t.file); t.file = audioFile.filename; }
    saveDb(db);
    res.json({ ok: true });
  };
  if (ct.includes('multipart/form-data')) {
    upTrack(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      handle();
    });
  } else {
    handle();
  }
});

app.post('/api/admin/tracks/:id/move', auth, (req, res) => {
  const i = db.tracks.findIndex((x) => x.id === req.params.id);
  const j = i + (req.body && req.body.dir === 'up' ? -1 : 1);
  if (i < 0 || j < 0 || j >= db.tracks.length) return res.json({ ok: true });
  [db.tracks[i], db.tracks[j]] = [db.tracks[j], db.tracks[i]];
  saveDb(db);
  res.json({ ok: true });
});

app.delete('/api/admin/tracks', auth, (req, res) => {
  db.tracks.forEach((t) => { rmFile(t.file); rmFile(t.cover); });
  db.tracks = [];
  db.music = null;
  saveDb(db);
  res.json({ ok: true });
});

app.delete('/api/admin/tracks/:id', auth, (req, res) => {
  const i = db.tracks.findIndex((x) => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Lagu tidak ditemukan.' });
  rmFile(db.tracks[i].file);
  rmFile(db.tracks[i].cover);
  db.tracks.splice(i, 1);
  saveDb(db);
  res.json({ ok: true });
});

/* file */
app.use('/media', express.static(UPLOAD_DIR, { maxAge: '7d', index: false, dotfiles: 'deny' }));
app.get('/admin', (req, res) => res.sendFile(path.join(ROOT, 'public', 'admin.html')));
app.use(express.static(path.join(ROOT, 'public')));

app.use((req, res) => res.status(404).json({ error: 'Tidak ditemukan.' }));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Terjadi kesalahan server.' }); });

app.listen(PORT, () => {
  console.log('Halaman  : http://localhost:' + PORT);
  console.log('Admin    : http://localhost:' + PORT + '/admin');
});
