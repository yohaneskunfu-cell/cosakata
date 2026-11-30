# Kosakata Yuk

Aplikasi belajar kosakata bahasa Inggris untuk siswa SMK, dibangun dengan React + Vite dan Tailwind CSS. Tersedia sebagai web app dan aplikasi Android lewat Capacitor.

## Fitur

- Modul kosakata per kategori, kosakata jurusan SMK, dan angka 1–100
- Kuis kategori, kuis angka, dan soal buatan guru
- Asisten belajar AI (Gemini/Groq lewat backend) serta latihan listening & speaking (Web Speech API)
- Peran admin, guru, dan siswa (BN lewat token sekali pakai atau mandiri)
- Admin dan Guru bisa menulis channel pengumuman broadcast; siswa hanya bisa membaca. Admin bisa mengubah/menghapus pengumuman siapa pun, Guru hanya pengumumannya sendiri
- Teman: tiga tab (Tambah Teman, Permintaan, Teman Saya) untuk mencari siswa terdaftar, mengelola permintaan pertemanan, chat privat siswa–siswa, dan saling mengirim kartu kosakata atau tantangan kuis singkat
- Pesan pribadi hanya untuk siswa yang sudah saling menerima pertemanan; keduanya bisa membalas dan penandaan dibaca tetap tersedia
- Mode gelap dan sinkronisasi data lewat API server; bila server tidak tersedia, data lokal di perangkat tetap dipakai sebagai cache

## Menjalankan

```bash
npm install
npm run dev        # backend + frontend (Vite proxy /api -> localhost:5000)
npm start          # backend saja: http://localhost:5000
```

Frontend mem-proxy `/api` ke `http://localhost:5000` saat `npm run dev` (lihat `vite.config.js`). Untuk build/Android, set `VITE_API_BASE_URL` ke alamat backend yang bisa dijangkau perangkat (misal `http://192.168.1.5:5000`). Jika server tidak tersedia, aplikasi otomatis memakai penyimpanan lokal (localStorage).

## Build

```bash
npm run build      # hasil di folder dist/
npm run preview
npm run lint
```

## Konfigurasi server

- `PORT` — port server (default `5000`)
- `NODE_ENV` — set `production` untuk mengaktifkan pemeriksaan keamanan (wajib `JWT_SECRET`, akun demo tidak dibuat, kegagalan MySQL tidak jatuh ke SQLite)
- `JWT_SECRET` — kunci penandatangan token login; wajib diisi saat `NODE_ENV=production`
- Token login mendukung banyak perangkat: login di perangkat lain tidak mencabut token lama; logout mencabut token yang dipakai, ganti password mencabut semua sesi
- `BOOTSTRAP_ADMIN_USERNAME` / `BOOTSTRAP_ADMIN_PASSWORD` — buat akun admin saat server pertama kali berjalan (wajib di produksi karena akun demo tidak dibuat)
- `BOOTSTRAP_GURU_USERNAME` / `BOOTSTRAP_GURU_PASSWORD` — buat akun guru saat server pertama kali berjalan
- `ALLOWED_ORIGINS` — daftar origin yang boleh memanggil API, dipisah koma (di produksi, semua origin ditolak bila kosong)
- `TRUST_PROXY` — alamat/CIDR proxy terpercaya bila server di belakang reverse proxy; kosongkan jika tidak ada (mencegah pembatasan laju dibypass lewat header `X-Forwarded-For`)
- `SEED_DEMO_USERS` — set `true` untuk tetap membuat akun demo di produksi (tidak disarankan)
- `ALLOW_SQLITE_FALLBACK` — set `true` untuk mengizinkan jatuh ke SQLite bila MySQL gagal di produksi
- `DB_PATH` — lokasi file database SQLite (default `database.sqlite` di folder proyek; `/tmp/database.sqlite` di Vercel)
- `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` — URL database Turso (`libsql://...`) dan auth token; bila diisi, server memakai libSQL/Turso (didahulukan dari MySQL). Alias: `LIBSQL_URL` / `LIBSQL_AUTH_TOKEN`
- `MYSQLHOST`, `MYSQLUSER`, `MYSQLPASSWORD`, `MYSQLDATABASE`, `MYSQLPORT` (atau `DATABASE_URL`) — bila diisi, server memakai MySQL; jika tidak, server otomatis memakai SQLite
- `GEMINI_API_KEY` — API key Gemini untuk Asisten Kosakata (disimpan di server, jangan di frontend)
- `GEMINI_MODEL` — model Gemini yang dipakai (candidate: `gemini-2.5-flash`, `gemini-2.0-flash`, `gemini-1.5-flash`)
- `GROQ_API_KEY` — API key Groq cadangan; dipakai `/api/chat` dan sebagai fallback bila `GEMINI_API_KEY` tidak diisi (jangan memakai prefix `VITE_`)
- `GROQ_MODEL` — model Groq yang dipakai (candidate: `llama-3.3-70b-versatile`, `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `llama-3.1-8b-instant`)
- `VITE_API_BASE_URL` — alamat backend untuk build frontend/Android; kosongkan saat memakai proxy Vite

Semua akun, token, laporan, log, pengumuman, dan soal disimpan di database. Akun baru di-hash dengan bcrypt. Tabel dibuat otomatis saat server pertama kali dijalankan. Kosakata dari modul `src/data/` di-seed ke tabel `vocabulary_words` saat server pertama kali berjalan; pertemanan, channel, dan kiriman belajar masing-masing memakai tabel `friendships`, `channel_messages`, dan `study_shares`.

## Deploy ke Vercel (agar token/akun bisa dipakai lintas perangkat)

Frontend dapat dideploy ke Vercel. Folder `api/[...path].js` meneruskan semua endpoint `/api/*` ke backend Express yang sama (`server.cjs`), sehingga pendaftaran dengan token, login, dan pantau aktivitas bekerja lintas HP/desktop.

Catch-all `api/[...path].js` pada Vercel Functions hanya cocok untuk satu segmen path, jadi endpoint bertingkat seperti `/api/messages/contacts`, `/api/channel/messages`, dan `/api/chat/history` akan 404 (`X-Vercel-Error: NOT_FOUND`) tanpa rewrite eksplisit. Karena itu `vercel.json` di root proyek wajib ada dan berisi:

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "/api/[...path]?__path=:path*" }
  ]
}
```

`?__path=:path*` meneruskan path asli ke handler karena Vercel dapat mengganti `req.url` dengan path tujuan rewrite; handler membangun kembali `/api/<path>` dari nilai tersebut.

Env var `GEMINI_API_KEY` atau `GROQ_API_KEY` juga harus diisi di Vercel; tanpa keduanya Asisten Kosakata membalas 503.

Agar data benar-benar tersimpan dan bisa diakses dari perangkat mana pun, pakai database cloud permanen. Cara termudah: buat database gratis di Turso, lalu set environment variable berikut di Vercel (Project Settings → Environment Variables):

- `TURSO_DATABASE_URL` (`libsql://nama-db-org.turso.io`) dan `TURSO_AUTH_TOKEN`
- `JWT_SECRET` (wajib, nilai acak yang tetap/jangan diganti saat redeploy agar token lama tidak mendadak invalid; nilai default hanya untuk development dan ditolak di produksi)
- `BOOTSTRAP_ADMIN_USERNAME` dan `BOOTSTRAP_ADMIN_PASSWORD` (wajib agar ada akun admin pertama; opsional `BOOTSTRAP_GURU_USERNAME` / `BOOTSTRAP_GURU_PASSWORD`)
- `ALLOWED_ORIGINS` (origin frontend, misalnya `https://nama-proyek.vercel.app`)
- `NODE_ENV=production`

Alternatif MySQL: `MYSQLHOST`, `MYSQLUSER`, `MYSQLPASSWORD`, `MYSQLDATABASE`, `MYSQLPORT` (atau `DATABASE_URL`). Tanpa Turso/MySQL, backend memakai SQLite di `/tmp` yang bersifat sementara di serverless, sehingga akun/token yang dibuat di satu instance bisa hilang di instance lain dan memicu logout otomatis.

## Akun demo

| Peran | Username | Password |
| --- | --- | --- |
| Admin | `admin` | `admin123` |
| Guru | `guru1` | `guru123` |
| Guru | `guru2` | `guru123` |

Akun demo dibuat otomatis hanya saat `NODE_ENV` bukan `production` (atau saat `SEED_DEMO_USERS=true`). Ganti kata sandi akun demo sebelum dipakai di lingkungan nyata.

Server membutuhkan Node.js 22.12 atau lebih baru (`node:sqlite` dan Vite 8). Semua endpoint data sensitif memerlukan token login; hak akses guru/admin diverifikasi di server, bukan hanya di tampilan. Logout membatalkan token di server, sehingga token lama tidak bisa dipakai lagi. Endpoint `/api/logs` hanya bisa diakses admin; guru tetap tercatat di log saat melakukan aktivitas. Asisten Kosakata memakai `/api/asisten-kosakata` (`/api/chat` adalah endpoint Groq langsung).

## Android

```bash
npm run build
npx cap sync android
npx cap open android
```
