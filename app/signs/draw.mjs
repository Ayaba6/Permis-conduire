// Panneaux redessinés à l'identique des panneaux locaux (SVG maison).
const RED = '#e3051b', BLUE = '#1f4fa3', INK = '#1a1a1a', F = 'Arial, Helvetica, sans-serif';
const txt = (x, y, s, size, o = {}) =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-family="${F}" font-weight="${o.w || 700}" font-size="${size}" fill="${o.fill || INK}"${o.italic ? ' font-style="italic"' : ''}${o.ls ? ` letter-spacing="${o.ls}"` : ''}>${esc(s)}</text>`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
// taille de police pour que la ligne la plus longue tienne dans `width`
const fit = (lines, width, max) => Math.min(max, ...lines.map((l) => width / (l.length * 0.7)));

const ring = (fill = '#fff') => `<circle cx="200" cy="200" r="196" fill="#fff" stroke="#999" stroke-width="2"/><circle cx="200" cy="200" r="172" fill="${fill}" stroke="${RED}" stroke-width="40"/>`;

function textBlock(lines, cx, cy, width, max, o) {
  const s = fit(lines, width, max), lh = s * 1.08, y0 = cy - (lines.length - 1) * lh / 2 + s * 0.36;
  return lines.map((l, i) => txt(cx, y0 + i * lh, l, s, o)).join('');
}

export const draw = {
  cedez: () => svg(400, 350, `<polygon points="8,10 392,10 200,342" fill="${RED}" stroke="#999" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="62,42 338,42 200,281" fill="#fff"/>`),

  rondTexte: ({ lines, fin }) => svg(400, 400, fin
    ? `<circle cx="200" cy="200" r="194" fill="#fff" stroke="${INK}" stroke-width="10"/>${textBlock(lines, 200, 200, 300, 64)}`
    : `${ring()}${textBlock(lines, 200, 200, 250, 70)}`),

  vitesse: ({ text }) => svg(400, 400, `${ring()}${txt(200, 262, text, 190)}`),

  gabarit: ({ text, dir }) => svg(400, 400, `${ring()}${dir === 'h'
    ? `<polygon points="28,200 70,170 70,230" fill="${INK}"/><polygon points="372,200 330,170 330,230" fill="${INK}"/>`
    : `<polygon points="200,28 170,70 230,70" fill="${INK}"/><polygon points="200,372 170,330 230,330" fill="${INK}"/>`}
    ${txt(200, 200 + fit([text], 230, 120) * 0.36, text, fit([text], 230, 120))}`),

  halte: ({ text }) => svg(400, 400, `${ring()}${txt(200, 150, 'HALTE', 56)}
    <rect x="62" y="180" width="276" height="40" rx="20" fill="${INK}"/>${txt(200, 278, text, fit([text], 230, 52))}`),

  fleche: ({ dir }) => {
    const head = (x, y, a) => `<polygon points="0,-70 58,0 22,0 22,0 -22,0 -58,0" transform="translate(${x} ${y}) rotate(${a})" fill="#fff"/>`;
    let p = '';
    if (dir === 'up') p = `<rect x="178" y="150" width="44" height="190" fill="#fff"/>${head(200, 150, 0)}`;
    if (dir === 'turnleft') p = `<path d="M240 340 V230 a60 60 0 0 0 -60 -60 H150" fill="none" stroke="#fff" stroke-width="44"/>${head(150, 170, -90)}`;
    if (dir === 'upright') p = `<rect x="150" y="150" width="44" height="190" fill="#fff"/>${head(172, 150, 0)}
      <path d="M172 290 V265 a45 45 0 0 1 45 -45 H262" fill="none" stroke="#fff" stroke-width="40"/>${head(262, 220, 90)}`;
    return svg(400, 400, `<circle cx="200" cy="200" r="196" fill="${BLUE}" stroke="#fff" stroke-width="6"/><circle cx="200" cy="200" r="199" fill="none" stroke="#999" stroke-width="2"/>${p}`);
  },

  bleuTexte: ({ lines, size }) => svg(400, 400, `<circle cx="200" cy="200" r="196" fill="${BLUE}" stroke="#fff" stroke-width="8"/><circle cx="200" cy="200" r="199" fill="none" stroke="#999" stroke-width="2"/>
    ${textBlock(lines, 200, 200, 280, size || 64, { fill: '#fff' })}`),

  carreBleu: ({ text, size }) => svg(400, 400, `<rect x="4" y="4" width="392" height="392" rx="30" fill="${BLUE}" stroke="#999" stroke-width="2"/>
    <rect x="22" y="22" width="356" height="356" rx="18" fill="none" stroke="#fff" stroke-width="10"/>
    ${txt(200, 200 + fit([text], 280, size || 110) * 0.36, text, fit([text], 280, size || 110), { fill: '#fff' })}`),

  plaque: ({ text, bg, fg, border, italic }) => svg(600, 170, `<rect x="4" y="4" width="592" height="162" rx="16" fill="${bg}" stroke="${border || INK}" stroke-width="8"/>
    ${txt(300, 85 + fit([text], 520, 84) * 0.36, text, fit([text], 520, 84), { fill: fg, italic })}`),

  agglo: ({ text, fin }) => svg(640, 200, `<rect x="6" y="40" width="628" height="154" rx="18" fill="#fff" stroke="${RED}" stroke-width="12"/>
    <rect x="270" y="8" width="100" height="44" rx="8" fill="${RED}"/>${txt(320, 40, 'N°1', 30, { fill: '#fff' })}
    ${txt(320, 117 + fit([text], 560, 80) * 0.36, text, fit([text], 560, 80))}
    ${fin ? `<line x1="40" y1="180" x2="600" y2="60" stroke="${RED}" stroke-width="16" stroke-linecap="round"/>` : ''}`),

  direction: ({ lines, bg, fg }) => svg(560, 280, `<rect x="5" y="5" width="550" height="270" rx="22" fill="${bg}" stroke="${bg === '#fff' ? INK : '#fff'}" stroke-width="8"/>
    ${lines.map((l, i) => `<text x="40" y="${115 + i * 95}" font-family="${F}" font-weight="700" font-size="58" fill="${fg}">${esc(l)}</text>`).join('')}
    <g transform="translate(482 120) rotate(45) scale(.8)"><rect x="-12" y="-10" width="24" height="90" fill="${fg}"/><polygon points="0,-55 38,0 -38,0" fill="${fg}"/></g>`),

  route: ({ a, b, bg, fg }) => svg(440, 170, `<rect x="6" y="6" width="428" height="158" rx="18" fill="${bg}" stroke="${bg === '#fff' ? BLUE : '#333'}" stroke-width="12"/>
    ${txt(120, 120, a, 110, { fill: fg })}${txt(320, 120, b, 110, { fill: fg })}`),
};

// Panonceau placé sous le panneau
export function panonceau({ text, icon, bg }) {
  if (text) {
    const s = fit([text], 430, 64);
    return svg(480, 110, `<rect x="5" y="5" width="470" height="100" rx="14" fill="${bg || '#fff'}" stroke="${INK}" stroke-width="7"/>${txt(240, 55 + s * 0.36, text, s)}`);
  }
  const arrow = (y, a) => `<g transform="translate(0 ${y}) rotate(${a})"><rect x="-9" y="-6" width="18" height="40" fill="${INK}"/><polygon points="0,-34 24,-4 -24,-4" fill="${INK}"/></g>`;
  const icons = {
    inter: `<rect x="-11" y="-42" width="22" height="84" fill="${INK}"/><rect x="-40" y="-6" width="80" height="12" fill="${INK}"/>`,
    up: arrow(8, 0),
    down: arrow(-8, 180),
    updown: `${arrow(-14, 0)}${arrow(14, 180)}`,
  };
  return svg(220, 130, `<rect x="5" y="5" width="210" height="120" rx="14" fill="#fff" stroke="${INK}" stroke-width="7"/><g transform="translate(110 65)">${icons[icon]}</g>`);
}

// Bandeau rouge « DANGER »
export const band = (text) => svg(480, 110, `<rect x="5" y="5" width="470" height="100" rx="14" fill="${RED}" stroke="#999" stroke-width="2"/>${txt(240, 77, text, 66, { fill: '#fff' })}`);
