// Vérifie les films, sans affichage : démonstrations sans choc, films d'erreur avec choc,
// embrayage réaliste, questions complètes. Usage : node scripts/test-conduite.mjs [fichier]
import fs from 'node:fs';
import vm from 'node:vm';
const f = process.argv[2] || new URL('../src/conduite.js', import.meta.url);
const X = vm.runInNewContext(fs.readFileSync(f, 'utf8') + ';({SCENES,CONDUITE:typeof CONDUITE==="undefined"?[]:CONDUITE,monter,etat,coins,coinsActeur,boite,ecart,gare,moteur})');
let ko = 0;
const dit = (ok, ...t) => { if (!ok) ko++; console.log(ok ? '✓' : '✗', ...t); };
for (const [n, sc] of Object.entries(X.SCENES)) {
  const F = X.monter(sc);
  if (!sc.vb) { dit(F.every((s) => Object.values(s.c1).every(Number.isFinite)), n, 'cabine'); continue; }
  const kind = Object.fromEntries((sc.act || []).map((a) => [a.id, a.k]));
  let obs = Infinity, act = Infinity, ou = '', saut = 0, prec = null, virage = 0;
  F.forEach((s, k) => { for (let i = 0; i <= 90; i++) {
    const e = X.etat(sc, k, i / 90), c = X.coins(e.p);
    if (prec) { saut = Math.max(saut, Math.hypot(e.p.x - prec.x, e.p.y - prec.y)); const d = Math.hypot(e.p.x - prec.x, e.p.y - prec.y); if (d > 3) virage = Math.max(virage, Math.abs(e.p.t - prec.t) / d); }
    prec = e.p;
    for (const o of sc.obs) obs = Math.min(obs, X.ecart(c, X.boite(o)));
    const A = Object.entries(e.act).map(([id, p]) => [id, X.coinsActeur(p, kind[id])]);
    A.forEach(([id, a], j) => { const m = Math.min(X.ecart(c, a), ...A.slice(j + 1).map(([, b]) => X.ecart(a, b))); if (m < act) { act = m; ou = `${id} étape ${k + 1}`; } });
  } });
  const m = Math.min(obs, act), fin = X.etat(sc, F.length - 1, 1).p;
  let ok = sc.faux ? m <= 3 && m > -60 : m > 12;
  if (sc.zone && !sc.faux) ok = ok && X.gare(fin, sc) && !X.gare(sc.dep, sc);
  if (sc.choc) ok = ok && ou.startsWith(sc.choc);
  dit(ok, n, `obstacles ${obs.toFixed(0)}`, `autres ${act.toFixed(0)} ${ou}`, `virage max ${(virage * 100).toFixed(0)}°/m`, sc.faux ? 'erreur montrée' : '');
}
// embrayage : bon geste = part sans caler ; lâcher sec = cale ; côte : frein à main trop tôt = recule
const essai = (pente, geste) => { const m = { u: 0, gaz: 0, fm: 1, fr: 0, pente, rpm: 800, v: 0, x: 0 }; let min = 0; for (let t = 0; t < 8; t += 1 / 60) { geste(m, t); X.moteur(m, 1 / 60); min = Math.min(min, m.x); } return { cale: !!m.cale, x: m.x, min }; };
const bon = (g) => (m, t) => { m.gaz = g; m.u = t < 1 ? 0 : t < 2 ? .52 * (t - 1) : t < 4 ? .52 : Math.min(1, .52 + (t - 4) * .25); m.fm = t < 2.5 ? 1 : 0; };
const plat = essai(0, bon(.3)), cote = essai(1, bon(.5)), sec = essai(0, (m) => { m.u = 1; m.fm = 0; }), tot = essai(1, (m) => { m.gaz = .4; m.fm = 0; });
dit(!plat.cale && plat.x > 300, 'embrayage plat', JSON.stringify(plat)); dit(!cote.cale && cote.x > 200 && cote.min > -15, 'embrayage côte', JSON.stringify(cote));
dit(sec.cale, 'lâcher sec cale'); dit(tot.x < -50, 'côte : frein à main trop tôt recule');
for (const l of X.CONDUITE) { for (const q of l.q) if (!q[1][q[2]] || !q[3]) dit(false, 'question', l.id); for (const s of [...(l.films || []).map((x) => x[0])].filter(Boolean)) if (!X.SCENES[s]) dit(false, 'film absent', l.id, s); }
console.log(X.CONDUITE.length, 'leçons,', X.CONDUITE.flatMap((l) => l.q).length, 'questions'); process.exit(ko ? 1 : 0);
