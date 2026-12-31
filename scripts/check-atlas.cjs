/* Comprueba que los nombres de estructura de las rutas existan en el atlas. */
const fs = require('fs');
global.window = {};
eval(fs.readFileSync('public/anatomy/data/anatomia.js', 'utf8'));
const D = window.ANAT_DATA;
const names = new Set(D.concepts.map((c) => c.n));
const groups = new Set(D.concepts.map((c) => c.g));
const systems = new Set(D.systems.map((s) => s.k));
const dir = 'src/features/learning/data/routes';
let bad = 0;
for (const f of fs.readdirSync(dir)) {
  const txt = fs.readFileSync(`${dir}/${f}`, 'utf8');
  for (const m of txt.matchAll(/(?:show|ghost|frame|highlight|names|focus|targets|groups):\s*\[([^\]]*)\]/g)) {
    for (const s of m[1].matchAll(/'([^']+)'/g)) {
      const r = s[1];
      const ok = r.startsWith('@') ? groups.has(r.slice(1)) : names.has(r) || groups.has(r);
      if (!ok) { console.error(`${f}: no existe en el atlas → ${r}`); bad++; }
    }
  }
  for (const m of txt.matchAll(/systems:\s*\[([^\]]*)\]/g)) {
    for (const s of m[1].matchAll(/'([^']+)'/g)) {
      if (!systems.has(s[1])) { console.error(`${f}: sistema desconocido → ${s[1]}`); bad++; }
    }
  }
}
console.log(bad ? `${bad} nombre(s) por corregir.` : 'Todos los nombres existen en el atlas.');
process.exit(bad ? 1 : 0);
