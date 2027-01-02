#!/usr/bin/env bash
# Uji layar aplikasi kelas: wrangler dev di 4mi.localhost dengan akun karangan, dan sakelar kelas tiruan.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-8797}"; OUT="${OUT:-e2e-kelas}"; mkdir -p "$OUT"
printf '%s\n' 'SESSION_SECRET=dev-session-secret-only-for-local-tests-0123456789' 'KELAS_DATA={"4mi":{"pin":"010203","siswa":[["111","SATU11","ANDI CONTOH"],["222","DUA222","BUDI CONTOH"],["333","TIGA33","CITRA CONTOH YANG NAMANYA PANJANG SEKALI"]]}}' > .dev.vars
node -e "require('http').createServer((q,s)=>{s.setHeader('content-type','application/json');s.end('{\"a\":{},\"m\":[],\"kunci\":true,\"kelas\":[\"4mi\"]}')}).listen(8798,'127.0.0.1')" & SAKELAR=$!
rm -rf .wrangler/state
setsid npx wrangler dev --port "$PORT" --ip 127.0.0.1 --var "CANONICAL_HOST:localhost:$PORT" --var "ARAH_URL:http://127.0.0.1:8798/arah.json" > "$OUT/dev.log" 2>&1 & DEV=$!
trap 'kill $SAKELAR 2>/dev/null || true; kill -- -$DEV 2>/dev/null || true; rm -f .dev.vars' EXIT
for _ in $(seq 1 90); do curl -s -o /dev/null "http://127.0.0.1:${PORT}/api/health" && break; sleep 1; done
curl -sf "http://127.0.0.1:${PORT}/api/health" > /dev/null || { tail -50 "$OUT/dev.log"; exit 1; }
PORT="$PORT" OUT="$OUT" node test/e2e-kelas.mjs || { grep -iE 'error|exception' "$OUT/dev.log" | tail -20; exit 1; }
