// Construit la PWA (dossier www/).
// - Contenu (panneaux, séries, images) : extrait de ../Code_de_la_route_hors_ligne.html
// - Interface : fichiers de src/ (index.html, app.css, app.js)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC_HTML = path.resolve(ROOT, '..', 'Code_de_la_route_hors_ligne.html');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'www');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'icons'), { recursive: true });

let html = fs.readFileSync(SRC_HTML, 'utf8');

// 1. Données + images ----------------------------------------------------
const grab = (name) => {
  const m = html.match(new RegExp(`^const ${name}=(.*);$`, 'm'));
  if (!m) throw new Error(`Données ${name} introuvables dans le HTML source`);
  return JSON.parse(m[1]);
};
const B = grab('B'), SER = grab('SER');
const SIGNS = path.join(ROOT, 'signs', 'out');
// Images déjà converties, gardées d'une construction à l'autre (clé : image d'origine + réglages)
const CACHE = path.join(ROOT, 'node_modules', '.cache', 'code-route');
fs.mkdirSync(CACHE, { recursive: true });
const done = new Map();
let inBytes = 0, outBytes = 0, nSigns = 0;
async function save(dataUri, pipeline) {
  if (done.has(dataUri)) return done.get(dataUri);
  const buf = Buffer.from(dataUri.split(',')[1], 'base64');
  const name = 'img/' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '.webp';
  done.set(dataUri, name);
  const cached = path.join(CACHE, crypto.createHash('sha1').update(buf).update(String(pipeline)).update(sharp.versions.sharp || '').digest('hex') + '.webp');
  let webp;
  if (fs.existsSync(cached)) webp = fs.readFileSync(cached);
  else {
    webp = await pipeline(sharp(buf)).toBuffer();
    fs.writeFileSync(cached + '.tmp', webp); fs.renameSync(cached + '.tmp', cached);
  }
  fs.writeFileSync(path.join(OUT, name), webp);
  inBytes += buf.length; outBytes += webp.length;
  return name;
}
// Panneaux : version nette de signs/out si elle existe (npm run signs), sinon l'image d'origine
fs.mkdirSync(path.join(OUT, 'img', 'p'), { recursive: true });
await Promise.all(Object.values(B).flatMap((blk) => blk.x).map(async (it) => {
  const clean = path.join(SIGNS, it.k + '.webp');
  if (fs.existsSync(clean)) {
    it.i = 'img/p/' + it.k + '.webp'; fs.copyFileSync(clean, path.join(OUT, it.i)); nSigns++;
  } else it.i = await save(it.i, (x) => x.webp({ quality: 82 }));
}));
// Diapos d'examen : agrandies, débruitées, plus nettes et plus contrastées
await Promise.all(Object.values(SER).flat().map(async (q) => {
  q.q = await save(q.q, (x) => x.median(3).resize({ width: 960, kernel: 'lanczos3' })
    .linear(1.1, -10).sharpen({ sigma: 1.2, m1: 0.5, m2: 2 }).webp({ quality: 72 }));
}));
console.log(`Images : ${nSigns} panneaux nets, ${done.size} autres (${(inBytes / 1e6).toFixed(1)} Mo -> ${(outBytes / 1e6).toFixed(1)} Mo)`);
// Annotations des diapos (annotations/<série>.json : boîtes en dixièmes d'image -> pourcentages)
const ANNO = {};
const ADIR = path.join(ROOT, 'annotations');
if (fs.existsSync(ADIR)) for (const f of fs.readdirSync(ADIR).filter((f) => f.endsWith('.json'))) {
  const s = f.replace('.json', ''), raw = JSON.parse(fs.readFileSync(path.join(ADIR, f), 'utf8'));
  ANNO[s] = Object.fromEntries(Object.entries(raw).map(([i, v]) => [i, { m: v.m, c: v.c.map(([x0, y0, x1, y1, t]) => [x0 * 10, y0 * 10, (x1 - x0) * 10, (y1 - y0) * 10, t]) }]));
}
const credits = fs.existsSync(path.join(SIGNS, 'credits.json')) ? JSON.parse(fs.readFileSync(path.join(SIGNS, 'credits.json'), 'utf8')) : [];
fs.writeFileSync(path.join(OUT, 'data.js'),
  `window.B=${JSON.stringify(B)};\nwindow.SER=${JSON.stringify(SER)};\nwindow.CREDITS=${JSON.stringify(credits)};\nwindow.ANNO=${JSON.stringify(ANNO)};\n`);
console.log(`data.js : ${Object.keys(B).length} thèmes, ${Object.keys(SER).length} séries, ${credits.length} crédits, ${Object.keys(ANNO).length} série(s) annotée(s)`);

// 3. Interface ----------------------------------------------------------
for (const f of fs.readdirSync(SRC)) fs.copyFileSync(path.join(SRC, f), path.join(OUT, f));
// Client Supabase (comptes, résultats envoyés au moniteur)
fs.copyFileSync(path.join(ROOT, 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js'), path.join(OUT, 'supabase.js'));

// 4. Icônes ------------------------------------------------------------
const iconSvg = (pad) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" fill="#1f3fae"/>
<g transform="translate(256 256) scale(${pad}) translate(-256 -256)">
<polygon points="256,70 450,410 62,410" fill="#fff" stroke="#d62828" stroke-width="42" stroke-linejoin="round"/>
<text x="256" y="372" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="190" fill="#1d2433">P</text>
</g></svg>`);
for (const [f, s, pad] of [['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['maskable-512.png', 512, 0.72]]) {
  await sharp(iconSvg(pad)).resize(s, s).png().toFile(path.join(OUT, 'icons', f));
}
fs.mkdirSync(path.join(ROOT, 'assets'), { recursive: true });
await sharp(iconSvg(1)).resize(1024, 1024).png().toFile(path.join(ROOT, 'assets', 'icon-only.png'));
await sharp(iconSvg(0.6)).resize(1024, 1024).png().toFile(path.join(ROOT, 'assets', 'icon-foreground.png'));
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#1f3fae' } }).png().toFile(path.join(ROOT, 'assets', 'icon-background.png'));

// 5. Manifest ----------------------------------------------------------
fs.writeFileSync(path.join(OUT, 'manifest.webmanifest'), JSON.stringify({
  name: 'Code de la route – Panneaux et séries',
  short_name: 'Code route',
  description: "Apprendre les panneaux et s'entraîner aux séries d'examen, même sans internet.",
  lang: 'fr', start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
  background_color: '#f4f6fb', theme_color: '#1f3fae',
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2));

// 6. Service worker : tout est mis en cache à l'installation ------------
const files = ['./', ...fs.readdirSync(OUT).filter((f) => fs.statSync(path.join(OUT, f)).isFile()),
  ...fs.readdirSync(path.join(OUT, 'icons')).map((f) => 'icons/' + f),
  ...[...done.values()], ...fs.readdirSync(path.join(OUT, 'img', 'p')).map((f) => 'img/p/' + f)];
const hash = crypto.createHash('sha1');
for (const f of files.slice(1)) hash.update(fs.readFileSync(path.join(OUT, f)));
const version = hash.digest('hex').slice(0, 10);
fs.writeFileSync(path.join(OUT, 'sw.js'), `const CACHE='code-route-${version}';
const FILES=${JSON.stringify(files)};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
 e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).catch(()=>caches.match('index.html'))))});
`);
console.log(`sw.js : ${files.length} fichiers en cache (version ${version})`);
