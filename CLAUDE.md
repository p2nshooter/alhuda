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

## Private archives (owner, 8 Dec 2026)

Owner, 8 Dec 2026: „Biarkan publik, tp jgn ada yg bocor, pindahkan yg penting ke arsipnya, dan arahkan agar AI yg berikutnya
mengetahuinya dimana arsipnya berada“.

This repository is PUBLIC. Internal notes, credentials, personal data and business details never go here, nor into its
commits, PRs or workflow logs. They live in the owner's private archives — attach the one a task needs and read it there:
- `p2nshooter/axto-arsip` — axto.io (the NFT museum)
- `p2nshooter/coinaxto-arsip` — AXTO Coin
- `p2nshooter/arsip-umum` — everything else (ulyah.com and its sites, yapida.sch.id, xaa.es, the partner sites, …)

Keys stay only in GitHub/Worker secrets. axto.io and AXTO Coin are separate businesses and never share a repository.
