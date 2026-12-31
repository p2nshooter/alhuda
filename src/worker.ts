/**
 * Titik masuk Worker: situs (index.ts) + detak tiap menit (src/detak.ts).
 * Di akun Cloudflare milik yapida.sch.id sendiri (repo alhuda) jatah cron masih kosong, jadi detak dijalankan cron
 * `* * * * *` milik Worker ini. Entrypoint RPC `Jam` tetap ada untuk pemanggil lewat service binding.
 */
import { WorkerEntrypoint } from 'cloudflare:workers';
import situs from './index.ts';
import type { Env } from './env.ts';
import { detak } from './detak.ts';
import { denganSinggahan, type Lemari } from './lib/singgah.ts';
import { alihkan, perluSegar, petaArah, terkunci, tujuan , PEMELIHARAAN, pemeliharaan } from './lib/arah.ts';
import { ASSET_V } from './pages/layout.ts';

export class Jam extends WorkerEntrypoint<Env> {
  async menit(): Promise<Record<string, string>> {
    return detak(this.env);
  }
}

export default {
  fetch: async (req: Request, env: Env, ctx: ExecutionContext): Promise<Response> => {
    const pusat = env.CANONICAL_HOST?.trim() ?? '', peta = await petaArah(env, perluSegar(req.url) ? undefined : (p) => ctx.waitUntil(p));
    const t = tujuan(req, peta, pusat);
    if (t) return t === PEMELIHARAAN ? pemeliharaan() : alihkan(t);
    // Selama pusat dialihkan atau login ditutup, tautan di halaman berbeda: salinannya disimpan terpisah.
    return denganSinggahan(req, `${ASSET_V}${peta[pusat] ? '-p' : ''}${terkunci() ? '-k' : ''}`, env.CANONICAL_HOST ? ((caches as unknown as { default: Lemari }).default) : null, async () => situs.fetch(req, env, ctx), (p) => ctx.waitUntil(p));
  },
  scheduled: (_e: ScheduledController, env: Env, ctx: ExecutionContext) => { ctx.waitUntil(detak(env).then(() => undefined)); },
} satisfies ExportedHandler<Env>;
