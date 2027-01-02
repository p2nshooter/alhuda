/** „Link Kelas“ di mi. dan mts.: pengganti form masuk lama — tiap kartu langsung ke aplikasi kelasnya. */
import { html, type Raw } from '../lib/html.ts';

export function linkKelas(j: 'mi' | 'mts', pusat: string, aktif: (k: string) => boolean): Raw {
  const nama = j === 'mi' ? 'MI' : 'MTs';
  return html`<section class="linkelas" id="link-kelas" aria-labelledby="judul-link-kelas"><div class="wadah">
  <h2 id="judul-link-kelas">Link Kelas ${nama}</h2><p>Pilih kelasmu. Siswa masuk dengan NISN dan password, guru dengan PIN.</p>
  <ul>${(j === 'mi' ? [1, 2, 3, 4, 5, 6] : [7, 8, 9]).map((n) => {
    const k = `${n}${j}`, u = `https://${k}.${pusat}/`;
    return html`<li><a class="linkelas-utama" href="${u}"><span class="linkelas-angka" aria-hidden="true">${n}</span><b>Kelas ${n} ${nama}</b><small>${k}.${pusat}</small><span class="linkelas-masuk">${aktif(k) ? 'Masuk kelas' : 'Segera dibuka'}</span></a><a class="linkelas-guru" href="${u}?sebagai=guru">Masuk sebagai guru</a></li>`;
  })}</ul>
</div></section>`;
}
