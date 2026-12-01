/**
 * Titik masuk Worker: situs (index.ts) + detak tiap menit (src/detak.ts).
 * Di akun Cloudflare milik yapida.sch.id sendiri (repo alhuda) jatah cron masih kosong, jadi detak dijalankan cron
 * `* * * * *` milik Worker ini. Entrypoint RPC `Jam` tetap ada untuk pemanggil lewat service binding.
 */
import { WorkerEntrypoint } from 'cloudflare:workers';
import situs from './index.ts';
import type { Env } from './env.ts';
import { detak } from './detak.ts';

export class Jam extends WorkerEntrypoint<Env> {
  async menit(): Promise<Record<string, string>> {
    return detak(this.env);
  }
}

export default {
  fetch: (req: Request, env: Env, ctx: ExecutionContext) => situs.fetch(req, env, ctx),
  scheduled: (_e: ScheduledController, env: Env, ctx: ExecutionContext) => { ctx.waitUntil(detak(env).then(() => undefined)); },
} satisfies ExportedHandler<Env>;
