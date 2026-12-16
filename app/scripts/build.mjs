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

// 1. Images -------------------------------------------------------------
const re = /data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/g;
const map = new Map();
let inBytes = 0, outBytes = 0;
await Promise.all([...html.matchAll(re)].map(async (m) => {
  if (map.has(m[0])) return;
  const buf = Buffer.from(m[1], 'base64');
  const name = 'img/' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '.webp';
  map.set(m[0], name);
  const webp = await sharp(buf).webp({ quality: 72 }).toBuffer();
  fs.writeFileSync(path.join(OUT, name), webp);
  inBytes += buf.length; outBytes += webp.length;
}));
html = html.replace(re, (s) => map.get(s));
console.log(`${map.size} images : ${(inBytes / 1e6).toFixed(1)} Mo -> ${(outBytes / 1e6).toFixed(1)} Mo`);

// 2. Données ------------------------------------------------------------
const grab = (name) => {
  const m = html.match(new RegExp(`^const ${name}=(.*);$`, 'm'));
  if (!m) throw new Error(`Données ${name} introuvables dans le HTML source`);
  return JSON.parse(m[1]);
};
const B = grab('B'), SER = grab('SER');
fs.writeFileSync(path.join(OUT, 'data.js'),
  `window.B=${JSON.stringify(B)};\nwindow.SER=${JSON.stringify(SER)};\n`);
console.log(`data.js : ${Object.keys(B).length} thèmes, ${Object.keys(SER).length} séries`);

// 3. Interface ----------------------------------------------------------
for (const f of fs.readdirSync(SRC)) fs.copyFileSync(path.join(SRC, f), path.join(OUT, f));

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
  ...map.values()];
const hash = crypto.createHash('sha1');
for (const f of files.slice(1)) hash.update(fs.readFileSync(path.join(OUT, f)));
const version = hash.digest('hex').slice(0, 10);
fs.writeFileSync(path.join(OUT, 'sw.js'), `const CACHE='code-route-${version}';
const FILES=${JSON.stringify(files)};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
 e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).catch(()=>caches.match('index.html'))))});
`);
console.log(`sw.js : ${files.length} fichiers en cache (version ${version})`);
