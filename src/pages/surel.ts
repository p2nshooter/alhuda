/** Email lembaga di portal: kotak masuk, terkirim, baca + balas, tulis baru. Isi email selalu tampil sebagai teks polos. */
import { html, raw, type Raw } from '../lib/html.ts';
import type { ItemSurel, Kotak, Surel } from '../data/surel.ts';
import { jamWib, tanggal } from '../lib/text.ts';

const waktu = (t: number) => `${tanggal(t)}, ${jamWib(t)} WIB`;
const ukuran = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.ceil(n / 1024))} KB`);
/** Teks polos dengan tautan yang bisa ditekan (hanya http/https). */
const teksAman = (t: string): Raw => html`${t.split(/(https?:\/\/[^\s<>"')]+)/g).map((b, i) => (i % 2 ? html`<a href="${b}" target="_blank" rel="noopener noreferrer nofollow">${b}</a>` : b))}`;

function kepalaKotak(o: { kotak: Kotak; semua: Kotak[]; belum: Record<string, number>; arah: 'm' | 'k' | '' }): Raw {
  return html`<div class="srl-atas p-kartu"><div><p class="p-kecil">Alamat email</p><h2 class="srl-alamat">${o.kotak.alamat}</h2><p class="p-kecil">${o.kotak.nama}</p></div>
    <div class="srl-aksi"><a class="tbl tbl-emas tbl-kecil" href="/portal/surel/tulis?kotak=${o.kotak.id}">Tulis email</a><form method="post" action="/portal/surel/periksa"><input type="hidden" name="kotak" value="${o.kotak.id}"><button class="tbl tbl-garis tbl-kecil" type="submit">Periksa email baru</button></form></div></div>
  ${o.semua.length > 1 ? html`<form method="get" action="/portal/surel" class="p-saring"><select name="kotak" aria-label="Kotak email" data-kirim-otomatis>${o.semua.map((k) => html`<option value="${k.id}"${raw(k.id === o.kotak.id ? ' selected' : '')}>${k.nama} (${k.alamat})${o.belum[k.id] ? `, ${o.belum[k.id]} belum dibaca` : ''}</option>`)}</select><button class="tbl tbl-garis tbl-kecil" type="submit">Buka</button></form>` : ''}
  <nav class="srl-tab" aria-label="Jenis email"><a href="/portal/surel?kotak=${o.kotak.id}"${raw(o.arah === 'm' ? ' aria-current="page"' : '')}>Masuk${o.belum[o.kotak.id] ? html` <b class="p-lencana">${o.belum[o.kotak.id]}</b>` : ''}</a><a href="/portal/surel?kotak=${o.kotak.id}&arah=k"${raw(o.arah === 'k' ? ' aria-current="page"' : '')}>Terkirim</a></nav>`;
}

export function daftarSurelPage(o: { kotak: Kotak; semua: Kotak[]; belum: Record<string, number>; arah: 'm' | 'k'; items: ItemSurel[]; siap: boolean }): Raw {
  return html`${o.siap ? '' : html`<p class="p-kilat p-kilat-galat" role="status">Email sedang disiapkan. Alamatnya sudah pasti, tetapi belum bisa menerima dan mengirim.</p>`}${kepalaKotak(o)}
  ${o.items.length ? html`<ul class="srl-daftar">${o.items.map((x) => html`<li${raw(x.b ? '' : ' class="belum"')}><a href="/portal/surel/${o.kotak.id}/${x.id}"><span class="p-inisial" aria-hidden="true">${(o.arah === 'm' ? x.n || x.d : x.d).charAt(0).toUpperCase()}</span><span class="srl-isi"><strong>${o.arah === 'm' ? x.n || x.d : `Kepada ${x.d}`}</strong><b>${x.s}${x.l ? ' 📎' : ''}</b><small>${x.r}</small></span><time>${waktu(x.t)}</time></a></li>`)}</ul>`
    : html`<div class="p-kosong"><p>${o.arah === 'm' ? 'Belum ada email masuk.' : 'Belum ada email terkirim.'}</p></div>`}`;
}

export function bacaSurelPage(o: { s: Surel; kotak: Kotak; galat?: string; teks?: string; bolehHapus: boolean }): Raw {
  const { s } = o;
  return html`<p><a class="tbl-teks" href="/portal/surel?kotak=${s.kotak}${s.arah === 'k' ? '&arah=k' : ''}">← ${s.arah === 'm' ? 'Kotak masuk' : 'Terkirim'} ${o.kotak.nama}</a></p>
  <article class="p-kartu srl-baca"><h2>${s.subjek}</h2><dl class="srl-rinci"><dt>Dari</dt><dd>${s.dariNama}${s.dariNama !== s.dari ? ` <${s.dari}>` : ''}</dd><dt>Kepada</dt><dd>${s.ke.join(', ')}</dd>${s.cc.length ? html`<dt>Tembusan</dt><dd>${s.cc.join(', ')}</dd>` : ''}<dt>Waktu</dt><dd>${waktu(s.at)}${s.oleh ? `, dikirim oleh ${s.oleh}` : ''}</dd></dl>
    <div class="srl-teks">${teksAman(s.teks || '(tanpa isi)')}</div>
    ${s.lampiran.length ? html`<ul class="srl-lampiran">${s.lampiran.map((l, i) => html`<li>📎 ${l.k ? html`<a href="/portal/surel/${s.kotak}/${s.id}/lampiran/${i}">${l.nama}</a>` : l.nama} <small>${ukuran(l.besar)}</small></li>`)}</ul>` : ''}</article>
  ${s.arah === 'm' ? html`<form method="post" action="/portal/surel/${s.kotak}/${s.id}/balas" enctype="multipart/form-data" class="p-form p-kartu" data-form-jaga id="balas"><h2>Balas</h2><p class="p-kecil">Dikirim dari ${o.kotak.alamat} kepada ${s.balasKe || s.dari}.</p>
    ${o.galat ? html`<p class="p-kilat p-kilat-galat" role="alert">${o.galat}</p>` : ''}
    <label class="p-bidang"><span>Isi balasan <i aria-hidden="true">*</i></span><textarea name="teks" rows="9" maxlength="20000" required>${o.teks ?? ''}</textarea></label>
    <label class="p-bidang"><span>Lampiran</span><input type="file" name="berkas" multiple><small>Paling banyak 3 berkas, jumlahnya 5 MB.</small></label>
    <div class="p-form-kaki"><button class="tbl tbl-emas" type="submit">Kirim balasan</button></div></form>` : ''}
  ${o.bolehHapus ? html`<form method="post" action="/portal/surel/${s.kotak}/${s.id}/hapus" class="p-hapus" data-yakin="Hapus email ini selamanya?"><button class="tbl-teks p-bahaya" type="submit">Hapus email ini</button></form>` : ''}`;
}

export function tulisSurelPage(o: { kotak: Kotak; semua: Kotak[]; ke: string; cc: string; subjek: string; teks: string; galat?: string }): Raw {
  return html`<form method="post" action="/portal/surel/tulis" enctype="multipart/form-data" class="p-form p-kartu" data-form-jaga>
    ${o.galat ? html`<p class="p-kilat p-kilat-galat" role="alert">${o.galat}</p>` : ''}
    <label class="p-bidang"><span>Dari</span>${o.semua.length > 1 ? html`<select name="kotak">${o.semua.map((k) => html`<option value="${k.id}"${raw(k.id === o.kotak.id ? ' selected' : '')}>${k.nama} (${k.alamat})</option>`)}</select>` : html`<input type="hidden" name="kotak" value="${o.kotak.id}"><strong>${o.kotak.alamat}</strong>`}</label>
    <label class="p-bidang"><span>Kepada <i aria-hidden="true">*</i></span><input type="text" name="ke" value="${o.ke}" inputmode="email" autocapitalize="none" required maxlength="600"><small>Beberapa alamat dipisah koma, paling banyak 10.</small></label>
    <label class="p-bidang"><span>Tembusan (CC)</span><input type="text" name="cc" value="${o.cc}" inputmode="email" autocapitalize="none" maxlength="600"></label>
    <label class="p-bidang"><span>Judul <i aria-hidden="true">*</i></span><input type="text" name="subjek" value="${o.subjek}" required maxlength="180"></label>
    <label class="p-bidang"><span>Isi <i aria-hidden="true">*</i></span><textarea name="teks" rows="12" maxlength="20000" required>${o.teks}</textarea></label>
    <label class="p-bidang"><span>Lampiran</span><input type="file" name="berkas" multiple><small>Paling banyak 3 berkas, jumlahnya 5 MB.</small></label>
    <div class="p-form-kaki"><button class="tbl tbl-emas" type="submit">Kirim</button><a class="tbl tbl-garis" href="/portal/surel?kotak=${o.kotak.id}">Batal</a></div></form>`;
}
