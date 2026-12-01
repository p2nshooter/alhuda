# alhuda (yapida.sch.id) — standing rules

Situs Yayasan Al-Huda Yapida, dipindah dari `ulyah.com/yapida` (pemilik, 1 Des 2026: „Husus website yapida.sch.id
migrasikan scriptnya ke repo alhuda milik yapida.sch.id sendiri dan CF nya milik yapida.sch.id sendiri … Worker di install
di CF saja“).

## Akun & deploy
- Worker `yapida-sch-id` di akun Cloudflare milik yapida sendiri: secret repo `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_EMAIL`,
  `CLOUDFLARE_API_KEY` (Global API Key, bukan API Token). `CF_LAMA_*` hanya untuk memindah data dari akun lama.
- `deploy.yml` (push ke main, harian, manual) · `pindah-data.yml` (salin R2 akun lama → akun yapida, bisa diulang).

## Storage: R2 only — never D1
- Semua data di R2 (`yapida-data`, `yapida-media`, `yapida-backups`) lewat `src/lib/store.ts`. Tidak pernah D1. KV hanya
  penghitung batas laju singkat.

## Biaya: hanya layanan GRATIS — dikunci
- Pemilik, 1 Des 2026: „jangan make engine yang make biaya … jgn sampe ada tagihan“. Paket gratis saja: Workers 100 rb
  permintaan/hari, R2 10 GB + 1 jt kelas A + 10 jt kelas B per bulan, KV 1 rb tulis/hari. Tidak ada layanan berbayar.

## Kunci
- Kunci penting hanya di secret GitHub repo ini / secret Worker. Tidak pernah ditulis ke repo (repo ini PUBLIK) atau log.

## Data dari ulyah.com
- `data-ulyah/` berisi salinan terkompresi data pustaka ulyah.com (seed kisah & hadits, data kitab) yang dibaca
  `scripts/buat-pustaka.ts` saat build — repo ini tidak bergantung pada repo lain.
