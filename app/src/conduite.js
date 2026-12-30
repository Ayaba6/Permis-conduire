'use strict';
/* =====================================================================
   Créneau et conduite : leçons, manœuvres animées et simulateur.
   Chargé avant app.js (utilise V, S, sub, save, toast… au moment du clic).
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
function coins(p) {
  const t = p.t * RAD, f = [Math.sin(t), -Math.cos(t)], r = [Math.cos(t), Math.sin(t)], w = CAR.l / 2;
  return [[CAR.emp + CAR.av, -w], [CAR.emp + CAR.av, w], [-CAR.ar, w], [-CAR.ar, -w]].map(([a, b]) => [p.x + f[0] * a + r[0] * b, p.y + f[1] * a + r[1] * b]);
}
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

/* ---------------- Manœuvres ---------------- */
const M = CAR.max;
const SCENES = {
  marche: {
    vb: [0, 0, 1500, 560], dep: {x: 1050, y: 280, t: 90}, zone: {x: 60, y: 140, w: 670, h: 280, t: 90},
    obs: [{x: -60, y: 100, w: 1620, h: 20, k: 'mur'}, {x: -60, y: 440, w: 1620, h: 20, k: 'mur'}, {x: -60, y: 100, w: 70, h: 360, k: 'mur'}, {x: 1560, y: 0, w: 40, h: 560, k: 'mur'}],
    etapes: [
      {s: 0, d: 0, t: 'Regarde partout', x: 'Rétroviseurs, angles morts, puis lunette arrière. Embrayage enfoncé, passe la marche arrière.'},
      {s: 0, d: -350, t: 'Recule très lentement', x: 'Relâche doucement jusqu\'au point de patinage. Volant droit, regarde loin derrière toi par la lunette arrière.'},
      {s: 10, d: -120, t: 'Corrige un peu, tôt', x: 'La voiture dévie ? Tourne un tout petit peu le volant du côté où tu veux envoyer l\'arrière.'},
      {s: -10, d: -120, t: 'Remets-toi droit', x: 'Contre-braque d\'autant pour redevenir parallèle, puis remets les roues droites.'},
      {s: 0, d: -110, t: 'Arrête-toi', x: 'Embrayage, frein, point mort, frein à main.'}],
  },
  creneau: {
    vb: [0, 110, 1500, 650], dep: {x: 1070, y: 365, t: 90}, zone: {x: 385, y: 495, w: 615, h: 205, t: 90},
    obs: [{x: 1000, y: 515, w: 400, h: 170, k: 'auto'}, {x: -20, y: 515, w: 400, h: 170, k: 'auto'}, {x: -100, y: 702, w: 1700, h: 60, k: 'trottoir'}, {x: -100, y: 60, w: 1700, h: 40, k: 'mur'}, {x: -160, y: 60, w: 60, h: 700, k: 'mur'}, {x: 1600, y: 60, w: 60, h: 700, k: 'mur'}],
    etapes: [
      {s: 0, d: 0, t: 'Place-toi à côté', x: 'Clignotant à droite. Avance parallèle à la voiture de devant, à environ 60 cm, et arrête-toi quand les deux arrières sont alignés.'},
      {s: 0, d: 0, t: 'Contrôle autour de toi', x: 'Rétroviseurs, angles morts, lunette arrière : attention aux motos et aux piétons. Passe la marche arrière.'},
      {s: 0, d: -65, t: 'Recule droit, juste un peu', x: 'Arrête-toi quand tes roues arrière sont au niveau du pare-chocs arrière de la voiture d\'à côté. Si tu braques trop tôt, tu risques de l\'accrocher.'},
      {s: M, d: -arc(40), t: 'Braque à fond à droite et recule', x: 'Très lentement, jusqu\'à être bien en biais (environ 40 à 45°). Ton avant gauche déborde sur la route : regarde si quelqu\'un arrive. Repère : dans le rétro gauche, tu vois toute la face avant de la voiture de derrière.'},
      {s: 0, d: -117, t: 'Roues droites, recule', x: 'Remets le volant droit et recule jusqu\'à ce que ton avant droit soit prêt à passer derrière la voiture de devant.'},
      {s: -M, d: -arc(40), t: 'Braque à fond à gauche et recule', x: 'L\'avant rentre dans la place. Surveille l\'avant droit, puis l\'arrière. Arrête-toi dès que tu es parallèle au trottoir.'},
      {s: 0, d: 45, t: 'Redresse et centre-toi', x: 'Roues droites, avance un peu pour laisser de la place devant et derrière. Point mort, frein à main, clignotant coupé.'}],
  },
  bataille: {
    vb: [0, 120, 1500, 960], dep: {x: 675 + RAY, y: 400, t: 90}, zone: {x: 550, y: 560, w: 250, h: 500, t: 0},
    obs: [{x: 340, y: 610, w: 170, h: 400, k: 'auto'}, {x: 840, y: 610, w: 170, h: 400, k: 'auto'}, {x: 1090, y: 610, w: 170, h: 400, k: 'auto'}, {x: -100, y: 1062, w: 1700, h: 40, k: 'trottoir'}, {x: -100, y: 90, w: 1700, h: 40, k: 'mur'}, {x: -160, y: 90, w: 60, h: 1000, k: 'mur'}, {x: 1600, y: 90, w: 60, h: 1000, k: 'mur'}],
    lignes: [[300, 560, 300, 1060], [550, 560, 550, 1060], [800, 560, 800, 1060], [1050, 560, 1050, 1060], [1300, 560, 1300, 1060]],
    etapes: [
      {s: 0, d: 0, t: 'Dépasse la place', x: 'Clignotant à droite. Avance bien écarté des voitures garées (1 m ou plus) et dépasse la place, pour que tes roues arrière soient au-delà.'},
      {s: 0, d: 0, t: 'Contrôle autour de toi', x: 'Rétroviseurs, angles morts, lunette arrière. Laisse passer piétons et motos, puis passe la marche arrière.'},
      {s: M, d: -arc(90), t: 'Braque à fond à droite et recule', x: 'L\'arrière rentre dans la place. Garde le même espace des deux côtés grâce aux rétroviseurs. Si ça serre : stop, avance un peu et corrige.'},
      {s: 0, d: -(960 - 400 - RAY), t: 'Redresse et recule tout droit', x: 'Dès que tu es parallèle aux lignes, roues droites. Recule jusqu\'au fond, sans dépasser. Point mort, frein à main.'}],
  },
  demitour: {
    vb: [0, 60, 1300, 780], dep: {x: 440, y: 680, t: 90}, zone: {x: 0, y: 102, w: 1300, h: 348, t: -90},
    obs: [{x: -200, y: 60, w: 1700, h: 40, k: 'trottoir'}, {x: -200, y: 800, w: 1700, h: 40, k: 'trottoir'}, {x: -260, y: 0, w: 60, h: 900, k: 'mur'}, {x: 1500, y: 0, w: 60, h: 900, k: 'mur'}],
    lignes: [[0, 450, 1300, 450, 1]],
    etapes: [
      {s: 0, d: 0, t: 'Range-toi à droite et contrôle', x: 'Choisis un endroit visible de loin, où le demi-tour est permis. Regarde devant, derrière et l\'angle mort gauche. Clignotant à gauche.'},
      {s: -M, d: arc(60), t: '1er temps : avance à gauche', x: 'Lentement, volant à fond à gauche. Arrête-toi avant le trottoir d\'en face.'},
      {s: M, d: -arc(30), t: '2e temps : recule à droite', x: 'Regarde des deux côtés et derrière. Volant à fond à droite, recule sans toucher l\'autre bord.'},
      {s: -M, d: arc(90), t: '3e temps : repars à gauche', x: 'Contrôle encore, volant à fond à gauche, avance et prends ta voie de droite. Redresse le volant.'}],
  },
};
function trajet(sc) { // pose de départ et points de chaque étape
  let p = sc.dep; const out = [];
  for (const e of sc.etapes) {
    const n = Math.ceil(Math.abs(e.d) / 4), pts = [p];
    for (let i = 0; i < n; i++) { p = avance(p, e.s, e.d / n); pts.push(p); }
    out.push(pts);
  }
  return out;
}

/* ---------------- Leçons ---------------- */
const CONDUITE = [
  {id: 'poste', g: 'Avant de démarrer', ic: '💺', n: 'S\'installer au volant', d: 'Siège, volant, rétros, ceinture',
    pts: [['Siège', 'Règle la distance : embrayage enfoncé à fond, ta jambe gauche reste un peu pliée.'], ['Dossier et volant', 'Dos bien appuyé. Bras tendu, ton poignet arrive en haut du volant. Pour conduire, mains à « 9 h 15 ».'], ['Rétroviseurs', 'Intérieur : toute la lunette arrière. Extérieurs : un petit bout de ta voiture, le reste sur la route.'], ['Ceinture', 'Pour toi et pour tous les passagers, sur l\'os du bassin et l\'épaule.'], ['Avant le contact', 'Portières fermées, frein à main serré, point mort.']],
    q: [['Tu règles les rétroviseurs…', ['avant le siège', 'après le siège', 'en roulant'], 1, 'Si tu bouges le siège, ta vue change : règle le siège d\'abord, les rétros ensuite.'], ['Embrayage enfoncé à fond, ta jambe gauche doit être…', ['complètement tendue', 'un peu pliée', 'collée au volant'], 1, 'Une jambe un peu pliée garde de la force et de la précision.']]},
  {id: 'demarrer', g: 'Avant de démarrer', ic: '🔑', n: 'Démarrer sans caler', d: 'Embrayage et point de patinage',
    pts: [['Les 3 pédales', 'À gauche l\'embrayage (pied gauche). Au milieu le frein, à droite l\'accélérateur (pied droit pour les deux).'], ['Prépare', 'Embrayage à fond, contact, première vitesse.'], ['Cherche le point de patinage', 'Remonte l\'embrayage doucement : le moteur change de bruit et l\'avant se soulève un peu. Ne bouge plus ton pied.'], ['Contrôle et pars', 'Rétros, clignotant, angle mort. Desserre le frein à main, accélère un peu, puis relâche l\'embrayage lentement.'], ['Tu cales ?', 'Pas de panique : frein, embrayage, point mort, redémarre. Caler arrive à tout le monde.']],
    q: [['Tu cales le plus souvent parce que…', ['tu relâches l\'embrayage trop vite', 'tu regardes trop loin', 'le clignotant est mis'], 0, 'Relâche l\'embrayage lentement, surtout au point de patinage.'], ['Juste avant de quitter le trottoir, tu regardes…', ['le compteur', 'l\'angle mort', 'le levier de vitesse'], 1, 'Une moto peut être cachée dans l\'angle mort : tourne la tête.']]},
  {id: 'vitesses', g: 'Avant de démarrer', ic: '⚙️', n: 'Passer les vitesses et freiner', d: 'Monter, rétrograder, s\'arrêter',
    pts: [['Monter une vitesse', 'Lâche l\'accélérateur, embrayage à fond, change de rapport, relâche en douceur, accélère.'], ['Écoute le moteur', 'Il crie : monte une vitesse. Il tremble : descends une vitesse.'], ['Ralentir', 'Freine d\'abord, puis rétrograde. Freine en ligne droite, avant le virage, pas dedans.'], ['S\'arrêter', 'Freine, et enfonce l\'embrayage juste avant l\'arrêt pour ne pas caler.'], ['Descente', 'Garde une vitesse basse : le moteur retient la voiture et les freins chauffent moins.']],
    q: [['Le moteur tremble et n\'avance plus bien :', ['je descends une vitesse', 'je monte une vitesse', 'je mets le point mort'], 0, 'Le moteur manque de force : un rapport plus bas l\'aide.'], ['Avant un virage serré, je freine…', ['dans le virage', 'avant le virage', 'après le virage'], 1, 'Freiner dans le virage peut faire glisser la voiture.']]},
  {id: 'marche', g: 'Créneau et manœuvres', ic: '⬅️', n: 'Marche arrière en ligne droite', d: 'La base de toutes les manœuvres', sc: 'marche',
    err: ['Aller trop vite : la vitesse se règle avec l\'embrayage.', 'Donner de grands coups de volant.', 'Regarder seulement les rétroviseurs.'],
    q: [['En marche arrière, si tu tournes le volant à droite, l\'arrière va…', ['à droite', 'à gauche', 'tout droit'], 0, 'L\'arrière va du côté où tu tournes le volant.'], ['La bonne allure pour reculer :', ['l\'allure d\'un homme qui marche, ou moins', '20 km/h', 'le plus vite possible'], 0, 'Lentement, tu as le temps de voir et de corriger.']]},
  {id: 'creneau', g: 'Créneau et manœuvres', ic: '🅿️', n: 'Le créneau', d: 'Se garer entre deux voitures', sc: 'creneau',
    err: ['Partir trop près ou trop loin de la voiture de devant.', 'Braquer trop tôt : ton avant droit ou ton côté accroche la voiture de devant.', 'Tourner le volant avant d\'avoir commencé à regarder autour.', 'Redresser trop tard : la roue arrière touche le trottoir.', 'Oublier de surveiller l\'avant droit au moment de contre-braquer.'],
    q: [['Place à droite : au premier recul, tu braques…', ['à fond à gauche', 'à fond à droite', 'pas du tout'], 1, 'À droite, pour envoyer l\'arrière vers la place.'], ['La voiture est en biais dans la place. Ensuite tu…', ['braques à gauche en reculant', 'braques encore à droite', 'avances à fond'], 0, 'Contre-braquer fait rentrer l\'avant dans la place.'], ['Une moto arrive pendant ta manœuvre :', ['je me dépêche', 'je m\'arrête et je la laisse passer', 'je klaxonne et je continue'], 1, 'Celui qui manœuvre laisse passer les autres.']]},
  {id: 'bataille', g: 'Créneau et manœuvres', ic: '🚗', n: 'La bataille en marche arrière', d: 'Se garer entre deux lignes', sc: 'bataille',
    err: ['Ne pas dépasser assez la place avant de reculer.', 'Passer trop près des voitures garées au départ.', 'Refuser de corriger : avancer un peu pour se replacer vaut mieux que toucher.'],
    q: [['Pourquoi se garer en marche arrière ?', ['pour repartir en voyant bien', 'pour user moins de carburant', 'c\'est toujours obligatoire'], 0, 'Tu repars en marche avant, avec une bonne vue sur les piétons et les motos.'], ['Un côté est trop serré pendant le recul :', ['je force', 'je m\'arrête et j\'avance pour corriger', 'je sors de la voiture en laissant le moteur tourner'], 1, 'Corriger calmement est normal et bien plus sûr.']]},
  {id: 'demitour', g: 'Créneau et manœuvres', ic: '🔄', n: 'Le demi-tour en 3 temps', d: 'Sur une route étroite', sc: 'demitour',
    err: ['Le faire dans un virage, en haut d\'une côte ou là où un panneau l\'interdit.', 'Oublier de contrôler entre chaque temps.', 'Monter sur le trottoir.'],
    q: [['Où ne faut-il jamais faire demi-tour ?', ['dans une rue calme et droite', 'dans un virage ou en haut d\'une côte', 'sur une place vide'], 1, 'Les autres ne te voient pas arriver.'], ['Entre deux temps, tu…', ['contrôles des deux côtés', 'accélères', 'coupes le moteur'], 0, 'Tu barres la route : regarde à chaque fois.']]},
  {id: 'cote', g: 'Créneau et manœuvres', ic: '⛰️', n: 'Le démarrage en côte', d: 'Repartir sans reculer',
    pts: [['Arrêté dans la côte', 'Frein à main bien serré, première vitesse, embrayage à fond.'], ['Contrôle', 'Rétros, clignotant si tu quittes le bord, angle mort.'], ['Un peu plus de gaz', 'Accélère un peu plus que sur le plat, et remonte l\'embrayage jusqu\'au point de patinage : l\'avant se soulève.'], ['Libère le frein à main', 'La voiture ne recule pas ? Desserre complètement et avance.'], ['Elle recule ?', 'Frein tout de suite, frein à main, et recommence calmement.']],
    q: [['Dans la côte, tu desserres le frein à main…', ['avant de toucher l\'embrayage', 'au point de patinage', 'une fois arrivé en haut'], 1, 'Au point de patinage, le moteur retient déjà la voiture.'], ['La voiture recule vers celle de derrière :', ['je freine', 'je mets le point mort', 'je klaxonne'], 0, 'On arrête d\'abord la voiture, on recommence ensuite.']]},
  {id: 'controles', g: 'Conduire en circulation', ic: '👀', n: 'Regarder et se faire comprendre', d: 'Rétros, clignotant, angle mort',
    pts: [['Toujours le même ordre', 'Rétro intérieur, rétro extérieur, clignotant, angle mort, puis j\'agis.'], ['L\'angle mort', 'Les rétros ne montrent pas tout. Tourne la tête une demi-seconde, surtout à cause des motos et des vélos.'], ['Regarde loin', 'La voiture va là où vont tes yeux. Regarde au bout de la rue, pas devant le capot.'], ['Garde tes distances', 'Compte au moins 2 secondes avec le véhicule de devant. Double ce temps sous la pluie ou dans la poussière.'], ['Clignotant', 'Assez tôt pour prévenir, et coupé une fois la manœuvre finie.']],
    q: [['Le clignotant te donne-t-il la priorité ?', ['oui', 'non'], 1, 'Il prévient les autres, mais tu dois quand même vérifier et céder.'], ['La distance minimale avec le véhicule de devant :', ['2 secondes', 'une demi-seconde', 'aucune en ville'], 0, 'Choisis un poteau et compte « un, deux » quand la voiture de devant le passe.']]},
  {id: 'tourner', g: 'Conduire en circulation', ic: '↪️', n: 'Tourner et passer un carrefour', d: 'Droite, gauche, giratoire',
    pts: [['Approche', 'Lis les panneaux et les feux, ralentis, passe une vitesse plus basse.'], ['Tourner à droite', 'Serre à droite, contrôle l\'angle mort droit (motos, vélos), laisse passer les piétons.'], ['Tourner à gauche', 'Place-toi à gauche de ta voie, laisse passer ceux qui viennent en face, puis tourne.'], ['Giratoire', 'Lis le panneau à l\'entrée : avec un « cédez le passage », tu laisses passer ceux qui tournent déjà. Clignotant à droite avant de sortir.'], ['Feu orange', 'Arrête-toi, sauf si tu es trop près pour freiner sans danger.']],
    q: [['Tu tournes à gauche, une voiture arrive en face et va tout droit :', ['je passe vite', 'je la laisse passer', 'elle doit s\'arrêter'], 1, 'Celui qui tourne à gauche coupe la route de l\'autre : il cède.'], ['Pour sortir d\'un giratoire :', ['clignotant à droite', 'clignotant à gauche', 'feux de détresse'], 0, 'Tu préviens ceux qui attendent pour entrer.']]},
  {id: 'depasser', g: 'Conduire en circulation', ic: '⏩', n: 'Dépasser sans danger', d: 'Quand, comment, et quand renoncer',
    pts: [['Est-ce permis ?', 'Pas de ligne continue, pas de panneau d\'interdiction, bonne vue loin devant. Au moindre doute, reste derrière.'], ['Contrôle', 'Personne en face, personne qui te dépasse déjà. Clignotant à gauche, angle mort.'], ['Écarte-toi', 'Laisse au moins 1 m avec une moto, un vélo, un piéton ou une charrette. Plus hors de la ville.'], ['Rabats-toi', 'Quand tu vois le véhicule dépassé dans ton rétro intérieur : clignotant à droite, angle mort, retour à droite.'], ['On te dépasse ?', 'Serre à droite et n\'accélère pas.']],
    q: [['Tu arrives en haut d\'une côte derrière un camion lent :', ['je dépasse', 'j\'attends de voir loin devant', 'je klaxonne et je passe'], 1, 'Tu ne vois pas ce qui arrive en face.'], ['Un véhicule te dépasse :', ['j\'accélère', 'je serre à droite sans accélérer', 'je me mets au milieu'], 1, 'Aide-le à finir vite : c\'est plus sûr pour tous.']]},
  {id: 'examen', g: 'Conduire en circulation', ic: '🏁', n: 'Le jour de l\'examen', d: 'Garder son calme et montrer qu\'on contrôle',
    pts: [['Avant de monter', 'Dors bien, arrive en avance, prends tes papiers. Fais le tour de la voiture.'], ['Installe-toi sans te presser', 'Siège, rétros, ceinture : l\'examinateur te regarde déjà.'], ['Montre tes contrôles', 'Bouge vraiment la tête vers les rétros et l\'angle mort, pour que ça se voie.'], ['Va lentement au créneau', 'Une correction faite calmement vaut mieux qu\'un choc sur un piquet.'], ['Une erreur ?', 'Corrige et continue. Ne pense plus à ce qui est passé.'], ['Demande à ton moniteur', 'Les règles précises de l\'épreuve (nombre d\'essais, distances, fautes éliminatoires) dépendent du centre.']],
    q: [['Tu as calé pendant l\'épreuve :', ['je sors de la voiture', 'je freine, je redémarre calmement', 'je m\'excuse sans rien faire'], 1, 'Garde ton calme et refais la procédure.'], ['Pour que l\'examinateur voie tes contrôles :', ['je bouge la tête', 'je bouge seulement les yeux', 'je lui demande de regarder'], 0, 'Un contrôle qui ne se voit pas peut être compté comme oublié.']]},
];

/* ---------------- Dessin ---------------- */
function sceneSVG(sc) {
  const [x, y, w, h] = sc.vb, z = sc.zone;
  const autos = sc.obs.filter(o => o.k === 'auto').map(o => {
    const lg = o.w > o.h;
    return `<g><rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="42" fill="#8d97aa"/><rect x="${o.x + (lg ? 90 : 18)}" y="${o.y + (lg ? 18 : 90)}" width="${lg ? o.w - 170 : o.w - 36}" height="${lg ? o.h - 36 : o.h - 170}" rx="26" fill="#6b7487"/></g>`;
  }).join('');
  return `<svg class="scene" viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="Vue du dessus de la manœuvre">
   <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#3b4252"/>
   <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="12" fill="#34c26b" fill-opacity=".2" stroke="#34c26b" stroke-width="6" stroke-dasharray="26 18" id="zone"/>
   ${(sc.lignes || []).map(l => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="#fff" stroke-width="9" ${l[4] ? 'stroke-dasharray="60 45"' : ''}/>`).join('')}
   ${sc.obs.filter(o => o.k === 'trottoir').map(o => `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="#c9b79a"/>`).join('')}
   ${sc === SCENES.marche ? [110, 450].map(cy => [80, 330, 580, 830, 1080, 1330].map(cx => `<circle cx="${cx}" cy="${cy}" r="15" fill="#f5b301"/>`).join('')).join('') : ''}
   ${autos}<polyline id="trace" fill="none" stroke="#ffd400" stroke-width="8" stroke-dasharray="4 20" stroke-linecap="round"/>
   <g id="car"><g fill="#11151f"><rect x="-90" y="-22" width="22" height="66" rx="8"/><rect x="68" y="-22" width="22" height="66" rx="8"/>
     <g class="rv" transform="translate(-79 -250)"><rect x="-13" y="-34" width="26" height="68" rx="8"/></g><g class="rv" transform="translate(79 -250)"><rect x="-13" y="-34" width="26" height="68" rx="8"/></g></g>
    <rect x="-79" y="-330" width="158" height="400" rx="44" fill="#4f7bff" id="caisse"/>
    <path d="M-60 -205 Q0 -245 60 -205 L52 -150 L-52 -150Z" fill="#dbe6ff"/><path d="M-52 -10 L52 -10 L58 30 Q0 48 -58 30Z" fill="#b5c6f2"/>
    <rect x="-70" y="-324" width="34" height="16" rx="6" fill="#fff6c2"/><rect x="36" y="-324" width="34" height="16" rx="6" fill="#fff6c2"/>
    <rect x="-70" y="54" width="34" height="13" rx="5" fill="#e23b3b"/><rect x="36" y="54" width="34" height="13" rx="5" fill="#e23b3b"/></g></svg>`;
}
const volantSVG = '<svg viewBox="0 0 60 60" id="volant" aria-hidden="true"><circle cx="30" cy="30" r="25" fill="none" stroke="currentColor" stroke-width="6"/><path d="M6 30H54M30 30V54" stroke="currentColor" stroke-width="6"/><circle cx="30" cy="30" r="7" fill="currentColor"/><circle cx="30" cy="5" r="4" fill="#f5b301"/></svg>';
function poser(p, br) {
  const c = $('car'); if (!c) return false;
  c.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.t.toFixed(2)})`);
  c.querySelectorAll('.rv').forEach((r, i) => r.setAttribute('transform', `translate(${i ? 79 : -79} -250) rotate(${br.toFixed(1)})`));
  $('volant').style.transform = `rotate(${(br / CAR.max * 450).toFixed(0)}deg)`;
  $('vtxt').textContent = Math.abs(br) < 1 ? 'Volant droit' : (Math.abs(br) > CAR.max - 1 ? 'À fond à ' : 'Un peu à ') + (br > 0 ? 'droite' : 'gauche');
  return true;
}

/* ---------------- Écrans ---------------- */
const vues = () => CONDUITE.filter(l => S.cd && S.cd[l.id] != null).length;
function conduiteItem() {
  const n = vues(), T = CONDUITE.length;
  return `<button class="item" id="b-cond"><span class="badge">🚗</span><div class="bd"><div class="t">Créneau et conduite${n === 0 ? '<span class="tag new">Nouveau</span>' : n === T ? '<span class="tag ok">Terminé</span>' : ''}</div><div class="d">${n} / ${T} leçons · manœuvres animées et simulateur</div><div class="bar ${n === T ? 'ok' : ''}"><i style="width:${n / T * 100}%"></i></div></div><span class="chev">›</span></button>`;
}
function conduiteListe() {
  sub(false);
  let g = '';
  V.innerHTML = `<button class="back" id="bk">‹ Retour</button>
  <div class="head"><div class="k">Après le code</div><h1>Créneau et conduite</h1></div>
  <div class="card small mute">Ces leçons t'aident à comprendre la méthode avant et entre tes heures de conduite. Elles ne remplacent pas ton moniteur : entraîne-toi toujours avec lui.</div>
  ${CONDUITE.map(l => { const t = l.g !== g ? `<h2>${g = l.g}</h2>` : ''; return `${t}<button class="item" data-cd="${l.id}"><span class="badge">${l.ic}</span><div class="bd"><div class="t">${l.n}${S.cd && S.cd[l.id] != null ? '<span class="tag ok">Vue</span>' : ''}</div><div class="d">${l.d}${l.sc ? ' · animation + simulateur' : ''}</div></div><span class="chev">›</span></button>`; }).join('')}`;
  $('bk').onclick = () => history.back();
  V.querySelectorAll('[data-cd]').forEach(b => b.onclick = () => conduiteLecon(b.dataset.cd));
}
function conduiteLecon(id) {
  sub(true);
  const i = CONDUITE.findIndex(l => l.id === id), l = CONDUITE[i], sc = l.sc && SCENES[l.sc], suiv = CONDUITE[i + 1];
  V.innerHTML = `<button class="back" id="bk">‹ Toutes les leçons</button>
  <div class="head"><div class="k">${l.g}</div><h1>${l.n}</h1></div>
  ${sc ? `<div class="card manoeuvre">${sceneSVG(sc)}
    <div class="volant">${volantSVG}<b id="vtxt">Volant droit</b><span class="cnt" id="et"></span></div>
    <div class="etape"><b id="ett"></b><p id="etx"></p></div>
    <div class="row"><button class="btn s" id="pv">‹ Avant</button><button class="btn p" id="nx">Suite ›</button></div>
    <button class="lnk" id="rj">↻ Revoir cette étape</button></div>
   <button class="btn g" id="sim">🎮 À toi : essaie au simulateur</button>
   <h2>Les erreurs à éviter</h2><div class="card"><ul class="errs">${l.err.map(e => `<li>${e}</li>`).join('')}</ul></div>`
    : `<div class="card"><ol class="pas">${l.pts.map(p => `<li><b>${p[0]}</b><span>${p[1]}</span></li>`).join('')}</ol></div>`}
  <h2>Vérifie que tu as compris</h2>
  ${l.q.map((q, k) => `<div class="card" data-q="${k}"><div class="qq" style="margin-top:0">${q[0]}</div><div class="choices">${q[1].map((o, j) => `<button class="choice" data-o="${j}"><span class="lt">${'ABCD'[j]}</span><span>${o}</span></button>`).join('')}</div><div class="rep"></div></div>`).join('')}
  <button class="btn ${suiv ? 's' : 'p'}" id="sv">${suiv ? 'Leçon suivante : ' + suiv.n + ' ›' : 'Terminer'}</button>`;
  $('bk').onclick = conduiteListe;
  $('sv').onclick = () => suiv ? conduiteLecon(suiv.id) : conduiteListe();
  let faits = 0, justes = 0;
  V.querySelectorAll('[data-q]').forEach(c => c.querySelectorAll('.choice').forEach(b => b.onclick = () => {
    if (c.dataset.f) return; c.dataset.f = 1;
    const q = l.q[+c.dataset.q], ok = +b.dataset.o === q[2];
    c.querySelectorAll('.choice').forEach(x => x.classList.add(+x.dataset.o === q[2] ? 'good' : x === b ? 'bad' : 'dim'));
    c.querySelector('.rep').innerHTML = `<div class="fb ${ok ? 'ok' : 'ko'}"><b>${ok ? '✓ Bonne réponse' : '✗ Pas tout à fait'}</b>${q[3]}</div>`;
    faits++; if (ok) justes++;
    if (faits === l.q.length) { S.cd[l.id] = Math.max(justes, S.cd[l.id] || 0); S.days[dayNum()] = 1; save(); syncNow(); toast('✓ Leçon terminée'); $('sv').className = 'btn p'; }
  }));
  if (sc) { lecteur(sc); $('sim').onclick = () => simulateur(l.id); }
}
function lecteur(sc) { // animation étape par étape
  const T = trajet(sc), E = sc.etapes; let k = 0, jeton = 0;
  function jouer() {
    const e = E[k], pts = T[k], br0 = k ? E[k - 1].s : 0, moi = ++jeton, svg = V.querySelector('.scene');
    $('et').textContent = (k + 1) + '/' + E.length; $('ett').textContent = e.t; $('etx').textContent = e.x;
    $('pv').disabled = !k; $('nx').textContent = k + 1 < E.length ? 'Suite ›' : '↻ Recommencer';
    $('trace').setAttribute('points', T.slice(0, k + 1).flat().map(p => p.x.toFixed(0) + ',' + p.y.toFixed(0)).join(' '));
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return poser(pts[pts.length - 1], e.s);
    const tv = e.s === br0 ? 0 : 700, tm = Math.abs(e.d) / 130 * 1000; let t0 = null;
    poser(pts[0], br0);
    requestAnimationFrame(function pas(t) {
      if (moi !== jeton || !svg.isConnected) return;
      if (t0 === null) t0 = t; const dt = t - t0;
      if (dt < tv) poser(pts[0], br0 + (e.s - br0) * dt / tv);
      else poser(pts[Math.min(pts.length - 1, Math.round((tm ? Math.min(1, (dt - tv) / tm) : 1) * (pts.length - 1)))], e.s);
      if (dt < tv + tm) requestAnimationFrame(pas);
    });
  }
  $('pv').onclick = () => { k--; jouer(); };
  $('nx').onclick = () => { k = k + 1 < E.length ? k + 1 : 0; jouer(); };
  $('rj').onclick = jouer;
  jouer();
}
function simulateur(id) { // le candidat conduit : volant + avancer / reculer
  sub(true);
  const l = CONDUITE.find(x => x.id === id), sc = SCENES[l.sc];
  V.innerHTML = `<button class="back" id="bk">‹ Leçon</button>
  <h1>🎮 ${l.n}</h1><p class="small mute">Amène toute la voiture bleue dans la zone verte, bien droite${id === 'demitour' ? ', dans l\'autre sens' : ''}. Tourne le volant, puis maintiens Reculer ou Avancer.</p>
  <div class="card manoeuvre">${sceneSVG(sc)}
   <div class="volant">${volantSVG}<b id="vtxt">Volant droit</b><span class="cnt" id="choc">0 choc</span></div>
   <input type="range" id="br" min="-${CAR.max}" max="${CAR.max}" value="0" aria-label="Volant, de gauche à droite">
   <div class="gd"><span>↺ gauche</span><button class="lnk" id="dr">Volant droit</button><span>droite ↻</span></div>
   <div class="row"><button class="btn p tenir" id="re">Reculer</button><button class="btn p tenir" id="av">Avancer</button></div></div>
  <div id="fin"></div><button class="btn s" id="rz">↻ Recommencer</button>`;
  let p, chocs, v = 0, last = 0, bloque = false; const svg = V.querySelector('.scene'), br = $('br');
  const maj = () => { poser(p, +br.value); $('choc').textContent = chocs + (chocs > 1 ? ' chocs' : ' choc'); };
  function stop() {
    if (!v) return; v = 0; bloque = false; $('caisse').setAttribute('fill', '#4f7bff');
    if (gare(p, sc)) { $('fin').innerHTML = `<div class="fb ok"><b>🎉 Bien garé !</b>${chocs ? chocs + ' choc(s) : recommence pour viser zéro.' : 'Sans aucun choc. Refais-le une deuxième fois pour bien retenir.'}</div>`; $('fin').scrollIntoView({block: 'nearest', behavior: 'smooth'}); }
  }
  function pas(t) {
    if (!v || !svg.isConnected) return;
    const n = avance(p, +br.value, v * 120 * Math.min(.05, (t - last) / 1000)); last = t;
    if (touche(n, sc)) { if (!bloque) { bloque = true; chocs++; $('caisse').setAttribute('fill', '#e23b3b'); if (navigator.vibrate) navigator.vibrate(80); } } else p = n;
    maj(); requestAnimationFrame(pas);
  }
  const go = s => { if (v) return; v = s; $('fin').innerHTML = ''; last = performance.now(); requestAnimationFrame(pas); };
  const reset = () => { p = sc.dep; chocs = 0; v = 0; br.value = 0; $('fin').innerHTML = ''; maj(); };
  [['re', -1], ['av', 1]].forEach(([i, s]) => {
    const b = $(i);
    b.onpointerdown = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} go(s); };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = b.onblur = stop;
    b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(s); } };
    b.onkeyup = stop; b.oncontextmenu = e => e.preventDefault();
  });
  br.oninput = maj; $('dr').onclick = () => { br.value = 0; maj(); }; $('rz').onclick = reset;
  $('bk').onclick = () => conduiteLecon(id);
  reset();
}
