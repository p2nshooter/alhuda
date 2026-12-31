import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pemeliharaan, PEMELIHARAAN, tujuan } from '../src/lib/arah.ts';

test('direct link yang dihapus: halaman MAINTENANCE, portal dan link kelas tetap', async () => {
  const peta = { 'mi.yapida.sch.id': PEMELIHARAAN, '4mi.yapida.sch.id': PEMELIHARAAN };
  const t = (u: string) => tujuan(new Request(u), peta, 'yapida.sch.id');
  assert.equal(t('https://mi.yapida.sch.id/'), PEMELIHARAAN);
  assert.equal(t('https://mi.yapida.sch.id/portal'), null);
  assert.equal(t('https://4mi.yapida.sch.id/'), null);
  assert.equal(pemeliharaan().status, 503);
  assert.match(await pemeliharaan().text(), /logo-192[\s\S]*MAINTENANCE/);
});
