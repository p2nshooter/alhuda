/**
 * Worker SEMENTARA di akun Cloudflare LAMA (nama `yapida-sch-id`) — memulihkan PIN portal yapida (pemilik, 1 Des 2026:
 * „PINya portal jg error, coba perbaiki semua“). PIN di-hash dengan pepper turunan SESSION_SECRET; worker baru di akun
 * yapida sempat mendapat SESSION_SECRET baru sehingga PIN lama tidak cocok. Secret lama masih terikat pada worker ini.
 * POST /__serah-rahasia {t, pub}: hanya bila sha256(t) = SERAH_HASH (variabel sekali pakai), SESSION_SECRET dikembalikan
 * TERENKRIPSI RSA-OAEP untuk kunci publik runner (kunci privatnya hanya di memori runner). Sesudah itu worker ini dipasang
 * ulang tanpa SERAH_HASH sehingga jalur ini tertutup; selain jalur itu semua permintaan dialihkan ke https://yapida.sch.id.
 */
const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === 'POST' && u.pathname === '/__serah-rahasia') {
      const j = await req.json().catch(() => ({}));
      const h = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(j.t ?? ''))));
      if (!env.SERAH_HASH || env.SERAH_HASH.length !== 64 || h !== env.SERAH_HASH) return new Response('tidak', { status: 403 });
      if (!env.SESSION_SECRET) return new Response('SESSION_SECRET tidak ada', { status: 404 });
      const der = Uint8Array.from(atob(String(j.pub ?? '')), (c) => c.charCodeAt(0));
      const kunci = await crypto.subtle.importKey('spki', der, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, kunci, new TextEncoder().encode(env.SESSION_SECRET)));
      let s = '';
      for (const b of ct) s += String.fromCharCode(b);
      return Response.json({ ct: btoa(s) }, { headers: { 'cache-control': 'no-store' } });
    }
    return Response.redirect(`https://yapida.sch.id${u.pathname}${u.search}`, 301);
  },
};
