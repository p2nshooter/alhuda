/**
 * Today's REAL Workers AI usage of this account (GraphQL aiInferenceAdaptiveGroups), written to R2 for the studio
 * painter (pelukis/nyata/<date>.json). Run by pelukis.yml before the painter is used each day.
 */
const acc = process.env.CLOUDFLARE_ACCOUNT_ID;
const H = { 'X-Auth-Email': process.env.CLOUDFLARE_EMAIL, 'X-Auth-Key': process.env.CLOUDFLARE_API_KEY };
const d = new Date().toISOString().slice(0, 10);
const q = 'query($a:String!,$d:Date!){viewer{accounts(filter:{accountTag:$a}){aiInferenceAdaptiveGroups(limit:1000,filter:{date:$d}){sum{totalNeurons}}}}}';
const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ query: q, variables: { a: acc, d } }) });
const j = await r.json().catch(() => ({}));
if (!r.ok || j.errors?.length || !j.data) { console.error(`usage query failed (HTTP ${r.status})`); process.exit(1); }
const nyata = Math.round((j.data.viewer.accounts[0]?.aiInferenceAdaptiveGroups ?? []).reduce((n, x) => n + Number(x.sum?.totalNeurons ?? 0), 0));
const isi = JSON.stringify({ nyata, waktu: new Date().toISOString() });
const w = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acc}/r2/buckets/yapida-data/objects/${encodeURIComponent(`pelukis/nyata/${d}.json`)}`, { method: 'PUT', headers: { ...H, 'content-type': 'application/json' }, body: isi });
if (!w.ok) { console.error(`could not save the reading (HTTP ${w.status})`); process.exit(1); }
console.log(`real Workers AI usage today (${d}): ${nyata} of 10,000 free neurons · painter stops at 9,000`);
