// Construit la PWA (dossier www/) à partir du fichier HTML hors ligne d'origine.
// - extrait les images base64 en fichiers WebP compressés
// - rend le plan de 21 jours relatif au premier lancement
// - ajoute manifest, service worker et icônes
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.resolve(ROOT, '..', 'Code_de_la_route_hors_ligne.html');
const OUT = path.join(ROOT, 'www');
const IMG = path.join(OUT, 'img');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(IMG, { recursive: true });
fs.mkdirSync(path.join(OUT, 'icons'), { recursive: true });

let html = fs.readFileSync(SRC, 'utf8');

// 1. Images -------------------------------------------------------------
const re = /data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/g;
const found = [...html.matchAll(re)];
const map = new Map();
let n = 0, inBytes = 0, outBytes = 0;
await Promise.all(found.map(async (m) => {
  if (map.has(m[0])) return;
  const buf = Buffer.from(m[1], 'base64');
  const name = 'img/' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '.webp';
  map.set(m[0], name);
  const webp = await sharp(buf).webp({ quality: 72 }).toBuffer();
  fs.writeFileSync(path.join(OUT, name), webp);
  n++; inBytes += buf.length; outBytes += webp.length;
}));
html = html.replace(re, (s) => map.get(s));
console.log(`${n} images : ${(inBytes / 1e6).toFixed(1)} Mo -> ${(outBytes / 1e6).toFixed(1)} Mo`);

// 2. Patches de l'application ------------------------------------------
function patch(from, to) {
  if (!html.includes(from)) throw new Error('Motif introuvable : ' + from.slice(0, 60));
  html = html.replace(from, to);
}

// Date de départ = premier lancement (modifiable dans l'onglet Routine)
patch('const START=new Date(2026,10,21),',
  `const START=(()=>{const K='plan-panneaux-start';let v=null;try{v=localStorage.getItem(K)}catch(e){}
 if(!v){const d=new Date();v=d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();try{localStorage.setItem(K,v)}catch(e){}}
 const [y,m,j]=v.split('-').map(Number);return new Date(y,m-1,j)})(),`);

patch('<p>25 min par jour (45 min avec une série de diapos) · du 21 novembre au 11 décembre 2026</p>',
  '<p>25 min par jour (45 min avec une série de diapos) · <span id="range"></span></p>');

// Affichage de la période + bouton pour recommencer le plan aujourd'hui
patch('renderCal();\n</script>',
  `(function(){const a=dt(0),b=dt(20);$('range').textContent='du '+dstr(a)+' au '+dstr(b);})();
document.getElementById('routine').insertAdjacentHTML('beforeend',
 '<h2>Mon plan</h2><div class="card"><div class="note">Ton plan de 21 jours a commencé le '+dstr(START)+'. Tu peux le redémarrer à partir d\\'aujourd\\'hui (tes jours cochés seront effacés, tes erreurs et scores de séries sont gardés).</div><button class="btn r" id="restart">Recommencer le plan aujourd\\'hui</button></div>');
$('restart').onclick=()=>{if(!confirm('Recommencer le plan de 21 jours à partir d\\'aujourd\\'hui ?'))return;
 try{localStorage.removeItem('plan-panneaux-start')}catch(e){}S.done={};save();location.reload();};
renderCal();
if('serviceWorker' in navigator&&location.protocol!=='file:'){window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js'))}
</script>`);

// Titre, manifest, icônes, couleur de thème
patch('<title>Plan de mémorisation – Code de la route</title>',
  `<title>Code de la route</title>
<meta name="theme-color" content="#1f3fae">
<meta name="description" content="Apprendre les panneaux et s'entraîner aux séries d'examen du code de la route, même sans internet.">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/icon-192.png">
<link rel="apple-touch-icon" href="icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">`);

// Respecter l'encoche des téléphones
patch('<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
patch('.wrap{max-width:760px;margin:0 auto;padding:18px 14px 70px}',
  '.wrap{max-width:760px;margin:0 auto;padding:calc(18px + env(safe-area-inset-top)) 14px calc(70px + env(safe-area-inset-bottom))}');

fs.writeFileSync(path.join(OUT, 'index.html'), html);
console.log(`index.html : ${(Buffer.byteLength(html) / 1e3).toFixed(0)} ko`);

// 3. Icônes ------------------------------------------------------------
const iconSvg = (pad) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" fill="#1f3fae"/>
<g transform="translate(256 256) scale(${pad}) translate(-256 -256)">
<polygon points="256,70 450,410 62,410" fill="#fff" stroke="#d62828" stroke-width="42" stroke-linejoin="round"/>
<text x="256" y="372" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="190" fill="#1d2433">P</text>
</g></svg>`);
const icons = [
  ['icon-192.png', 192, 1], ['icon-512.png', 512, 1],
  ['maskable-512.png', 512, 0.72],
];
for (const [f, s, pad] of icons) {
  await sharp(iconSvg(pad)).resize(s, s).png().toFile(path.join(OUT, 'icons', f));
}
// Source pour les icônes Android (Capacitor assets)
fs.mkdirSync(path.join(ROOT, 'assets'), { recursive: true });
await sharp(iconSvg(1)).resize(1024, 1024).png().toFile(path.join(ROOT, 'assets', 'icon-only.png'));
await sharp(iconSvg(0.6)).resize(1024, 1024).png().toFile(path.join(ROOT, 'assets', 'icon-foreground.png'));
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#1f3fae' } }).png().toFile(path.join(ROOT, 'assets', 'icon-background.png'));

// 4. Manifest ----------------------------------------------------------
fs.writeFileSync(path.join(OUT, 'manifest.webmanifest'), JSON.stringify({
  name: 'Code de la route – Panneaux et séries',
  short_name: 'Code route',
  description: "Apprendre les panneaux et s'entraîner aux séries d'examen, même sans internet.",
  lang: 'fr',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#f5f6fa',
  theme_color: '#1f3fae',
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2));

// 5. Service worker : tout est mis en cache à l'installation ------------
const files = ['./', 'index.html', 'manifest.webmanifest',
  ...fs.readdirSync(path.join(OUT, 'icons')).map((f) => 'icons/' + f),
  ...[...map.values()].filter((v, i, a) => a.indexOf(v) === i)];
const version = crypto.createHash('sha1').update(html + files.join()).digest('hex').slice(0, 10);
fs.writeFileSync(path.join(OUT, 'sw.js'), `const CACHE='code-route-${version}';
const FILES=${JSON.stringify(files)};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
 e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).catch(()=>caches.match('index.html'))))});
`);
console.log(`sw.js : ${files.length} fichiers en cache (version ${version})`);
