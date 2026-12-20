# Untuk Sayangku 🤍 (full stack)

```
untuk-sayangku/
├── server/index.js      ← Backend (Express): API, upload, login admin
├── public/              ← Frontend (statis)
│   ├── index.html       ← Halaman untuk dia
│   ├── css/style.css
│   ├── js/fx.js         ← Efek debu emas & kelopak
│   ├── js/app.js        ← Alur: surat → pertanyaan → isi
│   ├── admin.html       ← Ruang admin (/admin)
│   ├── css/admin.css
│   └── js/admin.js
├── data/                ← Dibuat otomatis: db.json + uploads/ (foto & lagu)
├── .env.example
└── package.json
```

## Menjalankan
1. Pasang Node.js 18 atau lebih baru.
2. `npm install`
3. Salin `.env.example` jadi `.env`, lalu isi `ADMIN_PASSWORD`.
4. `npm start`
5. Buka `http://localhost:3000/admin`, masuk, lalu isi nama, nomor WhatsApp, foto, dan lagu.
6. Halaman untuk dia ada di `http://localhost:3000`

## Deploy (agar dia bisa buka dari HP-nya)
Backend ini menyimpan foto dan lagu di folder `data/`, jadi butuh hosting Node.js dengan **disk permanen**
(VPS, Railway, Render dengan persistent disk, Fly.io volume, dan sejenisnya).
Hosting statis murni seperti Netlify atau GitHub Pages tidak bisa menjalankan backend ini.
Di hosting, arahkan `DATA_DIR` ke path disk permanen supaya foto tidak hilang saat redeploy,
dan pasang HTTPS (kebanyakan platform sudah otomatis).

## Keamanan singkat
- Password admin dibandingkan secara aman dan login dibatasi 10 percobaan per 15 menit per IP.
- Hanya JPG, PNG, WebP, GIF, dan audio umum yang bisa diunggah, dengan batas ukuran. Nama file diacak.
- Header CSP, `nosniff`, dan anti-iframe aktif. Jangan bagikan link `/admin` atau passwordnya.
