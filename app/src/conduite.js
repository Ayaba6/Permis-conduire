'use strict';
/* =====================================================================
   Créneau et conduite. Chaque leçon : 1. Regarde (film) · 2. Avec aide ·
   3. Tout seul · 4. Questions. Chargé avant app.js.
   1re partie : calculs sans affichage (testés par scripts/test-conduite.mjs)
   ===================================================================== */

/* ---------------- Voiture : modèle « bicyclette », en centimètres ----------------
   Pose = milieu de l'essieu arrière (x, y) et cap t en degrés (0 = vers le haut, 90 = vers la droite).
   Braquage positif = à droite. Distance négative = marche arrière. */
const CAR = {emp: 250, ar: 70, av: 80, l: 170, max: 38};
const RAD = Math.PI / 180;
const RAY = CAR.emp / Math.tan(CAR.max * RAD);
const arc = deg => RAY * deg * RAD;                     // distance pour tourner de « deg » à fond
function avance(p, br, ds) {
  const t = p.t * RAD;
  return {x: p.x + ds * Math.sin(t), y: p.y - ds * Math.cos(t), t: p.t + ds * Math.tan(br * RAD) / CAR.emp / RAD};
}
function rectangle(p, av, ar, w) {
  const t = p.t * RAD, f = [Math.sin(t), -Math.cos(t)], r = [Math.cos(t), Math.sin(t)];
  return [[av, -w], [av, w], [-ar, w], [-ar, -w]].map(([a, b]) => [p.x + f[0] * a + r[0] * b, p.y + f[1] * a + r[1] * b]);
}
const coins = p => rectangle(p, CAR.emp + CAR.av, CAR.ar, CAR.l / 2);
const TAILLE = {auto: [400, 170], moto: [200, 70], camion: [600, 230], pieton: [60, 60]};
const coinsActeur = (p, k) => rectangle(p, TAILLE[k][0] / 2, TAILLE[k][0] / 2, TAILLE[k][1] / 2);
const boite = o => [[o.x, o.y], [o.x + o.w, o.y], [o.x + o.w, o.y + o.h], [o.x, o.y + o.h]];
function ecart(a, b) { // > 0 : espace libre ; < 0 : contact
  let best = -Infinity;
  for (const P of [a, b]) for (let i = 0; i < 4; i++) {
    const q = P[(i + 1) % 4], ex = q[0] - P[i][0], ey = q[1] - P[i][1], n = Math.hypot(ex, ey);
    const pr = Q => Q.map(c => (c[0] * -ey + c[1] * ex) / n), A = pr(a), B = pr(b);
    best = Math.max(best, Math.min(...A) - Math.max(...B), Math.min(...B) - Math.max(...A));
  }
  return best;
}
const touche = (p, sc) => sc.obs.some(o => ecart(coins(p), boite(o)) < 0);
function gare(p, sc) { // voiture entière dans la zone verte et bien droite
  const z = sc.zone, d = Math.abs((((p.t - z.t) % 360) + 540) % 360 - 180);
  return d <= 6 && coins(p).every(c => c[0] >= z.x && c[0] <= z.x + z.w && c[1] >= z.y && c[1] <= z.y + z.h);
}
function chemin(de, W) { // courbe douce passant par les points W, le cap suit la courbe
  const t = de.t * RAD, P = [[de.x - 200 * Math.sin(t), de.y + 200 * Math.cos(t)], [de.x, de.y], ...W];
  const z = P[P.length - 1], y = P[P.length - 2]; P.push([2 * z[0] - y[0], 2 * z[1] - y[1]]);
  const brut = [];
  for (let i = 1; i < P.length - 2; i++) for (let j = 0; j < 40; j++) {
    const u = j / 40, [a, b, c, d] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    brut.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u * u * u)));
  }
  brut.push(z.slice());
  const L = [0]; for (let i = 1; i < brut.length; i++) L.push(L[i - 1] + Math.hypot(brut[i][0] - brut[i - 1][0], brut[i][1] - brut[i - 1][1]));
  const out = [], tot = L[L.length - 1]; let k = 0, cap = de.t;
  for (let i = 0; i <= 90; i++) { // points régulièrement espacés = vitesse constante
    const s = tot * i / 90; while (k < L.length - 2 && L[k + 1] < s) k++;
    const u = (s - L[k]) / (L[k + 1] - L[k] || 1), dx = brut[k + 1][0] - brut[k][0], dy = brut[k + 1][1] - brut[k][1];
    if (dx || dy) { const c = Math.atan2(dx, -dy) / RAD; cap += ((c - cap) % 360 + 540) % 360 - 180; }
    out.push({x: brut[k][0] + dx * u, y: brut[k][1] + dy * u, t: i ? cap : de.t});
  }
  const b = out.map(o => o.t); // cap adouci : pas d'à-coup au départ
  for (let r = 0; r < 3; r++) { const c = b.slice(); for (let i = 1; i <= 90; i++) { let z = 0, m = 0; const h = Math.min(8, i, 90 - i); for (let j = i - h; j <= i + h; j++) { z += c[j]; m++; } b[i] = z / m; } b[0] = de.t; }
  out.forEach((o, i) => { o.t = b[i]; }); out.long = tot; return out;
}
/* Film = suite d'étapes. Par étape : s braquage, d distance, w points de passage de ta voiture,
   a trajets des autres {id: [[x,y],…]}, o regard, cl clignotant, ms durée, c état de la cabine. */
function monter(sc) {
  if (sc.film) return sc.film;
  let p = sc.dep, br = 0; const act = {}; (sc.act || []).forEach(a => { act[a.id] = {x: a.x, y: a.y, t: a.t}; });
  let cab = Object.assign({}, sc.cab);
  sc.film = sc.etapes.map(e => {
    const st = {e, br0: br, br: e.s === undefined ? br : e.s, pts: [p], act: {}, c0: cab, c1: Object.assign({}, cab, e.c)};
    if (e.d) { const n = Math.ceil(Math.abs(e.d) / 4); for (let i = 0, q = p; i < n; i++) { q = avance(q, e.s, e.d / n); st.pts.push(q); if (sc.faux && touche(q, sc)) { st.choc = true; break; } } }
    else if (e.w) st.pts = chemin(p, e.w);
    for (const id in act) { st.act[id] = e.a && e.a[id] ? chemin(act[id], e.a[id]) : [act[id]]; const l = st.act[id]; act[id] = l[l.length - 1]; }
    st.tv = st.br === br ? 0 : 700;
    st.tm = e.ms || (e.d ? Math.abs(e.d) / 130 * 1000 : e.w || e.a ? 2600 : e.c ? 1300 : 0);
    p = st.pts[st.pts.length - 1]; br = st.br; cab = st.c1; return st;
  });
  const ch = sc.film.findIndex(s => s.choc); if (ch >= 0) sc.film.length = ch + 1;
  return sc.film;
}
const au = (l, u) => l[Math.round(u * (l.length - 1))];
function etat(sc, k, u) { // positions à la fraction u de l'étape k
  const f = monter(sc)[k], act = {}; for (const id in f.act) act[id] = au(f.act[id], u);
  const c = {}; for (const i in f.c1) c[i] = f.c0[i] + (f.c1[i] - f.c0[i]) * u;
  return {p: au(f.pts, u), act, c};
}

/* Embrayage : u = pédale relâchée (0 = à fond, 1 = lâchée). Le moteur entraîne les roues à partir de 0,4. */
const PATINE = [.4, .62];
function moteur(m, dt) { // m : {u, gaz, fm frein à main, fr frein, pente, tr/min rpm, v, x, cale}
  if (m.cale) { m.v = m.fm || m.fr || !m.pente ? 0 : m.v - .25 * dt; m.x += m.v * 220 * dt; return m; }
  const g = Math.max(0, Math.min(1, (m.u - PATINE[0]) / .5)), glisse = Math.max(0, 1 - Math.max(0, m.v));
  m.rpm += ((800 + m.gaz * 2600 - m.rpm) * 3 - g * glisse * 5200) * dt;
  if (m.rpm < 420) { m.cale = true; m.rpm = 0; return m; }
  if (m.fm || m.fr) m.v = 0;
  else m.v = Math.min(1.6, m.v + (g * m.rpm / 1250 * (1.3 - Math.min(1.3, Math.max(0, m.v) * .8)) - (m.pente ? .22 : 0) - (g ? 0 : m.v > 0 ? .1 : 0)) * dt);
  if (!m.pente && m.v < 0) m.v = 0;
  m.x += m.v * 220 * dt; return m;
}

/* ---------------- Manœuvres ---------------- */
const M = CAR.max;
const RUE_CR = {
  vb: [0, 110, 1500, 650], dep: {x: 1070, y: 365, t: 90}, zone: {x: 385, y: 495, w: 615, h: 205, t: 90},
  obs: [{x: 1000, y: 515, w: 400, h: 170, k: 'auto'}, {x: -20, y: 515, w: 400, h: 170, k: 'auto'}, {x: -100, y: 702, w: 1700, h: 60, k: 'trottoir'}, {x: -100, y: 60, w: 1700, h: 40, k: 'mur'}, {x: -160, y: 60, w: 60, h: 700, k: 'mur'}, {x: 1600, y: 60, w: 60, h: 700, k: 'mur'}],
};
const PLACE_BA = {
  vb: [0, 120, 1500, 960], dep: {x: 675 + RAY, y: 400, t: 90}, zone: {x: 550, y: 560, w: 250, h: 500, t: 0},
  obs: [{x: 340, y: 610, w: 170, h: 400, k: 'auto'}, {x: 840, y: 610, w: 170, h: 400, k: 'auto'}, {x: 1090, y: 610, w: 170, h: 400, k: 'auto'}, {x: -100, y: 1062, w: 1700, h: 40, k: 'trottoir'}, {x: -100, y: 90, w: 1700, h: 40, k: 'mur'}, {x: -160, y: 90, w: 60, h: 1000, k: 'mur'}, {x: 1600, y: 90, w: 60, h: 1000, k: 'mur'}],
  lignes: [[300, 560, 300, 1060], [550, 560, 550, 1060], [800, 560, 800, 1060], [1050, 560, 1050, 1060], [1300, 560, 1300, 1060]],
};
const COULOIR = {
  vb: [0, 0, 1500, 560], dep: {x: 1050, y: 280, t: 90}, zone: {x: 60, y: 140, w: 670, h: 280, t: 90}, plots: 1,
  obs: [{x: -60, y: 100, w: 1620, h: 20, k: 'mur'}, {x: -60, y: 440, w: 1620, h: 20, k: 'mur'}, {x: -60, y: 100, w: 70, h: 360, k: 'mur'}, {x: 1560, y: 0, w: 40, h: 560, k: 'mur'}],
};
const CROIX = {vb: [0, 0, 1500, 1400], sol: 1, rues: [[400, 0, 700, 1400], [0, 250, 1500, 700]], obs: [],
  lignes: [[750, 0, 750, 130, 1], [750, 1070, 750, 1400, 1], [0, 600, 280, 600, 1], [1220, 600, 1500, 600, 1]],
  passages: [[1130, 260, 80, 680], [410, 960, 680, 80]]};
const SCENES = {
  marche: Object.assign({}, COULOIR, {etapes: [
    {d: 0, s: 0, o: ['rg', 'rd', 'ar'], t: 'Regarde partout', x: 'Les deux rétros, puis la lunette arrière. Passe la marche arrière.'},
    {s: 0, d: -350, o: ['ar'], t: 'Recule très lentement', x: 'Volant droit. Regarde loin derrière toi.'},
    {s: 10, d: -120, o: ['ar'], t: 'Corrige un peu', x: 'Tourne un tout petit peu du côté où tu veux envoyer l\'arrière.'},
    {s: -10, d: -120, o: ['ar'], t: 'Remets-toi parallèle', x: 'Tourne d\'autant dans l\'autre sens.'},
    {s: 0, d: -110, o: ['ar'], t: 'Roues droites, puis stop', x: 'Embrayage, frein, point mort, frein à main.'}]}),
  marcheKo: Object.assign({}, COULOIR, {faux: 1, etapes: [
    {s: 0, d: -250, o: ['ar'], t: 'Il recule droit…', x: 'Au début, tout va bien.'},
    {s: 26, d: -700, t: 'Un grand coup de volant', x: 'La voiture part de travers et touche. En marche arrière, un petit mouvement de volant suffit.'}]}),
  creneau: Object.assign({}, RUE_CR, {etapes: [
    {s: 0, d: 0, cl: 'd', t: 'Place-toi à côté', x: 'Clignotant à droite. À 60 cm de la voiture, les deux arrières alignés.'},
    {s: 0, d: 0, cl: 'd', o: ['rg', 'rd', 'ag', 'ar'], t: 'Regarde tout autour', x: 'Motos, piétons, voitures. Personne ? Marche arrière.'},
    {s: 0, d: -65, cl: 'd', o: ['ar'], t: 'Recule droit, juste un peu', x: 'Stop quand tes roues arrière sont au niveau de son pare-chocs arrière.'},
    {s: M, d: -arc(40), cl: 'd', o: ['rg', 'ar'], t: 'À fond à droite, recule', x: 'Stop quand tu es bien en biais : dans le rétro gauche, tu vois tout l\'avant de la voiture de derrière. Attention, ton avant gauche déborde sur la route.'},
    {s: 0, d: -117, cl: 'd', o: ['ad'], t: 'Roues droites, recule', x: 'Stop quand ton avant droit peut passer derrière la voiture de devant.'},
    {s: -M, d: -arc(40), cl: 'd', o: ['rd', 'av'], t: 'À fond à gauche, recule', x: 'L\'avant rentre. Stop dès que tu es parallèle au trottoir.'},
    {s: 0, d: 45, o: ['av'], t: 'Roues droites, avance un peu', x: 'Centre-toi. Point mort, frein à main.'}]}),
  creneauTot: Object.assign({}, RUE_CR, {faux: 1, dep: {x: 1130, y: 400, t: 90}, etapes: [
    {s: 0, d: 0, t: 'Il est trop près et trop en avant', x: 'Il ne recule pas droit avant de braquer.'},
    {s: M, d: -arc(60), t: 'Il braque tout de suite', x: 'Son côté droit touche la voiture. Attends que tes roues arrière dépassent son pare-chocs.'}]}),
  creneauTard: Object.assign({}, RUE_CR, {faux: 1, dep: {x: 1005, y: 365, t: 90}, etapes: [
    {s: M, d: -arc(40), t: 'Le début est bon', x: 'Il est bien en biais.'},
    {s: 0, d: -420, t: 'Il contre-braque trop tard', x: 'La roue arrière tape le trottoir. Tourne à gauche dès que ton avant droit peut passer.'}]}),
  bataille: Object.assign({}, PLACE_BA, {etapes: [
    {s: 0, d: 0, cl: 'd', t: 'Dépasse la place', x: 'Clignotant à droite. Reste écarté des voitures garées (1 m ou plus) et dépasse bien la place.'},
    {s: 0, d: 0, cl: 'd', o: ['rg', 'rd', 'ad', 'ar'], t: 'Regarde tout autour', x: 'Laisse passer piétons et motos. Marche arrière.'},
    {s: M, d: -arc(90), cl: 'd', o: ['rd', 'rg'], t: 'À fond à droite, recule', x: 'Garde le même espace des deux côtés. Ça serre ? Stop, avance un peu et corrige.'},
    {s: 0, d: -(960 - 400 - RAY), o: ['ar'], t: 'Roues droites, recule', x: 'Parallèle aux lignes, recule jusqu\'au fond. Point mort, frein à main.'}]}),
  batailleTot: Object.assign({}, PLACE_BA, {faux: 1, dep: {x: 675 + RAY - 130, y: 400, t: 90}, etapes: [
    {s: 0, d: 0, t: 'Il n\'a pas assez dépassé la place', x: 'Ses roues arrière sont encore trop près de la place.'},
    {s: M, d: -arc(90), t: 'Il braque trop tôt', x: 'L\'arrière va sur la voiture d\'à côté. Dépasse davantage avant de reculer.'}]}),
  demitour: {
    vb: [0, 60, 1300, 780], dep: {x: 440, y: 680, t: 90}, zone: {x: 0, y: 102, w: 1300, h: 348, t: -90},
    obs: [{x: -200, y: 60, w: 1700, h: 40, k: 'trottoir'}, {x: -200, y: 800, w: 1700, h: 40, k: 'trottoir'}, {x: -260, y: 0, w: 60, h: 900, k: 'mur'}, {x: 1500, y: 0, w: 60, h: 900, k: 'mur'}],
    lignes: [[0, 450, 1300, 450, 1]],
    etapes: [
      {s: 0, d: 0, cl: 'g', o: ['rg', 'ag', 'av'], t: 'À droite, et regarde', x: 'Un endroit bien visible, où c\'est permis. Clignotant à gauche.'},
      {s: -M, d: arc(60), cl: 'g', o: ['av'], t: '1. À gauche, avance', x: 'Volant à fond à gauche. Stop avant le trottoir.'},
      {s: M, d: -arc(30), o: ['ar', 'ag', 'ad'], t: '2. À droite, recule', x: 'Regarde des deux côtés. Volant à fond à droite, sans toucher l\'autre bord.'},
      {s: -M, d: arc(90), cl: 'g', o: ['av', 'ad'], t: '3. À gauche, repars', x: 'Regarde encore, puis prends ta voie de droite.'}],
  },
  /* ---------------- Films de circulation ---------------- */
  controles: {vb: [0, 0, 1700, 580], defile: 1, dep: {x: 800, y: 410, t: 90}, obs: [], rues: [[0, 40, 1700, 500]], lignes: [[0, 290, 1700, 290, 1]],
    act: [{id: 'b', k: 'auto', x: 330, y: 410, t: 90}, {id: 'm', k: 'moto', x: 760, y: 165, t: 90}],
    etapes: [
      {o: ['ri'], t: '1. Rétro intérieur', x: 'Il montre ce qui est derrière : ici, une voiture grise.', ms: 1200},
      {o: ['rg'], t: '2. Rétro gauche', x: 'Rien ? Regarde bien : la moto est là, mais le rétro ne la montre pas !', ms: 1200},
      {cl: 'g', t: '3. Clignotant', x: 'Tu préviens. Mais ne bouge pas encore.', ms: 1200},
      {cl: 'g', o: ['ag'], t: '4. Angle mort : tourne la tête', x: 'La voilà ! Sans ce coup d\'œil, tu la renversais.', ms: 1500},
      {cl: 'g', o: ['ag'], a: {m: [[1300, 165], [2100, 165]]}, t: 'Laisse-la passer', x: 'Attends que la voie soit libre.'},
      {cl: 'g', w: [[920, 330], [1060, 200], [1230, 165]], t: '5. Maintenant, change de voie', x: 'En douceur, puis coupe le clignotant.'}]},
  droite: Object.assign({}, CROIX, {dep: {x: 925, y: 1330, t: 0},
    act: [{id: 'm', k: 'moto', x: 1070, y: 1520, t: 0}, {id: 'p', k: 'pieton', x: 1170, y: 1000, t: 0}],
    etapes: [
      {cl: 'd', o: ['ri', 'rd'], t: 'Clignotant, rétros, ralentis', x: 'Reste à droite de ta voie.', ms: 1200},
      {cl: 'd', o: ['ad'], a: {m: [[1070, 900], [1066, 100], [1066, -300]]}, t: 'Angle mort droit', x: 'Une moto peut arriver entre toi et le trottoir. Laisse-la passer.'},
      {cl: 'd', o: ['av'], a: {p: [[1170, 600], [1170, 180]]}, t: 'Le piéton passe d\'abord', x: 'Il traverse la rue où tu entres : attends.'},
      {cl: 'd', w: [[925, 1130], [960, 930], [1120, 790], [1330, 775], [1700, 775]], ms: 3200, t: 'Tourne lentement', x: 'Reste dans la voie de droite, puis accélère doucement.'}]}),
  gauche: Object.assign({}, CROIX, {dep: {x: 850, y: 1330, t: 0},
    act: [{id: 'f', k: 'auto', x: 575, y: -300, t: 180}],
    etapes: [
      {cl: 'g', o: ['ri', 'rg', 'ag'], t: 'Clignotant et contrôles', x: 'Place-toi à gauche de ta voie, sans dépasser la ligne.', ms: 1200},
      {cl: 'g', o: ['av'], a: {f: [[575, 500], [575, 1100], [575, 1750]]}, ms: 3200, t: 'La voiture d\'en face passe', x: 'Tu vas couper sa route : c\'est à toi d\'attendre.'},
      {cl: 'g', w: [[845, 1050], [790, 760], [610, 520], [330, 430], [-420, 425]], ms: 3600, t: 'La voie est libre : tourne', x: 'Entre dans la voie de droite de l\'autre rue.'}]}),
  giratoire: {vb: [0, 40, 1500, 1560], sol: 1, obs: [], rues: [[500, -100, 500, 2000], [-100, 400, 1700, 500]], ronds: [[750, 650, 450, '#3b4252'], [750, 650, 160, '#5f9a57']],
    lignes: [[750, 40, 750, 190, 1], [750, 1110, 750, 1600, 1], [0, 650, 290, 650, 1], [1210, 650, 1500, 650, 1]], cedez: [1060, 1190], dep: {x: 880, y: 1560, t: 0},
    act: [{id: 'g', k: 'auto', x: 440, y: 560, t: 180}],
    etapes: [
      {w: [[880, 1480]], o: ['av'], t: 'Ralentis et lis le panneau', x: 'Triangle à l\'envers : cédez le passage à ceux qui tournent déjà.', ms: 1600},
      {o: ['ag', 'av'], a: {g: [[500, 830], [750, 960], [1000, 850], [1250, 780], [1900, 775]]}, ms: 3400, t: 'Regarde à gauche', x: 'La voiture grise est déjà dans le rond : elle passe.'},
      {w: [[900, 1180], [1010, 930], [1060, 660]], o: ['av'], ms: 2600, t: 'Entre et tourne', x: 'Garde le rond central à ta gauche, à petite vitesse.'},
      {cl: 'd', o: ['rd', 'ad'], w: [[1000, 420], [890, 220], [880, -300]], ms: 2800, t: 'Clignotant à droite et sors', x: 'Après la sortie d\'avant la tienne. Contrôle l\'angle mort droit.'}]},
  depasser: {vb: [0, 0, 2600, 700], defile: 1, dep: {x: 200, y: 495, t: 90}, obs: [], rues: [[0, 50, 2600, 600]], lignes: [[0, 350, 2600, 350, 1]],
    act: [{id: 'c', k: 'camion', x: 1300, y: 495, t: 90}, {id: 'f', k: 'auto', x: 2900, y: 205, t: -90}],
    etapes: [
      {o: ['av'], t: 'Garde tes distances', x: 'Reste loin du camion : tu vois mieux la route devant.', ms: 1500},
      {o: ['av'], a: {f: [[1000, 205], [-500, 205]]}, t: 'Quelqu\'un en face ? Attends', x: 'La ligne est discontinue, mais une voiture arrive : on ne passe pas.'},
      {cl: 'g', o: ['ri', 'rg', 'ag'], t: 'Libre loin devant : contrôle', x: 'Personne ne te dépasse ? Clignotant à gauche, angle mort.', ms: 1700},
      {cl: 'g', w: [[420, 430], [680, 235], [1000, 195], [1900, 195]], ms: 3600, t: 'Écarte-toi et dépasse', x: 'Laisse au moins 1 m sur le côté. Accélère franchement.'},
      {cl: 'd', o: ['ri', 'ad'], w: [[2010, 230], [2130, 440], [2230, 495]], t: 'Rabats-toi', x: 'Seulement quand tu vois tout l\'avant du camion dans le rétro intérieur.'}]},
  depasserKo: {vb: [0, 0, 2600, 700], faux: 1, choc: 'f', defile: 1, dep: {x: 330, y: 495, t: 90}, obs: [], rues: [[0, 50, 2600, 600]], lignes: [[0, 350, 2600, 350, 1]],
    act: [{id: 'c', k: 'camion', x: 1450, y: 495, t: 90}, {id: 'f', k: 'auto', x: 2700, y: 205, t: -90}],
    etapes: [
      {t: 'Il suit le camion de trop près', x: 'De là, il ne voit rien devant.', ms: 1300},
      {w: [[480, 400], [620, 235], [800, 205]], a: {f: [[1318, 205]]}, t: 'Il sort pour « regarder »', x: 'Une voiture arrive en face : trop tard. Si tu ne vois pas loin, tu restes derrière.'}]},
  /* ---------------- Films dans la cabine : e embrayage enfoncé, f frein, a accélérateur, h frein à main, g vitesse, x avance, r régime ---------------- */
  demarrer: {cab: {e: 0, f: 0, a: 0, h: 1, g: 0, x: 0, r: 800, p: 0}, etapes: [
    {c: {e: 1}, t: 'Embrayage à fond', x: 'Pied gauche. Le moteur est séparé des roues.'},
    {c: {g: 1}, t: 'Première vitesse', x: 'Levier en haut à gauche.'},
    {c: {a: .25, r: 1500}, t: 'Un peu de gaz', x: 'Pied droit, juste un peu : le moteur chante doucement.'},
    {c: {e: .5, r: 1150}, t: 'Remonte jusqu\'à la zone verte', x: 'C\'est le point de patinage : le bruit baisse, l\'avant se soulève. Ne bouge plus ton pied !', ms: 2200},
    {c: {h: 0, x: 40}, o: ['ag'], t: 'Contrôle, puis frein à main', x: 'Rétros, clignotant, angle mort. Desserre : la voiture part toute seule.', ms: 1800},
    {c: {e: 0, a: .4, x: 260, r: 1700}, t: 'Lâche doucement l\'embrayage', x: 'Lentement, et accélère un peu plus.', ms: 2800}]},
  caler: {faux: 1, choc: 1, cab: {e: 1, f: 0, a: 0, h: 0, g: 1, x: 0, r: 800, p: 0}, etapes: [
    {t: 'Il oublie d\'accélérer', x: 'Embrayage à fond, première, mais pas de gaz.', ms: 900},
    {c: {e: 0, r: 0, x: 18}, t: 'Il lâche l\'embrayage d\'un coup', x: 'La voiture saute et cale. Solution : s\'arrêter une seconde dans la zone verte.', ms: 350}]},
  cote: {cab: {e: 1, f: 0, a: 0, h: 1, g: 1, x: 0, r: 800, p: 1}, etapes: [
    {t: 'Prêt dans la côte', x: 'Frein à main serré, embrayage à fond, première.', ms: 1000},
    {c: {a: .4, r: 1900}, t: 'Plus de gaz que sur le plat', x: 'Le moteur doit porter la voiture.'},
    {c: {e: .5, r: 1350}, t: 'Remonte jusqu\'à la zone verte', x: 'L\'avant se soulève : le moteur retient la voiture. Garde ton pied là.', ms: 2200},
    {c: {h: 0, x: 40}, t: 'Desserre le frein à main', x: 'Elle ne recule pas : elle avance doucement.', ms: 1800},
    {c: {e: 0, a: .55, x: 240, r: 1900}, t: 'Lâche doucement et accélère', x: 'Lentement jusqu\'en haut.', ms: 2800}]},
  coteKo: {faux: 1, choc: 1, cab: {e: 1, f: 0, a: 0, h: 1, g: 1, x: 90, r: 800, p: 1}, etapes: [
    {t: 'L\'embrayage est encore à fond', x: 'Rien ne retient la voiture, sauf le frein à main.', ms: 1000},
    {c: {h: 0, x: -110}, t: 'Il desserre trop tôt', x: 'Elle recule sur celle de derrière. Réflexe : pied sur le frein !', ms: 1700}]},
  monter: {cab: {e: 0, f: 0, a: .7, h: 0, g: 1, x: 0, r: 3000, p: 0}, etapes: [
    {c: {x: 60, r: 3200}, t: 'Le moteur crie', x: 'C\'est le moment de monter une vitesse.', ms: 1300},
    {c: {a: 0, x: 90, r: 2700}, t: 'Lâche l\'accélérateur', x: 'Pied droit levé.', ms: 700},
    {c: {e: 1, x: 120, r: 1700}, t: 'Embrayage à fond', x: 'Pied gauche, jusqu\'en bas.', ms: 700},
    {c: {g: 2, x: 150, r: 1500}, t: 'Deuxième', x: 'Levier tout droit vers le bas, sans regarder ta main.', ms: 900},
    {c: {e: 0, x: 200, r: 1700}, t: 'Relâche en douceur', x: 'Pas de secousse.', ms: 1200},
    {c: {a: .5, x: 280, r: 2200}, t: 'Accélère', x: 'Le moteur est calme : c\'est la bonne vitesse.', ms: 1300}]},
  arreter: {cab: {e: 0, f: 0, a: .3, h: 0, g: 2, x: 0, r: 2000, p: 0}, etapes: [
    {c: {a: 0, x: 60, r: 1700}, o: ['ri'], t: 'Rétro, puis lâche les gaz', x: 'Quelqu\'un te suit de près ? Freine plus tôt et plus doucement.', ms: 1200},
    {c: {f: .7, x: 190, r: 1000}, t: 'Freine', x: 'Pied droit, d\'abord doucement, puis plus fort.', ms: 1600},
    {c: {e: 1, x: 235, r: 800}, t: 'Embrayage juste avant l\'arrêt', x: 'Sinon le moteur cale.', ms: 900},
    {c: {f: 1, x: 245}, t: 'Voiture arrêtée', x: 'Garde le pied sur le frein.', ms: 700},
    {c: {g: 0, h: 1, f: 0, e: 0}, t: 'Point mort, frein à main', x: 'Tu peux relâcher les pédales.', ms: 1200}]},
  poste: {poste: 1, cab: {s: -45, d: 38, v: 0, m: 0, b: 0}, etapes: [
    {t: 'Trop loin, trop couché', x: 'Jambe tendue, dos décollé : tu ne peux pas freiner fort.', ms: 1200},
    {c: {s: 0}, t: '1. Avance le siège', x: 'Embrayage à fond, la jambe gauche reste un peu pliée.'},
    {c: {d: 14}, t: '2. Redresse le dossier', x: 'Dos bien appuyé. Bras tendu, le poignet arrive en haut du volant.'},
    {c: {v: 1}, t: '3. Mains à 9 h 15', x: 'Une main de chaque côté, coudes un peu pliés.'},
    {c: {m: 1}, t: '4. Règle les rétros', x: 'Intérieur : toute la lunette arrière. Côtés : un petit bout de ta voiture, le reste sur la route.'},
    {c: {b: 1}, t: '5. Ceinture', x: 'Bien à plat sur l\'épaule et le bassin. Pour les passagers aussi.'}]},
};

/* ---------------- Leçons ----------------
   films : [scène, nom] (le premier sert aussi à la pratique) · jeu : 'volant' ou 'patine' · mem : à retenir */
const CONDUITE = [
  {id: 'poste', g: 'Avant de démarrer', ic: '💺', n: 'S\'installer au volant', d: 'Siège, volant, rétros, ceinture',
    films: [['poste', 'Bien s\'installer']],
    mem: ['Siège d\'abord, rétros ensuite.', 'Embrayage à fond : jambe un peu pliée.', 'Bras tendu : poignet en haut du volant.'],
    q: [['Tu règles les rétroviseurs…', ['avant le siège', 'après le siège', 'en roulant'], 1, 'Si tu bouges le siège, ta vue change : règle le siège d\'abord, les rétros ensuite.'], ['Embrayage enfoncé à fond, ta jambe gauche doit être…', ['complètement tendue', 'un peu pliée', 'collée au volant'], 1, 'Une jambe un peu pliée garde de la force et de la précision.']]},
  {id: 'demarrer', g: 'Avant de démarrer', ic: '🔑', n: 'Démarrer sans caler', d: 'L\'embrayage et le point de patinage',
    films: [['demarrer', 'Le bon geste'], ['caler', 'Pourquoi on cale']], jeu: 'patine',
    mem: ['Gaz un peu, embrayage doucement, une seconde d\'arrêt dans la zone verte.', 'Le bruit baisse et l\'avant se soulève : c\'est le point de patinage.', 'Tu cales ? Frein, embrayage à fond, redémarre. Ça arrive à tous.'],
    q: [['Tu cales le plus souvent parce que…', ['tu relâches l\'embrayage trop vite', 'tu regardes trop loin', 'le clignotant est mis'], 0, 'Relâche l\'embrayage lentement, surtout au point de patinage.'], ['Juste avant de quitter le trottoir, tu regardes…', ['le compteur', 'l\'angle mort', 'le levier de vitesse'], 1, 'Une moto peut être cachée dans l\'angle mort : tourne la tête.']]},
  {id: 'vitesses', g: 'Avant de démarrer', ic: '⚙️', n: 'Passer les vitesses et freiner', d: 'Monter une vitesse, s\'arrêter',
    films: [['monter', 'Passer la 2e'], ['arreter', 'S\'arrêter']],
    mem: ['Le moteur crie : monte une vitesse. Il tremble : descends.', 'Freine avant le virage, jamais dedans.', 'Embrayage à fond juste avant l\'arrêt.'],
    q: [['Le moteur tremble et n\'avance plus bien :', ['je descends une vitesse', 'je monte une vitesse', 'je mets le point mort'], 0, 'Le moteur manque de force : un rapport plus bas l\'aide.'], ['Avant un virage serré, je freine…', ['dans le virage', 'avant le virage', 'après le virage'], 1, 'Freiner dans le virage peut faire glisser la voiture.']]},
  {id: 'marche', g: 'Créneau et manœuvres', ic: '⬅️', n: 'Marche arrière en ligne droite', d: 'La base de toutes les manœuvres',
    films: [['marche', 'Le bon geste'], ['marcheKo', 'Trop de volant']], jeu: 'volant',
    mem: ['L\'arrière va du côté où tu tournes le volant.', 'Allure d\'un homme qui marche, ou moins.', 'Petits mouvements de volant.'],
    q: [['En marche arrière, si tu tournes le volant à droite, l\'arrière va…', ['à droite', 'à gauche', 'tout droit'], 0, 'L\'arrière va du côté où tu tournes le volant.'], ['La bonne allure pour reculer :', ['l\'allure d\'un homme qui marche, ou moins', '20 km/h', 'le plus vite possible'], 0, 'Lentement, tu as le temps de voir et de corriger.']]},
  {id: 'creneau', g: 'Créneau et manœuvres', ic: '🅿️', n: 'Le créneau', d: 'Se garer entre deux voitures',
    films: [['creneau', 'Le bon geste'], ['creneauTot', 'Braquer trop tôt'], ['creneauTard', 'Redresser trop tard']], jeu: 'volant',
    mem: ['L\'ordre : <b>droit → à droite → droit → à gauche → droit</b>.', 'Roues arrière au niveau de son pare-chocs arrière : tu braques.', 'Une moto arrive ? Tu t\'arrêtes et tu la laisses passer.'],
    q: [['Place à droite : au premier recul, tu braques…', ['à fond à gauche', 'à fond à droite', 'pas du tout'], 1, 'À droite, pour envoyer l\'arrière vers la place.'], ['La voiture est en biais dans la place. Ensuite tu…', ['braques à gauche en reculant', 'braques encore à droite', 'avances à fond'], 0, 'Contre-braquer fait rentrer l\'avant dans la place.'], ['Une moto arrive pendant ta manœuvre :', ['je me dépêche', 'je m\'arrête et je la laisse passer', 'je klaxonne et je continue'], 1, 'Celui qui manœuvre laisse passer les autres.']]},
  {id: 'bataille', g: 'Créneau et manœuvres', ic: '🚗', n: 'La bataille en marche arrière', d: 'Se garer entre deux lignes',
    films: [['bataille', 'Le bon geste'], ['batailleTot', 'Braquer trop tôt']], jeu: 'volant',
    mem: ['L\'ordre : <b>dépasse → à droite → droit</b>.', 'Reste à 1 m ou plus des voitures garées.', 'Ça serre ? Avance un peu et corrige.'],
    q: [['Pourquoi se garer en marche arrière ?', ['pour repartir en voyant bien', 'pour user moins de carburant', 'c\'est toujours obligatoire'], 0, 'Tu repars en marche avant, avec une bonne vue sur les piétons et les motos.'], ['Un côté est trop serré pendant le recul :', ['je force', 'je m\'arrête et j\'avance pour corriger', 'je sors de la voiture en laissant le moteur tourner'], 1, 'Corriger calmement est normal et bien plus sûr.']]},
  {id: 'demitour', g: 'Créneau et manœuvres', ic: '🔄', n: 'Le demi-tour en 3 temps', d: 'Sur une route étroite',
    films: [['demitour', 'Le bon geste']], jeu: 'volant',
    mem: ['L\'ordre : <b>avance à gauche → recule à droite → avance à gauche</b>.', 'Regarde des deux côtés avant chaque temps.', 'Jamais dans un virage ni en haut d\'une côte.'],
    q: [['Où ne faut-il jamais faire demi-tour ?', ['dans une rue calme et droite', 'dans un virage ou en haut d\'une côte', 'sur une place vide'], 1, 'Les autres ne te voient pas arriver.'], ['Entre deux temps, tu…', ['contrôles des deux côtés', 'accélères', 'coupes le moteur'], 0, 'Tu barres la route : regarde à chaque fois.']]},
  {id: 'cote', g: 'Créneau et manœuvres', ic: '⛰️', n: 'Le démarrage en côte', d: 'Repartir sans reculer',
    films: [['cote', 'Le bon geste'], ['coteKo', 'Desserrer trop tôt']], jeu: 'patine',
    mem: ['Plus de gaz que sur le plat.', 'Zone verte d\'abord, frein à main ensuite.', 'Elle recule ? Pied sur le frein tout de suite.'],
    q: [['Dans la côte, tu desserres le frein à main…', ['avant de toucher l\'embrayage', 'au point de patinage', 'une fois arrivé en haut'], 1, 'Au point de patinage, le moteur retient déjà la voiture.'], ['La voiture recule vers celle de derrière :', ['je freine', 'je mets le point mort', 'je klaxonne'], 0, 'On arrête d\'abord la voiture, on recommence ensuite.']]},
  {id: 'controles', g: 'Conduire en circulation', ic: '👀', n: 'Regarder avant de bouger', d: 'Rétros, clignotant, angle mort',
    films: [['controles', 'Changer de voie']],
    mem: ['L\'ordre : <b>rétros → clignotant → angle mort → j\'agis</b>.', 'Le rétro ne montre pas tout : tourne la tête.', 'Garde au moins 2 secondes avec le véhicule de devant.'],
    q: [['Le clignotant te donne-t-il la priorité ?', ['oui', 'non'], 1, 'Il prévient les autres, mais tu dois quand même vérifier et céder.'], ['La distance minimale avec le véhicule de devant :', ['2 secondes', 'une demi-seconde', 'aucune en ville'], 0, 'Choisis un poteau et compte « un, deux » quand la voiture de devant le passe.']]},
  {id: 'tourner', g: 'Conduire en circulation', ic: '↪️', n: 'Tourner et passer un carrefour', d: 'Droite, gauche, giratoire',
    films: [['droite', 'À droite'], ['gauche', 'À gauche'], ['giratoire', 'Giratoire']],
    mem: ['À droite : moto dans l\'angle mort, piétons d\'abord.', 'À gauche : la voiture d\'en face passe avant toi.', 'Giratoire : lis le panneau, clignotant à droite pour sortir.'],
    q: [['Tu tournes à gauche, une voiture arrive en face et va tout droit :', ['je passe vite', 'je la laisse passer', 'elle doit s\'arrêter'], 1, 'Celui qui tourne à gauche coupe la route de l\'autre : il cède.'], ['Pour sortir d\'un giratoire :', ['clignotant à droite', 'clignotant à gauche', 'feux de détresse'], 0, 'Tu préviens ceux qui attendent pour entrer.']]},
  {id: 'depasser', g: 'Conduire en circulation', ic: '⏩', n: 'Dépasser sans danger', d: 'Quand passer, quand renoncer',
    films: [['depasser', 'Bien dépasser'], ['depasserKo', 'Sortir sans voir']],
    mem: ['Tu ne vois pas loin devant ? Tu restes derrière.', 'Au moins 1 m d\'écart avec une moto, un vélo, un piéton.', 'On te dépasse ? Serre à droite, n\'accélère pas.'],
    q: [['Tu arrives en haut d\'une côte derrière un camion lent :', ['je dépasse', 'j\'attends de voir loin devant', 'je klaxonne et je passe'], 1, 'Tu ne vois pas ce qui arrive en face.'], ['Un véhicule te dépasse :', ['j\'accélère', 'je serre à droite sans accélérer', 'je me mets au milieu'], 1, 'Aide-le à finir vite : c\'est plus sûr pour tous.']]},
  {id: 'examen', g: 'Conduire en circulation', ic: '🏁', n: 'Le jour de l\'examen', d: 'Rester calme et montrer qu\'on contrôle',
    pts: [['Avant', 'Dors bien, arrive en avance, prends tes papiers.', '🛏️'], ['Installe-toi sans te presser', 'Siège, rétros, ceinture : l\'examinateur te regarde déjà.', '💺'], ['Montre tes contrôles', 'Bouge vraiment la tête vers les rétros et l\'angle mort.', '👀'], ['Lentement au créneau', 'Une correction calme vaut mieux qu\'un choc.', '🐢'], ['Une erreur ?', 'Corrige et continue. N\'y pense plus.', '💪'], ['Demande à ton moniteur', 'Nombre d\'essais, distances, fautes éliminatoires : il connaît les règles de ton centre.', '🙋']],
    q: [['Tu as calé pendant l\'épreuve :', ['je sors de la voiture', 'je freine, je redémarre calmement', 'je m\'excuse sans rien faire'], 1, 'Garde ton calme et refais la procédure.'], ['Pour que l\'examinateur voie tes contrôles :', ['je bouge la tête', 'je bouge seulement les yeux', 'je lui demande de regarder'], 0, 'Un contrôle qui ne se voit pas peut être compté comme oublié.']]},
];

/* ---------------- Dessin : vue du dessus ---------------- */
const REGARDS = {av: ['Devant', '<path d="M0 -330L-230 -760H230Z"/>'], ar: ['Lunette arrière', '<path d="M-40 60L-250 520H250L40 60Z"/>'],
  ri: ['Rétro intérieur', '<path d="M-30 60L-120 520H120L30 60Z"/>'], rg: ['Rétro gauche', '<path d="M-88 -205L-330 430L-150 430Z"/>'], rd: ['Rétro droit', '<path d="M88 -205L330 430L150 430Z"/>'],
  ag: ['Angle mort gauche', '<path d="M-60 -150L-420 -100L-390 230Z"/>'], ad: ['Angle mort droit', '<path d="M60 -150L420 -100L390 230Z"/>']};
function corps(col, id) {
  return `<rect x="-79" y="-330" width="158" height="400" rx="44" fill="${col}"${id ? ' id="caisse"' : ''}/>
   <path d="M-60 -205Q0 -245 60 -205L52 -150H-52Z" fill="#dbe6ff"/><path d="M-52 -10H52L58 30Q0 48 -58 30Z" fill="#b5c6f2"/>
   <rect x="-70" y="-324" width="34" height="16" rx="6" fill="#fff6c2"/><rect x="36" y="-324" width="34" height="16" rx="6" fill="#fff6c2"/>
   <rect x="-70" y="54" width="34" height="13" rx="5" fill="#e23b3b"/><rect x="36" y="54" width="34" height="13" rx="5" fill="#e23b3b"/>`;
}
const DESSIN = {
  auto: `<g transform="translate(0 130)">${corps('#8d97aa')}</g>`,
  camion: '<rect x="-115" y="-300" width="230" height="130" rx="26" fill="#c96f2b"/><rect x="-95" y="-285" width="190" height="42" rx="12" fill="#dbe6ff"/><rect x="-115" y="-160" width="230" height="460" rx="10" fill="#e8e2d4"/><path d="M-115 -45H115M-115 70H115M-115 185H115" stroke="#c9c0ab" stroke-width="7"/>',
  moto: '<rect x="-11" y="-100" width="22" height="200" rx="11" fill="#11151f"/><rect x="-20" y="-55" width="40" height="110" rx="18" fill="#e23b3b"/><path d="M-36 -52H36" stroke="#11151f" stroke-width="10" stroke-linecap="round"/><ellipse cx="0" cy="8" rx="35" ry="22" fill="#f5b301"/><circle r="19" cy="2" fill="#fff"/>',
  pieton: '<ellipse rx="32" ry="17" fill="#f5b301"/><circle r="15" fill="#5b3a22"/>',
};
function sceneSVG(sc) {
  const [x, y, w, h] = sc.vb, z = sc.zone, r = (a, col) => `<rect x="${a[0]}" y="${a[1]}" width="${a[2]}" height="${a[3]}" fill="${col}"/>`;
  const autos = sc.obs.filter(o => o.k === 'auto').map(o => `<g transform="translate(${o.x + o.w / 2} ${o.y + o.h / 2}) rotate(${o.w > o.h ? 90 : 0})">${DESSIN.auto}</g>`).join('');
  return `<svg class="scene${sc.defile ? ' defile' : ''}" viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="Film vu du dessus">
   ${r(sc.vb, sc.rues ? '#7fae72' : '#3b4252')}${(sc.rues || []).map(a => r(a, '#3b4252')).join('')}${(sc.ronds || []).map(c => `<circle cx="${c[0]}" cy="${c[1]}" r="${c[2]}" fill="${c[3]}"/>`).join('')}
   ${z ? `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="12" fill="#34c26b" fill-opacity=".2" stroke="#34c26b" stroke-width="6" stroke-dasharray="26 18"/>` : ''}
   ${(sc.lignes || []).map(l => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="#fff" stroke-width="9" ${l[4] ? 'class="disc" stroke-dasharray="60 45"' : ''}/>`).join('')}
   ${(sc.passages || []).map(a => { let s = ''; const v = a[3] > a[2]; for (let i = 0; i < (v ? a[3] : a[2]) - 40; i += 85) s += v ? r([a[0], a[1] + i, a[2], 45], '#fff') : r([a[0] + i, a[1], 45, a[3]], '#fff'); return s; }).join('')}
   ${sc.cedez ? `<path d="M760 1100H995" stroke="#fff" stroke-width="16" stroke-dasharray="38 24"/><g transform="translate(${sc.cedez})"><path d="M-62 -52H62L0 58Z" fill="#fff" stroke="#e23b3b" stroke-width="18" stroke-linejoin="round"/></g>` : ''}
   ${sc.obs.filter(o => o.k === 'trottoir').map(o => r([o.x, o.y, o.w, o.h], '#c9b79a')).join('')}
   ${sc.plots ? [110, 450].map(cy => [80, 330, 580, 830, 1080, 1330].map(cx => `<circle cx="${cx}" cy="${cy}" r="15" fill="#f5b301"/>`).join('')).join('') : ''}
   ${autos}${(sc.act || []).map(a => `<g id="a-${a.id}">${DESSIN[a.k]}</g>`).join('')}
   <polyline id="trace" fill="none" stroke="#ffd400" stroke-width="8" stroke-dasharray="4 20" stroke-linecap="round"/>
   <g id="car"><g id="vue" fill="#ffe14d" fill-opacity=".5" stroke="#ffe14d" stroke-width="5"></g>
    <g fill="#11151f"><rect x="-90" y="-33" width="22" height="66" rx="8"/><rect x="68" y="-33" width="22" height="66" rx="8"/>
     <g class="rv"><rect x="-13" y="-34" width="26" height="68" rx="8"/></g><g class="rv"><rect x="-13" y="-34" width="26" height="68" rx="8"/></g></g>
    ${corps('#4f7bff', 1)}<g id="cg" class="cli"><circle cx="-72" cy="-300" r="22"/><circle cx="-72" cy="45" r="22"/></g><g id="cd" class="cli"><circle cx="72" cy="-300" r="22"/><circle cx="72" cy="45" r="22"/></g></g>
   <text id="boum" font-size="${Math.round(w / 9)}" text-anchor="middle"></text></svg>`;
}
const volantSVG = '<svg viewBox="0 0 60 60" id="volant" aria-hidden="true"><circle cx="30" cy="30" r="25" fill="none" stroke="currentColor" stroke-width="6"/><path d="M6 30H54M30 30V54" stroke="currentColor" stroke-width="6"/><circle cx="30" cy="30" r="7" fill="currentColor"/><circle cx="30" cy="5" r="4" fill="#f5b301"/></svg>';
const place = (id, p) => $(id).setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.t.toFixed(2)})`);
function poser(p, br) {
  place('car', p);
  $('car').querySelectorAll('.rv').forEach((r, i) => r.setAttribute('transform', `translate(${i ? 79 : -79} -250) rotate(${br.toFixed(1)})`));
  if (!$('volant')) return;
  $('volant').style.transform = `rotate(${(br / CAR.max * 450).toFixed(0)}deg)`;
  $('vtxt').textContent = Math.abs(br) < 1 ? 'Volant droit' : (Math.abs(br) > CAR.max - 1 ? 'À fond à ' : 'Un peu à ') + (br > 0 ? 'droite' : 'gauche');
}
function regarder(o, cl) { // cônes jaunes = là où tu poses les yeux ; clignotants
  if ($('vue')) $('vue').innerHTML = (o || []).map(k => REGARDS[k][1]).join('');
  if ($('cg')) { $('cg').classList.toggle('on', cl === 'g'); $('cd').classList.toggle('on', cl === 'd'); }
}
function boum(p) {
  $('caisse').setAttribute('fill', p ? '#e23b3b' : '#4f7bff'); $('boum').textContent = p ? '💥' : '';
  if (p) { $('boum').setAttribute('x', p.x); $('boum').setAttribute('y', p.y); }
}

/* ---------------- Dessin : cabine (pédales, levier, compte-tours) et siège ---------------- */
function auto2(col) { return `<path d="M-78 -18Q-78 -42 -50 -44L-28 -70H24L48 -44Q76 -42 78 -18Z" fill="${col}"/><path d="M-22 -64H-2V-46H-38ZM5 -64H21L38 -46H5Z" fill="#dbe6ff"/><circle cx="-44" cy="-16" r="16" fill="#11151f"/><circle cx="44" cy="-16" r="16" fill="#11151f"/>`; }
const cabineSVG = sc => `<svg class="scene" viewBox="0 0 700 500" role="img" aria-label="Film : la voiture, les pédales et le levier">
  <rect width="700" height="500" fill="#e9eefb"/><g id="pente"><rect x="-100" y="172" width="900" height="260" fill="#5f6779"/><path d="M-60 184H760" stroke="#fff" stroke-width="4" stroke-dasharray="34 26"/>
   ${sc.faux && sc.cab.p ? `<g transform="translate(40 174)">${auto2('#8d97aa')}</g>` : ''}<g id="v2">${auto2('#4f7bff')}</g></g>
  <rect y="215" width="700" height="285" fill="#1d2436"/>
  ${[['e', 90, 'Embrayage'], ['f', 215, 'Frein'], ['a', 340, 'Gaz']].map(([k, x, n]) => `<rect x="${x - 9}" y="245" width="18" height="190" rx="9" fill="#39435c"/>${k === 'e' ? `<rect x="${x - 40}" y="${(255 + .38 * 130).toFixed(0)}" width="80" height="36" rx="8" fill="#34c26b" fill-opacity=".55"/>` : ''}
   <g id="p-${k}"><rect x="${x - 36}" y="-15" width="72" height="30" rx="8" fill="#cfd6e6"/></g><text x="${x}" y="470" text-anchor="middle" fill="#fff" font-size="23" font-weight="700">${n}</text>`).join('')}
  <g id="pg"><rect x="-27" y="-24" width="54" height="86" rx="25" fill="#f5b301"/></g><g id="pd"><rect x="-27" y="-24" width="54" height="86" rx="25" fill="#f5b301"/></g>
  <g stroke="#7d88a3" stroke-width="9" stroke-linecap="round"><path d="M430 265V355M480 265V355M530 265V355M430 310H530"/></g><g fill="#fff" font-size="19" font-weight="700" text-anchor="middle"><text x="430" y="252">1</text><text x="480" y="252">3</text><text x="530" y="252">5</text><text x="430" y="380">2</text><text x="480" y="380">4</text><text x="530" y="380">R</text></g>
  <circle id="lev" r="16" fill="#e23b3b" stroke="#fff" stroke-width="4"/><text x="480" y="414" id="levt" text-anchor="middle" fill="#fff" font-size="20" font-weight="700"></text>
  <path d="M568 330A62 62 0 0 1 692 330" fill="none" stroke="#39435c" stroke-width="14"/><path d="M568 330A62 62 0 0 1 582 291" fill="none" stroke="#e23b3b" stroke-width="14"/><path d="M582 291A62 62 0 0 1 655 273" fill="none" stroke="#34c26b" stroke-width="14"/>
  <path id="aig" d="M630 330V282" stroke="#fff" stroke-width="7" stroke-linecap="round"/><text x="630" y="360" text-anchor="middle" fill="#fff" font-size="20" font-weight="700">Moteur</text>
  <g id="fam"><rect x="-10" y="-9" width="96" height="18" rx="9" fill="#cfd6e6"/><circle r="8" fill="#7d88a3"/></g><text x="605" y="470" text-anchor="middle" fill="#fff" font-size="20" font-weight="700" id="famt"></text></svg>`;
function poserCabine(c) {
  const y = v => 255 + v * 130, T = (id, a, b, r) => $(id).setAttribute('transform', `translate(${a.toFixed(1)} ${b.toFixed(1)})${r ? ` rotate(${r.toFixed(1)})` : ''}`);
  T('p-e', 0, y(c.e)); T('p-f', 0, y(c.f)); T('p-a', 0, y(c.a)); T('pg', 90, y(c.e)); T('pd', c.f > .05 ? 215 : 340, y(c.f > .05 ? c.f : c.a));
  const g = Math.round(c.g); T('lev', g === 0 ? 480 : 430, g === 0 ? 310 : g === 1 ? 270 : 350); $('levt').textContent = g ? (g === 1 ? '1re' : '2e') + ' vitesse' : 'Point mort';
  $('aig').setAttribute('transform', `rotate(${(-90 + Math.min(1, c.r / 4000) * 180).toFixed(0)} 630 330)`);
  T('fam', 560, 440, -32 * c.h); $('famt').textContent = c.h > .5 ? 'Frein à main serré' : 'Desserré'; $('famt').setAttribute('fill', c.h > .5 ? '#ff8d8d' : '#7fe0a5');
  $('pente').setAttribute('transform', c.p ? 'rotate(-9 350 180)' : '');
  T('v2', 300 + c.x, 174, c.e > .35 && c.e < .65 && c.a > .1 && c.g ? -3 : 0);
}
function coude(a, b, l1, l2, sens) { // articulation (genou, coude) entre deux points
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy), l1 + l2 - .5), n = Math.hypot(dx, dy) || 1, u = [dx / n, dy / n];
  const m = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - m * m)) * sens;
  return [[a[0] + u[0] * m + u[1] * h, a[1] + u[1] * m - u[0] * h], [a[0] + u[0] * d, a[1] + u[1] * d]];
}
const posteSVG = () => '<svg class="scene" viewBox="60 20 600 420" role="img" aria-label="Film : bien s\'installer au volant"><rect x="60" y="20" width="600" height="420" fill="#e9eefb"/><path d="M60 400H660V440H60Z" fill="#5f6779"/><path d="M470 60L585 215H640V400" fill="none" stroke="#7d88a3" stroke-width="12" stroke-linejoin="round"/><g id="corps"></g></svg>';
function poserPoste(c) {
  const h = [310 + c.s, 330], a = c.d * RAD, ep = [h[0] - 145 * Math.sin(a), h[1] - 145 * Math.cos(a)], tete = [ep[0] - 48 * Math.sin(a * .4), ep[1] - 52], pied = [548, 368];
  const [ge, pi] = coude(h, pied, 142, 142, 1), [co, ma] = coude(ep, [448 - 8 * (1 - c.v), 212 + 40 * (1 - c.v)], 96, 92, -1), P = (l, col, w) => `<polyline points="${l.map(q => q.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dos = [h[0] - 34 - 190 * Math.sin(a), h[1] - 190 * Math.cos(a)];
  $('corps').innerHTML = P([[h[0] + 60, 358], [h[0] - 34, 358], dos], '#39435c', 34) + `<path d="M${h[0] - 40} 392H${h[0] + 70}" stroke="#7d88a3" stroke-width="12"/>` + P([[565, 340], [540, 392]], '#11151f', 14)
   + P([h, ge, pi], '#2b3f8f', 34) + P([h, ep], '#4f7bff', 50) + `<circle cx="${tete[0]}" cy="${tete[1]}" r="31" fill="#5b3a22"/>`
   + `<path d="M425 262L472 165" stroke="#11151f" stroke-width="13" stroke-linecap="round"/>` + P([ep, co, ma], '#3a5bd9', 22) + `<circle cx="${ma[0]}" cy="${ma[1]}" r="14" fill="#5b3a22"/>`
   + `<rect x="455" y="92" width="52" height="20" rx="7" fill="#11151f"/>` + (c.m > .05 ? `<g opacity="${c.m}"><path d="M${tete[0] + 28} ${tete[1] - 4}L462 102L90 70" fill="none" stroke="#e0a100" stroke-width="6" stroke-dasharray="12 9"/><rect x="455" y="92" width="52" height="20" rx="7" fill="#ffe14d"/></g>` : '')
   + (c.b > .05 ? `<g opacity="${c.b}">${P([[ep[0] - 14, ep[1] + 8], [h[0] + 24, h[1] - 14], [h[0] - 26, h[1] - 6]], '#e23b3b', 11)}</g>` : '');
}

/* ---------------- Lecteur de films ---------------- */
const voixOK = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';
function dire(txt, fin) {
  if (!voixOK || !S.voix) return false;
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(txt); u.lang = 'fr-FR'; u.rate = .95; u.onend = u.onerror = fin; speechSynthesis.speak(u); return true;
}
const taire = () => { if (voixOK) speechSynthesis.cancel(); };
function film(boite, nom, onFin) { // joue tout seul, étape après étape
  const sc = SCENES[nom], F = monter(sc), N = F.length, cab = !sc.vb;
  boite.innerHTML = `${cab ? (sc.poste ? posteSVG() : cabineSVG(sc)) : sceneSVG(sc)}
   <div class="segs">${F.map((s, i) => `<button data-s="${i}" aria-label="Étape ${i + 1}"><i></i></button>`).join('')}</div>
   <div class="etape${sc.faux ? ' faux' : ''}" aria-live="polite"><div class="yeux" id="yeux"></div><b id="ett"></b><p id="etx"></p></div>
   ${cab ? '' : `<div class="volant"${F.some(s => s.e.s) ? '' : ' hidden'}>${volantSVG}<b id="vtxt"></b></div>`}
   <div class="cmd"><button id="pv" aria-label="Étape précédente">⏮</button><button id="pp" class="pp" aria-label="Pause ou lecture"></button><button id="nx" aria-label="Étape suivante">⏭</button><button id="len" aria-label="Ralenti">🐢</button>${voixOK ? '<button id="vx" aria-label="Voix"></button>' : ''}</div>`;
  const svg = boite.querySelector('.scene'), calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let k = 0, t = 0, last = 0, joue = true, lent = false, parle = false, fini = false, serie = 0;
  const duree = i => F[i].tv + F[i].tm, lire = i => 1300 + (F[i].e.t.length + F[i].e.x.length) * 34;
  function image() {
    const s = F[k], u = calme ? 1 : Math.max(0, Math.min(1, s.tm ? (t - s.tv) / s.tm : 1)), e = etat(sc, k, u);
    if (sc.poste) poserPoste(e.c); else if (cab) poserCabine(e.c);
    else { poser(e.p, s.br0 + (s.br - s.br0) * (s.tv ? Math.min(1, calme ? 1 : t / s.tv) : 1)); for (const id in e.act) place('a-' + id, e.act[id]); boum((s.choc || (sc.choc && k === N - 1)) && u >= 1 ? milieu(e.p) : null); }
    if (cab && sc.choc && k === N - 1) svg.classList.toggle('secoue', u >= 1);
    boite.querySelectorAll('.segs i').forEach((b, i) => { b.style.width = (i < k ? 100 : i > k ? 0 : Math.min(100, t / (duree(k) + lire(k)) * 100)) + '%'; });
  }
  const milieu = p => ({x: p.x + 200 * Math.sin(p.t * RAD), y: p.y - 200 * Math.cos(p.t * RAD)});
  function debut(i) {
    k = i; t = 0; const s = F[k], moi = ++serie; $('ett').textContent = s.e.t; $('etx').textContent = s.e.x;
    $('yeux').innerHTML = (s.e.o || []).map(o => `<span>👁 ${REGARDS[o][0]}</span>`).join(''); regarder(s.e.o, s.e.cl);
    if ($('trace')) $('trace').setAttribute('points', F.slice(0, k + 1).flatMap(q => q.pts).map(p => p.x.toFixed(0) + ',' + p.y.toFixed(0)).join(' '));
    parle = joue && dire(s.e.t + '. ' + s.e.x, () => { if (moi === serie) parle = false; }); image();
  }
  const bouton = () => { $('pp').textContent = fini ? '↻' : joue ? '⏸' : '▶'; svg.classList.toggle('pause', !joue); };
  function boucle(n) {
    if (!svg.isConnected) { if (!V.querySelector('.segs')) taire(); return; } // écran quitté
    const dt = last ? Math.min(100, n - last) : 0; last = n;
    if (joue && !document.hidden) {
      t += dt * (lent ? .5 : 1);
      if (t >= duree(k) + lire(k) && (!parle || t > duree(k) + 15000)) { if (k + 1 < N) debut(k + 1); else { joue = false; if (!fini) { fini = true; onFin && onFin(); } bouton(); } }
      if (joue || fini) image();
    }
    requestAnimationFrame(boucle);
  }
  const jouer = v => { joue = v; if (!v) { taire(); parle = false; } bouton(); };
  $('pp').onclick = () => { if (fini) { fini = false; joue = true; debut(0); bouton(); } else jouer(!joue); };
  const aller = i => { fini = false; joue = true; debut(Math.max(0, Math.min(N - 1, i))); bouton(); };
  $('pv').onclick = () => aller(t > 1500 ? k : k - 1); $('nx').onclick = () => aller(k + 1);
  $('len').onclick = () => { lent = !lent; $('len').classList.toggle('on', lent); toast(lent ? 'Ralenti' : 'Vitesse normale'); };
  if ($('vx')) { const v = () => { $('vx').textContent = S.voix ? '🔊' : '🔇'; $('vx').classList.toggle('on', !!S.voix); }; v(); $('vx').onclick = () => { S.voix = !S.voix; save(); v(); if (S.voix) aller(k); else { taire(); parle = false; } }; }
  boite.querySelectorAll('[data-s]').forEach(b => b.onclick = () => aller(+b.dataset.s));
  debut(0); bouton(); requestAnimationFrame(boucle);
}

/* ---------------- Écrans ---------------- */
const vues = () => CONDUITE.filter(l => S.cd && S.cd[l.id] != null).length;
function conduiteItem() {
  const n = vues(), T = CONDUITE.length;
  return `<button class="item" id="b-cond"><span class="badge">🚗</span><div class="bd"><div class="t">Créneau et conduite${n === 0 ? '<span class="tag new">Nouveau</span>' : n === T ? '<span class="tag ok">Terminé</span>' : ''}</div><div class="d">${n} / ${T} leçons · films, pratique guidée, simulateur</div><div class="bar ${n === T ? 'ok' : ''}"><i style="width:${n / T * 100}%"></i></div></div><span class="chev">›</span></button>`;
}
const etapesDe = l => [l.films && ['film', '👁', 'Regarde'], l.pts && ['lire', '📋', 'Lis'], l.jeu && ['aide', '🤝', 'Avec aide'], l.jeu && ['seul', '🎮', 'Tout seul'], ['quiz', '✅', 'Questions']].filter(Boolean);
const fait = (l, e) => e === 'quiz' ? S.cd[l.id] != null : !!(S.cv[l.id] || {})[e];
function noter(l, e) { (S.cv[l.id] = S.cv[l.id] || {})[e] = 1; save(); }
function conduiteListe() {
  sub(false); taire();
  let g = ''; const suite = CONDUITE.find(l => S.cd[l.id] == null);
  V.innerHTML = `<button class="back" id="bk">‹ Retour</button>
  <div class="head"><div class="k">Après le code</div><h1>Créneau et conduite</h1></div>
  <div class="card small mute"><b>Regarde</b> le film, refais <b>avec aide</b>, puis <b>tout seul</b>. Et entraîne-toi toujours en vrai avec ton moniteur.</div>
  ${CONDUITE.map(l => { const t = l.g !== g ? `<h2>${g = l.g}</h2>` : '', E = etapesDe(l); return `${t}<button class="item" data-cd="${l.id}"><span class="badge">${l.ic}</span><div class="bd"><div class="t">${l.n}${l === suite ? '<span class="tag new">À faire</span>' : S.cd[l.id] != null ? '<span class="tag ok">Vue</span>' : ''}</div><div class="d">${l.d}</div><div class="pts4">${E.map(e => `<i class="${fait(l, e[0]) ? 'on' : ''}"></i>`).join('')}</div></div><span class="chev">›</span></button>`; }).join('')}`;
  $('bk').onclick = () => history.back();
  V.querySelectorAll('[data-cd]').forEach(b => b.onclick = () => conduiteLecon(b.dataset.cd));
}
function conduiteLecon(id, ou) {
  sub(true); taire();
  const i = CONDUITE.findIndex(l => l.id === id), l = CONDUITE[i], E = etapesDe(l), e = ou || E[0][0], n = E.findIndex(x => x[0] === e), apres = E[n + 1], suiv = CONDUITE[i + 1];
  V.innerHTML = `<button class="back" id="bk">‹ Toutes les leçons</button><h1 class="ctitre">${l.ic} ${l.n}</h1>
  <div class="parcours">${E.map((x, j) => `<button data-e="${x[0]}" class="${x[0] === e ? 'on' : ''} ${fait(l, x[0]) ? 'ok' : ''}"><span>${fait(l, x[0]) && x[0] !== e ? '✓' : x[1]}</span>${j + 1}. ${x[2]}</button>`).join('')}</div>
  <div id="zone"></div>
  <button class="btn s" id="sv">${apres ? `Ensuite : ${apres[1]} ${apres[2]} ›` : suiv ? `Leçon suivante : ${suiv.n} ›` : 'Terminer'}</button>`;
  $('bk').onclick = conduiteListe;
  $('sv').onclick = () => apres ? conduiteLecon(id, apres[0]) : suiv ? conduiteLecon(suiv.id) : conduiteListe();
  V.querySelectorAll('[data-e]').forEach(b => b.onclick = () => conduiteLecon(id, b.dataset.e));
  const ok = () => { noter(l, e); $('sv').className = 'btn p'; const b = V.querySelector(`[data-e=${e}]`); b.classList.add('ok'); };
  if (fait(l, e)) $('sv').className = 'btn p';
  ({film: ecranFilm, lire: ecranLire, aide: l.jeu === 'patine' ? patine : guide, seul: l.jeu === 'patine' ? patine : simulateur, quiz: ecranQuiz})[e](l, ok, e === 'aide');
}
function ecranFilm(l, ok) {
  const z = $('zone');
  z.innerHTML = `${l.films.length > 1 ? `<div class="choixf">${l.films.map((f, i) => `<button data-f="${i}" class="${SCENES[f[0]].faux ? 'ko' : ''}">${SCENES[f[0]].faux ? '✗' : '▶'} ${f[1]}</button>`).join('')}</div>` : ''}<div class="card manoeuvre" id="film"></div>
   <div class="card memo"><b>🧠 À retenir</b><ul>${l.mem.map(m => `<li>${m}</li>`).join('')}</ul></div>`;
  const vus = {}, B = [...z.querySelectorAll('[data-f]')], bons = l.films.filter(f => !SCENES[f[0]].faux).length;
  const montrer = i => { taire(); B.forEach((b, j) => b.classList.toggle('on', j === i));
    film($('film'), l.films[i][0], () => { vus[i] = 1; if (l.films.every((f, j) => vus[j] || SCENES[f[0]].faux) || bons === 1) ok(); if (B[i + 1] && !vus[i + 1]) B[i + 1].classList.add('appel'); }); if (B[i]) B[i].classList.remove('appel'); };
  B.forEach((b, i) => b.onclick = () => montrer(i)); montrer(0);
}
function ecranLire(l, ok) {
  $('zone').innerHTML = l.pts.map(p => `<div class="card pasi"><span>${p[2]}</span><div><b>${p[0]}</b><p>${p[1]}</p></div></div>`).join(''); ok();
}
function ecranQuiz(l) {
  $('zone').innerHTML = l.q.map((q, k) => `<div class="card" data-q="${k}"><div class="qq" style="margin-top:0">${q[0]}</div><div class="choices">${q[1].map((o, j) => `<button class="choice" data-o="${j}"><span class="lt">${'ABCD'[j]}</span><span>${o}</span></button>`).join('')}</div><div class="rep"></div></div>`).join('');
  let faits = 0, justes = 0;
  V.querySelectorAll('[data-q]').forEach(c => c.querySelectorAll('.choice').forEach(b => b.onclick = () => {
    if (c.dataset.f) return; c.dataset.f = 1;
    const q = l.q[+c.dataset.q], ok = +b.dataset.o === q[2];
    c.querySelectorAll('.choice').forEach(x => x.classList.add(+x.dataset.o === q[2] ? 'good' : x === b ? 'bad' : 'dim'));
    c.querySelector('.rep').innerHTML = `<div class="fb ${ok ? 'ok' : 'ko'}"><b>${ok ? '✓ Bonne réponse' : '✗ Pas tout à fait'}</b>${q[3]}</div>`;
    faits++; if (ok) justes++;
    if (faits === l.q.length) { S.cd[l.id] = Math.max(justes, S.cd[l.id] || 0); S.days[dayNum()] = 1; save(); syncNow(); toast('✓ Leçon terminée'); $('sv').className = 'btn p'; }
  }));
}
function tenir(id, go, stop) { // bouton maintenu : doigt, souris ou clavier
  const b = $(id);
  b.onpointerdown = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} go(); };
  b.onpointerup = b.onpointercancel = b.onlostpointercapture = b.onblur = stop;
  b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(); } };
  b.onkeyup = stop; b.oncontextmenu = e => e.preventDefault();
}
const commandes = '<div class="volant">' + volantSVG + `<b id="vtxt">Volant droit</b><span class="cnt" id="choc"></span></div>
   <div class="gliss"><i id="cible" hidden>▼</i><input type="range" id="br" min="-${CAR.max}" max="${CAR.max}" value="0" aria-label="Volant, de gauche à droite"></div>
   <div class="gd"><span>↺ gauche</span><button class="lnk" id="dr">Volant droit</button><span>droite ↻</span></div>
   <div class="row"><button class="btn p tenir" id="re">⬇ Reculer</button><button class="btn p tenir" id="av">⬆ Avancer</button></div>`;

/* 2. Avec aide : chaque geste est demandé dans l'ordre ; la voiture s'arrête au bon repère */
function gestes(sc) {
  const L = []; monter(sc).forEach((s, k) => {
    if (s.e.o && (!s.e.d || k > 1 && s.e.o.length > 2)) L.push({f: 'oeil', o: s.e.o, k});
    if (s.br !== s.br0) L.push({f: 'volant', s: s.br, k});
    if (s.e.d) L.push({f: 'roule', d: Math.sign(s.e.d), k});
  }); return L;
}
function guide(l, ok) {
  const sc = SCENES[l.films[0][0]], F = monter(sc), G = gestes(sc);
  $('zone').innerHTML = `<div class="consigne" id="cons" aria-live="polite"></div><div class="card manoeuvre">${sceneSVG(sc)}<div class="yeuxb" id="yb"></div><div id="cmds">${commandes}</div></div>`;
  const svg = V.querySelector('.scene'), br = $('br'); let n = -1, g, i = 0, v = 0, last = 0, bloc = 0;
  $('trace').setAttribute('points', F.flatMap(s => s.pts).map(p => p.x.toFixed(0) + ',' + p.y.toFixed(0)).join(' '));
  const dir = s => s ? (Math.abs(s) > 20 ? 'à fond ' : 'un tout petit peu ') + (s > 0 ? 'à droite' : 'à gauche') : 'tout droit';
  const dit = (t, x, c) => { $('cons').className = 'consigne ' + (c || ''); $('cons').innerHTML = `<b>${t}</b>${x ? `<span>${x}</span>` : ''}`; };
  const conseil = x => { dit(g.titre, '✋ ' + x, 'non'); if (navigator.vibrate) navigator.vibrate(60); };
  function suivant() {
    g = G[++n]; v = 0; i = 0; bloc = 0; $('yb').innerHTML = ''; $('cible').hidden = true; ['re', 'av', 'dr'].forEach(b => $(b).classList.remove('appel'));
    $('choc').textContent = Math.min(n + 1, G.length) + '/' + G.length;
    if (!g) { regarder(); dit('🎉 Bravo, manœuvre réussie !', 'Tu connais l\'ordre des gestes. Refais-la une fois, puis essaie tout seul.', 'oui'); ok(); $('yb').innerHTML = '<button id="enc">↻ Refaire avec aide</button>'; $('enc').onclick = () => guide(l, ok); return; }
    $('cmds').hidden = g.f === 'oeil'; // une seule chose à faire à la fois
    const s = F[g.k]; regarder(g.f === 'roule' ? s.e.o : [], s.e.cl); poser(s.pts[0], +br.value);
    if (g.f === 'oeil') {
      const vu = new Set(); g.titre = '👁 Regarde partout'; dit(g.titre, 'Touche chaque endroit à contrôler.');
      $('yb').innerHTML = g.o.map(o => `<button data-y="${o}">👁 ${REGARDS[o][0]}</button>`).join('');
      const moi = g; $('yb').querySelectorAll('button').forEach(b => b.onclick = () => { if (g !== moi) return; vu.add(b.dataset.y); b.classList.add('ok'); regarder([b.dataset.y], s.e.cl); if (vu.size === g.o.length) setTimeout(() => { if (g === moi && svg.isConnected) suivant(); }, 700); });
    } else if (g.f === 'volant') {
      g.titre = '🛞 Volant ' + dir(g.s); dit(g.titre, 'Voiture arrêtée. Amène le curseur sous la flèche ▼.');
      $('cible').hidden = false; $('cible').style.left = `calc(${(g.s + CAR.max) / (2 * CAR.max) * 100}% + ${(-g.s / CAR.max * 10).toFixed(0)}px)`; if (!g.s) $('dr').classList.add('appel');
      if (Math.abs(+br.value - g.s) <= 3) suivant();
    } else { g.titre = g.d < 0 ? '⬇ Maintiens Reculer' : '⬆ Maintiens Avancer'; dit(g.titre, s.e.x); $(g.d < 0 ? 're' : 'av').classList.add('appel'); }
  }
  br.oninput = () => {
    const p = F[(g || G[G.length - 1]).k].pts;
    if (g && g.f === 'volant') { poser(p[0], +br.value); if (Math.abs(+br.value - g.s) <= 3) { br.value = g.s; poser(p[0], g.s); suivant(); } }
    else { br.value = F[(g || G[G.length - 1]).k].br * (g && g.f === 'oeil' ? 0 : 1) || (g && g.f === 'oeil' ? F[g.k].br0 : 0); if (g) conseil('Pas encore le volant : fais d\'abord ce geste.'); }
  };
  $('dr').onclick = () => { if (g && g.f === 'volant') { br.value = 0; br.oninput(); if (g && g.f === 'volant' && g.s) conseil('Ici, il faut tourner ' + dir(g.s) + '.'); } };
  function pas(t) {
    if (!v || !g || !svg.isConnected) return;
    i += 130 * Math.min(.05, (t - last) / 1000) / 4; last = t; const P = F[g.k].pts;
    poser(P[Math.min(P.length - 1, Math.round(i))], F[g.k].br);
    if (i >= P.length - 1) { dit('✋ Stop ! Bon repère.', F[g.k].e.t, 'oui'); bloc = 1; v = 0; if (navigator.vibrate) navigator.vibrate(40); const moi = g; setTimeout(() => { if (g === moi && svg.isConnected) suivant(); }, 900); return; }
    requestAnimationFrame(pas);
  }
  const go = d => { if (!g || v || bloc) return; if (g.f !== 'roule') return conseil(g.f === 'oeil' ? 'Ne bouge pas avant d\'avoir regardé !' : 'Tourne d\'abord le volant.'); if (g.d !== d) return conseil('Dans l\'autre sens !'); v = d; last = performance.now(); requestAnimationFrame(pas); };
  tenir('re', () => go(-1), () => { v = 0; }); tenir('av', () => go(1), () => { v = 0; });
  suivant();
}
/* 3. Tout seul : conduite libre, chocs comptés */
function simulateur(l, ok) {
  const sc = SCENES[l.films[0][0]];
  $('zone').innerHTML = `<div class="consigne"><b>🎮 Amène la voiture dans la zone verte</b><span>Bien droite${l.id === 'demitour' ? ', dans l\'autre sens' : ''}. Tourne le volant, puis maintiens Reculer ou Avancer.</span></div>
  <div class="card manoeuvre">${sceneSVG(sc)}${commandes}</div><div id="fin"></div><button class="btn g" id="rz">↻ Recommencer</button>`;
  let p, chocs, v = 0, last = 0, bloque = false; const svg = V.querySelector('.scene'), br = $('br');
  const maj = () => { poser(p, +br.value); $('choc').textContent = chocs + (chocs > 1 ? ' chocs' : ' choc'); };
  function stop() {
    if (!v) return; v = 0; bloque = false; $('caisse').setAttribute('fill', '#4f7bff');
    if (gare(p, sc)) { ok(); $('fin').innerHTML = `<div class="fb ok"><b>🎉 Bien garé !</b>${chocs ? 'Chocs : ' + chocs + '. Recommence pour viser zéro.' : 'Sans aucun choc. Refais-le une deuxième fois pour bien retenir.'}</div>`; $('fin').scrollIntoView({block: 'nearest', behavior: 'smooth'}); }
    else if (chocs >= 3) { $('fin').innerHTML = '<div class="fb ko"><b>C\'est normal de toucher au début</b>Refais une fois « Avec aide » pour revoir l\'ordre des gestes. <button class="lnk" id="rev">🤝 Avec aide</button></div>'; $('rev').onclick = () => conduiteLecon(l.id, 'aide'); }
  }
  function pas(t) {
    if (!v || !svg.isConnected) return;
    const n = avance(p, +br.value, v * 120 * Math.min(.05, (t - last) / 1000)); last = t;
    if (touche(n, sc)) { if (!bloque) { bloque = true; chocs++; $('caisse').setAttribute('fill', '#e23b3b'); if (navigator.vibrate) navigator.vibrate(80); } } else p = n;
    maj(); requestAnimationFrame(pas);
  }
  const go = s => { if (v) return; v = s; $('fin').innerHTML = ''; last = performance.now(); requestAnimationFrame(pas); };
  const reset = () => { p = sc.dep; chocs = 0; v = 0; br.value = 0; $('fin').innerHTML = ''; maj(); };
  tenir('re', () => go(-1), stop); tenir('av', () => go(1), stop);
  br.oninput = maj; $('dr').onclick = () => { br.value = 0; maj(); }; $('rz').onclick = reset; reset();
}
/* Embrayage : démarrer sur le plat ou en côte, avec ou sans aide */
function patine(l, ok, aide) {
  const pente = l.id === 'cote' ? 1 : 0, gmin = pente ? 1500 : 1150;
  $('zone').innerHTML = `<div class="consigne" id="cons" aria-live="polite"></div><div class="card manoeuvre">${cabineSVG({cab: {p: pente}})}
   <div class="pied"><label for="cu">🦶 Embrayage<small>à fond → lâché</small></label><span class="gz">${aide ? '<i></i>' : ''}<input type="range" id="cu" min="0" max="100" value="0"></span></div>
   <div class="pied"><label for="cz">👟 Gaz<small>rien → fort</small></label><span class="gz"><input type="range" id="cz" min="0" max="100" value="0"></span></div>
   <div class="row"><button class="btn s" id="fm">Desserrer le frein à main</button><button class="btn s tenir" id="fr">Frein</button></div></div><button class="btn s" id="rz">↻ Recommencer</button>`;
  const svg = V.querySelector('.scene'); let m, fini, last = 0, msg = '';
  const dit = (t, x, c) => { const h = `<b>${t}</b><span>${x}</span>`; if (msg !== h) { msg = h; $('cons').className = 'consigne ' + (c || ''); $('cons').innerHTML = h; } };
  const reset = () => { m = {u: 0, gaz: 0, fm: 1, fr: 0, pente, rpm: 800, v: 0, x: 0}; fini = 0; $('cu').value = $('cz').value = 0; bouton(); };
  const bouton = () => { $('fm').textContent = m.fm ? 'Desserrer le frein à main' : 'Serrer le frein à main'; };
  function parler() {
    ['cu', 'cz', 'fm'].forEach(i => $(i).classList.remove('appel'));
    if (fini) return;
    if (!aide) return dit(pente ? '⛰️ Démarre sans reculer' : '🔑 Démarre sans caler', 'Première enclenchée, frein à main serré. À toi !');
    const zone = m.u >= PATINE[0] + .03 && m.u <= PATINE[1] + .02;
    if (m.fm && m.rpm < gmin && !zone) { $('cz').classList.add('appel'); return dit('1. Un peu de gaz', pente ? 'Pousse jusqu\'à la moitié : en côte, il en faut plus.' : 'Pousse un peu le curseur Gaz.'); }
    if (m.fm && m.u > PATINE[1] + .02) { $('cu').classList.add('appel'); return dit('✋ Trop haut', 'Reviens doucement dans la zone verte.', 'non'); }
    if (m.fm && !zone) { $('cu').classList.add('appel'); return dit('2. Remonte l\'embrayage', 'Doucement, et arrête-toi dans la zone verte.'); }
    if (m.fm) { $('fm').classList.add('appel'); return dit('3. Frein à main', 'L\'avant se soulève : le moteur est prêt. Desserre.', 'oui'); }
    if (m.x < 45 && zone) return dit('4. Garde ton pied là…', 'La voiture part toute seule. Attends une seconde.', 'oui');
    $('cu').classList.add('appel'); dit('5. Lâche doucement', 'Remonte l\'embrayage lentement jusqu\'au bout.');
  }
  function fin(t, x, bon) { fini = 1; dit(t, x, bon ? 'oui' : 'non'); if (bon) ok(); else if (navigator.vibrate) navigator.vibrate(80); }
  function boucle(n) {
    if (!svg.isConnected) return;
    const dt = last ? Math.min(.05, (n - last) / 1000) : 0; last = n;
    if (!fini) {
      m.u = +$('cu').value / 100; m.gaz = +$('cz').value / 100; moteur(m, dt);
      if (m.cale) fin('💥 Calé !', m.gaz < .15 ? 'Il manquait du gaz. Recommence : gaz d\'abord, puis embrayage.' : 'Embrayage lâché trop vite. Arrête-toi une seconde dans la zone verte.');
      else if (m.x < -110) fin('⚠️ La voiture a reculé', 'Desserre le frein à main seulement quand l\'embrayage est dans la zone verte.');
      else if (m.x > 250) { if (m.u > .9) fin('🎉 Démarrage réussi !', aide ? 'Refais-le deux ou trois fois, puis essaie tout seul.' : 'Sans caler, sans aide : c\'est le bon geste.', 1); else m.x = 250; }
      parler();
    }
    poserCabine({e: 1 - m.u, f: m.fr, a: m.gaz, h: m.fm, g: 1, x: Math.max(-110, m.x), r: m.rpm, p: pente});
    svg.classList.toggle('secoue', !!m.cale); requestAnimationFrame(boucle);
  }
  $('fm').onclick = () => { if (fini) return; if (aide && m.fm && !(m.u >= PATINE[0] + .03 && m.u <= PATINE[1] + .02)) return toast('Attends la zone verte'); m.fm = m.fm ? 0 : 1; bouton(); };
  tenir('fr', () => { m.fr = 1; }, () => { m.fr = 0; }); $('rz').onclick = reset; reset(); requestAnimationFrame(boucle);
}
