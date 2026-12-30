// Vérifie que chaque manœuvre animée finit garée, sans choc. Usage : node scripts/test-conduite.mjs
import fs from 'node:fs';
import vm from 'node:vm';
const src = fs.readFileSync(new URL('../src/conduite.js', import.meta.url), 'utf8');
const { SCENES, CONDUITE, trajet, coins, boite, ecart, gare } = vm.runInNewContext(src + ';({SCENES,CONDUITE,trajet,coins,boite,ecart,gare})');
let ko = 0;
for (const [n, sc] of Object.entries(SCENES)) {
  const T = trajet(sc).flat(), fin = T.at(-1);
  const m = Math.min(...T.flatMap((p) => sc.obs.map((o) => ecart(coins(p), boite(o)))));
  const ok = m > 5 && gare(fin, sc) && !gare(sc.dep, sc); if (!ok) ko++;
  console.log(ok ? '✓' : '✗', n, `marge mini ${m.toFixed(0)} cm`, 'garé:' + gare(fin, sc), `fin ${fin.x.toFixed(0)},${fin.y.toFixed(0)},${fin.t.toFixed(0)}°`, coins(fin).map((c) => c.map(Math.round)).join(' '));
}
for (const l of CONDUITE) for (const q of l.q) if (!q[1][q[2]] || !q[3]) { ko++; console.log('✗ question', l.id); }
console.log(CONDUITE.length, 'leçons,', CONDUITE.flatMap((l) => l.q).length, 'questions'); process.exit(ko ? 1 : 0);
