// Génère les images nettes des panneaux dans signs/out/<clé>.webp (à lancer en local : npm run signs).
// Les fichiers générés sont commités : le build (et Vercel) les utilise tels quels.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { draw, panonceau, band } from '../signs/draw.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIR = path.join(ROOT, 'signs');
const OUT = path.join(DIR, 'out');
const ORDER = ['prio', 'int1', 'int2', 'dan1', 'dan2', 'stat', 'obl', 'ind', 'pn'];
const SIZE = 480; // côté max de l'image finale (px)

const html = fs.readFileSync(path.resolve(ROOT, '..', 'Code_de_la_route_hors_ligne.html'), 'utf8');
const B = JSON.parse(html.match(/^const B=(.*);$/m)[1]);
const items = ORDER.flatMap((b) => B[b].x);
const map = JSON.parse(fs.readFileSync(path.join(DIR, 'map.json'), 'utf8'));
const meta = JSON.parse(fs.readFileSync(path.join(DIR, 'official', 'meta.json'), 'utf8'));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const png = (input, w, h) => sharp(input, { density: 300 }).resize(w, h, { fit: 'inside' }).png().toBuffer();

// Empile verticalement des images PNG centrées (fond transparent)
async function stack(parts, gap = 12) {
  const metas = await Promise.all(parts.map((p) => sharp(p).metadata()));
  const W = Math.max(...metas.map((m) => m.width));
  const H = metas.reduce((a, m) => a + m.height, 0) + gap * (parts.length - 1);
  let y = 0;
  const comps = parts.map((p, i) => { const c = { input: p, left: Math.round((W - metas[i].width) / 2), top: y }; y += metas[i].height + gap; return c; });
  return sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comps).png().toBuffer();
}

// Nettoie une photo de panneau : isole le panneau central, fond blanc, couleurs ravivées
async function clean(dataUri) {
  const src = Buffer.from(dataUri.split(',')[1], 'base64');
  const { data, info } = await sharp(src).resize({ width: 480, kernel: 'lanczos3' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info, n = w * h;
  const ink = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0, lum = (r + g + b) / 765;
    ink[i] = sat > 0.28 || lum < 0.5 ? 1 : 0;
  }
  // composantes connexes (4-voisins) après dilatation légère
  const dil = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!ink[y * w + x]) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < h && xx >= 0 && xx < w) dil[yy * w + xx] = 1;
    }
  }
  const lab = new Int32Array(n).fill(-1); const comps = [];
  for (let s = 0; s < n; s++) {
    if (!dil[s] || lab[s] >= 0) continue;
    const id = comps.length; let cnt = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, dist = 1e9; const st = [s]; lab[s] = id;
    while (st.length) {
      const p = st.pop(), x = p % w, y = (p / w) | 0; cnt++;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      dist = Math.min(dist, Math.hypot(x - w / 2, y - h / 2));
      for (const q of [p - 1, p + 1, p - w, p + w]) if (q >= 0 && q < n && dil[q] && lab[q] < 0 && Math.abs((q % w) - x) <= 1) { lab[q] = id; st.push(q); }
    }
    comps.push({ id, cnt, x0, y0, x1, y1, dist });
  }
  const area = (c) => (c.x1 - c.x0) * (c.y1 - c.y0);
  const main = comps.filter((c) => c.x0 < w / 2 && c.x1 > w / 2 && c.y0 < h / 2 && c.y1 > h / 2 && c.cnt > 200).sort((a, b) => area(b) - area(a))[0] || comps.sort((a, b) => b.cnt - a.cnt)[0];
  // remplissage des trous à l'intérieur de la composante principale (le blanc du panneau)
  const inside = new Uint8Array(n);
  const outside = new Uint8Array(n); const st = [];
  for (let x = 0; x < w; x++) { st.push(x, (h - 1) * w + x); } for (let y = 0; y < h; y++) { st.push(y * w, y * w + w - 1); }
  while (st.length) {
    const p = st.pop(); if (outside[p] || lab[p] === main.id) continue; outside[p] = 1;
    const x = p % w; for (const q of [p - 1, p + 1, p - w, p + w]) if (q >= 0 && q < n && !outside[q] && Math.abs((q % w) - x) <= 1) st.push(q);
  }
  for (let i = 0; i < n; i++) inside[i] = outside[i] ? 0 : 1;
  const outBuf = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    let r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0, lum = (r + g + b) / 765;
    if (sat < 0.22 && lum > 0.62) { r = g = b = 255; } // papier -> blanc
    outBuf[i * 4] = r; outBuf[i * 4 + 1] = g; outBuf[i * 4 + 2] = b; outBuf[i * 4 + 3] = inside[i] ? 255 : 0;
  }
  const pad = 4, left = Math.max(0, main.x0 - pad), top = Math.max(0, main.y0 - pad);
  return sharp(outBuf, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left, top, width: Math.min(w - left, main.x1 - main.x0 + 2 * pad), height: Math.min(h - top, main.y1 - main.y0 + 2 * pad) })
    .modulate({ saturation: 1.25 }).linear(1.12, -14).sharpen({ sigma: 0.8 })
    .png().toBuffer();
}

const used = new Set(); const report = { official: 0, drawn: 0, kept: 0 };
for (const [idx, spec0] of Object.entries(map)) {
  if (idx.startsWith('_')) continue;
  const it = items[+idx]; let spec = spec0;
  if (spec.src && !fs.existsSync(path.join(DIR, 'official', spec.src + '.svg'))) {
    if (spec.fallback === 'keep') spec = { keep: true }; else throw new Error(`SVG manquant : ${spec.src}`);
  }
  let parts = [];
  if (spec.keep) { parts.push(await clean(it.i)); report.kept++; }
  else {
    const svg = spec.src ? fs.readFileSync(path.join(DIR, 'official', spec.src + '.svg')) : Buffer.from(draw[spec.draw](spec));
    if (spec.src) { used.add(spec.src); report.official++; } else report.drawn++;
    const wide = spec.draw && ['plaque', 'agglo', 'direction', 'route'].includes(spec.draw);
    parts.push(await png(svg, wide ? SIZE : 400, 400));
    if (spec.band) parts.push(await png(Buffer.from(band(spec.band)), 300, 80));
    if (spec.pan) parts.push(await png(Buffer.from(panonceau(spec.pan)), spec.pan.text ? 330 : 150, 90));
  }
  const img = parts.length > 1 ? await stack(parts) : parts[0];
  await sharp(img).resize(SIZE, SIZE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 90, alphaQuality: 90 }).toFile(path.join(OUT, it.k + '.webp'));
}

// Crédits des panneaux officiels utilisés (licences CC BY-SA : attribution obligatoire)
const strip = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const credits = [...used].sort().map((c) => ({ code: c.replace(/_/g, ' '), author: strip(meta[c]?.artist) || 'Wikimedia Commons', license: meta[c]?.license || '', url: meta[c]?.page || '' }));
fs.writeFileSync(path.join(OUT, 'credits.json'), JSON.stringify(credits, null, 1));
console.log(`Panneaux : ${report.official} officiels, ${report.drawn} redessinés, ${report.kept} nettoyés -> signs/out/`);
