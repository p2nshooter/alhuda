# yapida.sch.id — Yayasan Al-Huda Yapida

Situs yayasan (profil, 15 lembaga, kabar, galeri, Al-Qur'an, perpustakaan digital bersuara, bank soal, portal berjenjang).
Cloudflare Workers di akun milik yapida.sch.id, semua data di R2.

```
npm ci
npm test          # membangun perpustakaan + bank soal, lalu uji
npm run dev       # wrangler dev
```

Deploy: `.github/workflows/deploy.yml`. Pindah data dari akun lama: `.github/workflows/pindah-data.yml`.
