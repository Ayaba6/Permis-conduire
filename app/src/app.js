'use strict';
/* ================= Données ================= */
const B = window.B, SER = window.SER;
const ORDER = ['prio','int1','int2','dan1','dan2','stat','obl','ind','pn','feux','sc1','sc2'];
const SELF = new Set(['feux','sc1','sc2']);           // scènes : auto-évaluation au lieu du QCM
const SN = Object.keys(SER);
const IDX = {}, BLK = {};
ORDER.forEach(b => B[b].x.forEach(it => { IDX[it.k] = it; BLK[it.k] = b; }));
const ALLK = Object.keys(IDX);
const SLD = {}; SN.forEach(s => SER[s].forEach(q => { SLD[q.i] = {s, q}; }));   // diapos par numéro
const DREVMAX = {10: 10, 25: 15, 45: 20};
const INT = [0, 1, 3, 7, 15, 30];                     // jours avant la prochaine révision, par niveau
const CAP = {10: 1, 25: 2, 45: 3};                    // thèmes nouveaux max. par jour
const REVMAX = {10: 10, 25: 20, 45: 30};
const KEY = 'coderoute-v2';
const JS = ['dim','lun','mar','mer','jeu','ven','sam'];
const MS = ['janv','févr','mars','avr','mai','juin','juil','août','sept','oct','nov','déc'];
const $ = id => document.getElementById(id);
const V = $('view');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ================= Dates ================= */
const dayNum = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const fromNum = n => { const d = new Date(n * 864e5); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const isoOf = n => new Date(n * 864e5).toISOString().slice(0, 10);
const numOfIso = s => { const [y, m, d] = s.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 864e5); };
const fmt = n => { const d = fromNum(n); return JS[d.getDay()] + ' ' + d.getDate() + ' ' + MS[d.getMonth()]; };

/* ================= État ================= */
function defaults() {
  return {name: '', exam: null, min: 25, onb: false, tab: 'home', m: {}, learned: {}, days: {}, today: null,
    ser: {}, exb: {}, serr: {}, dm: {}, dl: {}, cd: {}, cv: {}, voix: false, hist: [], cloud: null, q: [], solo: false, timer: 10, exT: 5, exOrd: 'lig'};
}
function load() {
  let raw = null; try { raw = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  const s = Object.assign(defaults(), raw || {});
  if (!raw) { // reprise de l'ancienne version
    try {
      const o = JSON.parse(localStorage.getItem('plan-panneaux-offline'));
      if (o) {
        Object.assign(s.ser, o.ser || {}); Object.assign(s.serr, o.serr || {}); Object.assign(s.exb, o.exb || {});
        Object.keys(o.err || {}).forEach(k => { if (IDX[k]) s.m[k] = {b: 0, n: dayNum(), w: 1, st: 0}; });
      }
    } catch (e) {}
  }
  if (!s.dmv) { // reprend les fautes de séries déjà enregistrées
    Object.keys(s.serr || {}).forEach(k => (s.serr[k] || []).forEach(i => { if (SLD[i] && !s.dm[i]) s.dm[i] = {b: 0, n: dayNum(), w: 1, st: 0}; }));
    s.dmv = 1;
  }
  return s;
}
let S = load();
function save() { if (S.hist.length > 200) S.hist = S.hist.slice(-200); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

/* ================= Mémorisation ================= */
function answer(k, ok) {
  const t = dayNum(), m = Object.assign({b: 0, n: 0, w: 0, st: 0}, S.m[k]);
  if (ok) { m.b = Math.min(m.b + 1, 5); m.st++; } else { m.b = 0; m.st = 0; m.w++; }
  m.n = t + (ok ? INT[m.b] : 1);
  S.m[k] = m; S.days[t] = 1; save();
}
/* Diapos : une diapo ratée revient le lendemain, puis 3 j, 7 j, 15 j… ; elle sort des erreurs après 2 réussites de suite */
function dAnswer(i, ok) {
  const t = dayNum(), m = Object.assign({b: 0, n: 0, w: 0, st: 0}, S.dm[i]);
  if (ok) { m.b = Math.min(m.b + 1, 5); m.st++; } else { m.b = 0; m.st = 0; m.w++; }
  m.n = t + (ok ? INT[m.b] : 1);
  S.dm[i] = m; S.days[t] = 1;
}
const dErr = () => Object.keys(S.dm).filter(i => SLD[i] && S.dm[i].w > 0 && S.dm[i].st < 2).map(Number);
const dDue = () => { const t = dayNum(); return Object.keys(S.dm).filter(i => SLD[i] && S.dm[i].w > 0 && S.dm[i].b < 5 && S.dm[i].n <= t).map(Number); };
const dRev = () => dDue().sort((a, b) => S.dm[a].b - S.dm[b].b || S.dm[a].n - S.dm[b].n).slice(0, DREVMAX[S.min] || 15);
const hlHTML = a => a.c.map((c, j) => `<div class="hl${c[0] < 9 ? ' r' : ''}" style="left:${c[0]}%;top:${c[1]}%;width:${c[2]}%;height:${c[3]}%;transition-delay:${j * 0.15}s"><b>${j + 1}</b></div>`).join('');
const cuesHTML = a => `<ul class="cues">${a.c.map((c, j) => `<li><b>${j + 1}</b><span>${c[4]}</span></li>`).join('')}</ul>`;
const lvl = k => S.m[k] ? Math.min(S.m[k].b, 3) / 3 : 0;
const mastery = ks => ks.length ? ks.reduce((a, k) => a + lvl(k), 0) / ks.length : 0;
const keysOf = b => B[b].x.map(x => x.k);
const errKeys = () => ALLK.filter(k => S.m[k] && S.m[k].w > 0 && S.m[k].st < 2);
const dueKeys = () => { const t = dayNum(); return ALLK.filter(k => S.learned[BLK[k]] != null && S.m[k] && S.m[k].n <= t); };
const masteredCount = () => ALLK.filter(k => S.m[k] && S.m[k].b >= 3).length;
function revKeys() {
  const e = errKeys(), d = dueKeys().filter(k => !e.includes(k));
  return e.concat(d).slice(0, REVMAX[S.min] || 20);
}
function examPart() {
  const h = S.hist.filter(x => (x.type === 'serie' && !x.part) || x.type === 'exam').slice(-3);
  return h.length ? h.reduce((a, x) => a + x.ok / x.tot, 0) / h.length : null;
}
function readiness() {
  const sm = mastery(ALLK), ep = examPart();
  return Math.round(100 * (ep == null ? 0.6 * sm : 0.6 * sm + 0.4 * ep));
}
function streak() { let t = dayNum(), n = 0; if (!S.days[t]) t--; while (S.days[t]) { n++; t--; } return n; }
function weakest() {
  let best = null, bs = 2;
  SN.forEach(s => { const v = S.ser[s], r = v == null ? -1 : v / SER[s].length; if (best === null || r < bs) { best = s; bs = r; } });
  return best;
}
const nextSerie = () => SN.find(s => S.ser[s] == null) || weakest();

/* ================= Plan du jour ================= */
const daysLeft = () => S.exam - dayNum();
const remaining = () => ORDER.filter(b => S.learned[b] == null);
function quota() { const r = remaining().length; return r ? Math.ceil(r / Math.max(1, daysLeft() - 2)) : 0; }
function buildToday(force) {
  const t = dayNum();
  if (!force && S.today && S.today.d === t) return;
  const steps = [], rem = remaining();
  if (revKeys().length) steps.push({t: 'rev'});
  if (dRev().length) steps.push({t: 'drev'});
  rem.slice(0, Math.min(quota(), CAP[S.min])).forEach(b => steps.push({t: 'les', b}));
  if (S.min >= 45 || !rem.length || daysLeft() <= 7) steps.push({t: 'ser', s: nextSerie()});
  if (!steps.length) steps.push({t: 'pause'});
  S.today = {d: t, steps: steps.map(x => Object.assign(x, {done: false}))};
  save();
}
function stepInfo(st) {
  if (st.t === 'rev') { const n = revKeys().length; return {ic: '↻', t: 'Révisions', d: st.done ? 'Terminé' : n ? n + ' panneau' + (n > 1 ? 'x' : '') + ' à revoir' : 'Rien à revoir'}; }
  if (st.t === 'drev') { const n = dRev().length; return {ic: '🎬', t: 'Diapos à revoir', d: st.done ? 'Terminé' : n ? n + ' diapo' + (n > 1 ? 's' : '') + ' ratée' + (n > 1 ? 's' : '') + ' à retravailler' : 'Rien à revoir'}; }
  if (st.t === 'les') return {ic: '📖', t: 'Leçon : ' + B[st.b].n, d: B[st.b].x.length + ' panneaux · lecture puis QCM'};
  if (st.t === 'ser') return {ic: '🎬', t: 'Série ' + st.s, d: SER[st.s].length + ' questions comme à l\'examen'};
  return {ic: '☕', t: 'Pause café', d: '6 panneaux + 4 diapos · 5 min'};
}
function completeStep(i) {
  if (S.today && S.today.steps[i]) S.today.steps[i].done = true;
  S.days[dayNum()] = 1; save(); syncNow();
  const all = S.today.steps.every(s => s.done);
  goTab('home'); toast(all ? '🎉 Séance du jour terminée !' : '✓ Étape terminée');
}
function runStep(i) {
  const st = S.today.steps[i], done = () => completeStep(i);
  if (st.t === 'rev') { const k = revKeys(); if (!k.length) return done(); quiz(k, 'Révisions du jour', done); }
  else if (st.t === 'drev') { const l = dRev(); if (!l.length) return done(); serie('rev', done, l); }
  else if (st.t === 'les') themeView(st.b, done);
  else if (st.t === 'ser') serie(st.s, done);
  else pause(done);
}

/* ================= Navigation ================= */
let inSub = false, TIMER = null;
function stopT() { if (TIMER) { clearInterval(TIMER); clearTimeout(TIMER); TIMER = null; } }
function sub(noNav) {
  stopT();
  if (!inSub) { inSub = true; history.pushState({sub: 1}, ''); }
  document.body.classList.toggle('nonav', !!noNav);
  window.scrollTo(0, 0);
}
function goTab(t) {
  stopT(); S.tab = t; save();
  if (inSub) { inSub = false; history.back(); return; } // popstate affichera l'onglet
  renderTab();
}
window.addEventListener('popstate', () => { stopT(); inSub = false; renderTab(); });
function renderTab() {
  stopT();
  if (Cloud.on && !S.cloud && !S.solo) return compte(() => S.onb ? renderTab() : onboarding());
  if (Cloud.on && S.cloud && S.cloud.bloque) return bloque();
  if (!S.onb) return onboarding();
  document.body.classList.remove('nonav');
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  const T = {home, learn, exam: examTab, prog};
  (T[S.tab] || home)();
  window.scrollTo(0, 0);
}
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => goTab(b.dataset.tab));
let toastT;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function ring(p, size, stroke, col, track) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return `<svg width="${size}" height="${size}"><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
  <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${col}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}"/></svg>`;
}

/* ================= Accueil guidé ================= */
function onboarding(edit) {
  stopT(); document.body.classList.add('nonav');
  const d = {name: S.name || '', exam: S.exam ? isoOf(S.exam) : isoOf(dayNum() + 30), unknown: false, min: S.min || 25};
  let st = edit || !S.cloud ? 0 : 1;
  const dots = () => `<div class="dots">${[0,1,2].map(i => `<i class="${i <= st ? 'on' : ''}"></i>`).join('')}</div>`;
  function draw() {
    if (st === 0) {
      V.innerHTML = `<div class="onb">${dots()}
        <img class="logo" src="icons/icon-192.png" alt="">
        <h1>${edit ? 'Modifier mon profil' : 'Bienvenue 👋'}</h1>
        <p>Apprends tous les panneaux et entraîne-toi aux séries d'examen, à ton rythme, même sans internet.</p>
        <label class="small mute" for="nm">Ton prénom</label>
        <input id="nm" class="field" autocomplete="given-name" maxlength="30" placeholder="Ex. Awa" value="${esc(d.name)}" style="margin-top:6px">
        <div class="sp"></div><button class="btn p" id="nx">Continuer</button></div>`;
      const nm = $('nm'); if (!edit) setTimeout(() => nm.focus(), 50);
      nm.onkeydown = e => { if (e.key === 'Enter') $('nx').click(); };
      $('nx').onclick = () => { d.name = nm.value.trim(); st = 1; draw(); };
    } else if (st === 1) {
      V.innerHTML = `<div class="onb">${dots()}
        <h1>Quand passes-tu l'examen ?</h1>
        <p>Ton plan de révision s'adapte au temps qu'il te reste.</p>
        <input id="dt" type="date" class="field" min="${isoOf(dayNum() + 1)}" value="${d.exam}">
        <label class="check"><input type="checkbox" id="unk" ${d.unknown ? 'checked' : ''}> Je ne connais pas encore la date (plan sur 30 jours)</label>
        <div class="sp"></div><div class="row"><button class="btn s" id="pv">Retour</button><button class="btn p" id="nx">Continuer</button></div></div>`;
      const dt = $('dt'), unk = $('unk');
      const sync = () => { dt.disabled = unk.checked; };
      unk.onchange = sync; sync();
      $('pv').onclick = () => { st = 0; draw(); };
      $('nx').onclick = () => {
        d.unknown = unk.checked;
        if (d.unknown) d.exam = isoOf(dayNum() + 30);
        else if (!dt.value || numOfIso(dt.value) <= dayNum()) { toast('Choisis une date à partir de demain'); return; }
        else d.exam = dt.value;
        st = 2; draw();
      };
    } else {
      const O = [[10, '☕', 'Pause café · 10 min', 'Idéal pendant la pause au bureau'], [25, '🚗', 'Régulier · 25 min', 'Le bon rythme pour la plupart'], [45, '🚀', 'Intensif · 45 min', 'Examen bientôt : une série chaque jour']];
      V.innerHTML = `<div class="onb">${dots()}
        <h1>Combien de temps par jour ?</h1>
        <p>Tu pourras le changer quand tu veux.</p>
        ${O.map(o => `<button class="opt ${d.min === o[0] ? 'on' : ''}" data-m="${o[0]}"><span class="em">${o[1]}</span><div><b>${o[2]}</b><span>${o[3]}</span></div></button>`).join('')}
        <div class="sp"></div><div class="row"><button class="btn s" id="pv">Retour</button><button class="btn p" id="nx">${edit ? 'Enregistrer' : 'C\'est parti !'}</button></div></div>`;
      V.querySelectorAll('.opt').forEach(b => b.onclick = () => { d.min = +b.dataset.m; draw(); });
      $('pv').onclick = () => { st = 1; draw(); };
      $('nx').onclick = () => {
        S.name = d.name; S.exam = numOfIso(d.exam); S.min = d.min; S.onb = true; S.tab = 'home';
        buildToday(true); save(); renderTab();
        if (edit) toast('Profil mis à jour');
      };
    }
    window.scrollTo(0, 0);
  }
  draw();
}

/* ================= Compte (auto-école, moniteur) ================= */
const cloudData = () => { const d = Object.assign({}, S); delete d.cloud; delete d.q; delete d.syncAt; return d; };
const resume = () => ({pret: readiness(), serie_jours: streak(), maitrises: masteredCount(), date_examen: S.exam ? isoOf(S.exam) : null});
const slim = p => ({id: p.id, nom: p.nom, tel: p.telephone, ecole: p.ecole ? {code: p.ecole.code, nom: p.ecole.nom} : null, moniteur: p.moniteur ? {id: p.moniteur.id, nom: p.moniteur.nom} : null});
function pushResult(type, titre, ok, tot, fautes) {
  if (!Cloud.on || !S.cloud) return;
  S.q.push({cid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, titre, ok, tot, fautes, at: new Date().toISOString()});
  save(); syncNow(true);
}
let syncing = false, lastPush = 0;
async function syncNow(force) {
  if (!Cloud.on || !S.cloud || syncing || !navigator.onLine) return;
  syncing = true;
  try {
    const q = S.q.slice();
    if (q.length) { await Cloud.envoyer(q); S.q = S.q.filter(r => !q.includes(r)); }
    if (force || Date.now() - lastPush > 60000) { await Cloud.sauver(cloudData(), resume()); lastPush = Date.now(); }
    S.syncAt = Date.now(); save();
  } catch (e) {
    console.warn('Synchronisation', e);
    if (/COMPTE_INACTIF/.test(e.message || '')) { S.cloud.bloque = true; save(); renderTab(); }
  }
  syncing = false;
}
async function majProfil() { // moniteur changé par le gérant, école désactivée…
  if (!navigator.onLine) return;
  try {
    const p = await Cloud.profil();
    if (!p) return;
    const bloque = !p.actif || (!!p.ecole_id && (!p.ecole || !p.ecole.actif));
    S.cloud = Object.assign(slim(p), {bloque}); save();
    if (bloque) renderTab();
  } catch (e) { console.warn('Profil', e); }
}
function bloque() {
  document.body.classList.add('nonav');
  V.innerHTML = `<div class="onb"><img class="logo" src="icons/icon-192.png" alt="">
   <h1>Accès suspendu</h1><p>L'accès ${S.cloud.ecole ? 'de <b>' + esc(S.cloud.ecole.nom) + '</b> ' : ''}à l'application est suspendu, ou ton compte a été désactivé. Rapproche-toi de ton auto-école.</p>
   <div class="sp"></div><button class="btn p" id="rt">Réessayer</button><button class="btn s" id="lo">Changer de compte</button></div>`;
  $('rt').onclick = async () => { await majProfil(); if (S.cloud && !S.cloud.bloque) { renderTab(); toast('Accès rétabli 👍'); } else toast('Toujours suspendu'); };
  $('lo').onclick = deconnexion;
}
async function deconnexion() {
  if (!confirm('Se déconnecter ? Ta progression est sauvegardée sur ton compte : tu la retrouveras avec ton numéro et ton code.')) return;
  if (S.q.length && !navigator.onLine) { toast('Connecte-toi à internet pour envoyer tes résultats avant de partir'); return; }
  await syncNow(true);
  await Cloud.deconnecter();
  localStorage.removeItem(KEY); S = defaults(); renderTab();
}
async function choisirMoniteur() {
  let E; try { E = await Cloud.ecole(S.cloud.ecole.code); } catch (e) { return toast(Cloud.err(e)); }
  if (!E || !E.moniteurs.length) return toast('Aucun moniteur inscrit dans ton auto-école pour l\'instant');
  sub(false);
  V.innerHTML = `<button class="back" id="bk">‹ Retour</button><h1>Mon moniteur</h1>
   <p class="small mute">Il recevra les résultats de tes examens blancs.</p>
   ${E.moniteurs.map(m => `<button class="opt ${S.cloud.moniteur && S.cloud.moniteur.id === m.id ? 'on' : ''}" data-m="${m.id}"><span class="em">👤</span><div><b>${esc(m.nom)}</b></div></button>`).join('')}`;
  $('bk').onclick = () => history.back();
  V.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
    try { S.cloud = slim(await Cloud.changerMoniteur(b.dataset.m)); save(); toast('Moniteur enregistré ✓'); history.back(); }
    catch (e) { toast(Cloud.err(e)); }
  });
}
// opts.mode : 'code' (choisir son auto-école), 'solo' (compte sans auto-école), 'join' (compte existant qui rejoint une école)
function compte(done, opts) {
  opts = opts || {};
  stopT(); document.body.classList.add('nonav');
  const url = new URLSearchParams(location.search).get('ecole');
  const join = opts.mode === 'join';
  let mode = {solo: 'inscr', login: 'login'}[opts.mode] || 'code', E = null, code = (url || localStorage.getItem('cr-ecole') || '').toUpperCase();
  const busy = (b, t) => { b.disabled = true; b.dataset.t = b.textContent; b.textContent = t || 'Patiente…'; };
  const free = b => { b.disabled = false; b.textContent = b.dataset.t; };
  const offline = () => navigator.onLine ? '' : '<div class="warn">📶 Pas de connexion : il faut internet pour cette étape (une seule fois). Ensuite l\'appli marche hors ligne.</div>';
  const pinFields = () => `<label class="small mute" for="pn">Choisis un code secret (4 à 6 chiffres)</label><input id="pn" class="field" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="••••">
        <input id="pn2" class="field" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="Retape ton code">
        <div class="small mute">🔒 Avec ton numéro et ce code, tu retrouves ta progression sur un autre téléphone. Ne le donne à personne.</div>`;
  const moniteurs = () => `<label class="small mute" for="mo">Ton moniteur</label>
        <select id="mo" class="field"><option value="">Je ne sais pas encore</option>${E.moniteurs.map(m => `<option value="${m.id}">${esc(m.nom)}</option>`).join('')}</select>`;
  async function chercher(btn) {
    const c = ($('ec') ? $('ec').value : code).trim().toUpperCase();
    if (!/^[A-Z0-9]{3,12}$/.test(c)) return toast('Entre le code donné par ton auto-école');
    if (btn) busy(btn, 'Recherche…');
    try {
      E = await Cloud.ecole(c);
      if (!E) { if (btn) free(btn); return toast('Code inconnu. Vérifie-le auprès de ton auto-école.'); }
      code = E.code; localStorage.setItem('cr-ecole', code); mode = 'inscr'; draw();
    } catch (e) { if (btn) free(btn); toast(Cloud.err(e)); }
  }
  function fini(p, msg) {
    S.cloud = slim(p); S.solo = !p.ecole; if (!S.name) S.name = p.nom.split(' ')[0];
    save(); syncNow(true); if (msg) toast(msg); done();
  }
  async function connecter() {
    const p = await Cloud.connecter($('tl').value, $('pn').value);
    if (!p) throw new Error('Profil introuvable');
    if (p.role !== 'candidat') { await Cloud.deconnecter(); throw new Error('Ce compte est un compte moniteur : utilise l\'espace moniteur.'); }
    const remote = await Cloud.charger();
    if (remote && remote.onb && (!S.onb || confirm('Ton compte a déjà une progression. La reprendre sur ce téléphone ?'))) S = Object.assign(defaults(), remote);
    fini(p, 'Bon retour 👋');
  }
  function draw() {
    if (mode === 'code') {
      V.innerHTML = `<div class="onb"><img class="logo" src="icons/icon-192.png" alt="">
        <h1>${join ? 'Rejoindre mon auto-école' : 'Ton auto-école'}</h1><p>Entre le code que ton auto-école t'a donné. Tes résultats d'examen blanc seront envoyés à ton moniteur.</p>
        ${offline()}<input id="ec" class="field up" maxlength="12" autocomplete="off" autocapitalize="characters" placeholder="Ex. SAHEL" value="${esc(code)}">
        <div class="sp"></div><button class="btn p" id="nx">Continuer</button>
        ${opts.cancel ? '<button class="btn s" id="cn">Annuler</button>' : `<button class="btn s" id="solo">🎯 Je m'entraîne seul, sans auto-école</button>
        <button class="lnk" id="lg">J'ai déjà un compte</button>`}</div>`;
      $('ec').onkeydown = e => { if (e.key === 'Enter') $('nx').click(); };
      $('nx').onclick = () => chercher($('nx'));
      if ($('cn')) $('cn').onclick = done;
      if ($('lg')) $('lg').onclick = () => { mode = 'login'; draw(); };
      if ($('solo')) $('solo').onclick = () => { S.solo = true; save(); toast('Tu pourras rejoindre une auto-école plus tard, dans Progrès'); done(); };
    } else if (mode === 'inscr' && join) {
      V.innerHTML = `<div class="onb">
        <div class="ecole">🏫 <div><b>${esc(E.nom)}</b><span>${esc(E.ville || '')} · code ${esc(E.code)}</span></div></div>
        <h1>Rejoindre cette auto-école</h1><p>Ton moniteur verra tes résultats d'examen blanc et ta progression.</p>
        ${moniteurs()}${offline()}<div class="sp"></div>
        <div class="row"><button class="btn s" id="pv">Retour</button><button class="btn p" id="ok">Rejoindre</button></div></div>`;
      $('pv').onclick = () => { mode = 'code'; draw(); };
      $('ok').onclick = async () => {
        const b = $('ok'); busy(b, 'Patiente…');
        try { fini(await Cloud.rejoindre(E.code, $('mo').value), 'Bienvenue chez ' + E.nom + ' ✓'); } catch (e) { free(b); toast(Cloud.err(e)); }
      };
    } else if (mode === 'inscr') {
      V.innerHTML = `<div class="onb">
        ${E ? `<div class="ecole">🏫 <div><b>${esc(E.nom)}</b><span>${esc(E.ville || '')} · code ${esc(E.code)}</span></div></div>` : '<div class="ecole">🎯 <div><b>Sans auto-école</b><span>Tu pourras en rejoindre une plus tard</span></div></div>'}
        <h1>Crée ton compte</h1>
        <label class="small mute" for="nm">Nom et prénom</label><input id="nm" class="field" maxlength="60" autocomplete="name" placeholder="Ex. Awa Ouédraogo">
        <label class="small mute" for="tl">Numéro de téléphone</label><input id="tl" class="field" type="tel" inputmode="tel" autocomplete="tel" placeholder="Ex. 70 12 34 56">
        ${E ? moniteurs() : ''}${pinFields()}
        ${offline()}<div class="sp"></div>
        <div class="row"><button class="btn s" id="pv">${E ? 'Retour' : 'Annuler'}</button><button class="btn p" id="ok">Créer mon compte</button></div>
        ${opts.cancel ? '' : '<button class="lnk" id="lg">J\'ai déjà un compte</button>'}</div>`;
      $('pv').onclick = () => { if (E) { mode = 'code'; draw(); } else done(); };
      if ($('lg')) $('lg').onclick = () => { mode = 'login'; draw(); };
      $('ok').onclick = async () => {
        const nm = $('nm').value.trim(), tl = $('tl').value, pn = $('pn').value.trim();
        if (nm.length < 3) return toast('Écris ton nom et ton prénom');
        if (!Cloud.telOk(tl)) return toast('Numéro de téléphone incorrect');
        if (!/^\d{4,6}$/.test(pn)) return toast('Le code doit avoir 4 à 6 chiffres');
        if (pn !== $('pn2').value.trim()) return toast('Les deux codes sont différents');
        const b = $('ok'); busy(b, 'Création…');
        try {
          fini(await Cloud.inscrire({ecole: E ? E.code : '', nom: nm, telephone: tl, code: pn, moniteur_id: E ? $('mo').value : ''}), 'Compte créé ✓');
        } catch (e) { free(b); toast(Cloud.err(e)); }
      };
    } else {
      V.innerHTML = `<div class="onb"><img class="logo" src="icons/icon-192.png" alt="">
        <h1>Me connecter</h1><p>Retrouve ta progression avec ton numéro et ton code secret.</p>
        <label class="small mute" for="tl">Numéro de téléphone</label><input id="tl" class="field" type="tel" inputmode="tel" autocomplete="tel" placeholder="Ex. 70 12 34 56">
        <label class="small mute" for="pn">Code secret</label><input id="pn" class="field" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password" placeholder="••••">
        ${offline()}<div class="sp"></div>
        <div class="row"><button class="btn s" id="pv">Retour</button><button class="btn p" id="ok">Me connecter</button></div>
        <div class="small mute" style="text-align:center;margin-top:10px">Code oublié ? Demande à ton auto-école.</div></div>`;
      $('pv').onclick = () => { if (opts.mode === 'login') return done(); mode = opts.mode === 'solo' ? 'inscr' : 'code'; draw(); };
      $('pn').onkeydown = e => { if (e.key === 'Enter') $('ok').click(); };
      $('ok').onclick = async () => {
        if (!Cloud.telOk($('tl').value)) return toast('Numéro de téléphone incorrect');
        const b = $('ok'); busy(b, 'Connexion…');
        try { await connecter(); } catch (e) { free(b); toast(Cloud.err(e)); }
      };
    }
    window.scrollTo(0, 0);
  }
  draw();
  if (url && !S.cloud && !join) chercher();
}

/* ================= Onglet Accueil ================= */
function home() {
  buildToday();
  const t = dayNum(), dl = daysLeft(), rd = readiness(), sk = streak();
  const steps = S.today.steps, nxt = steps.findIndex(s => !s.done), allDone = nxt < 0;
  const ec = errKeys().length + dErr().length;
  const late = remaining().length && quota() > CAP[S.min];
  const h = new Date().getHours(), hello = h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
  V.innerHTML = `
  <div class="top"><div><div class="hi">${hello}${S.name ? ', ' + esc(S.name) : ''} 👋</div><div class="dt">${fmt(t)}</div></div>
   <span class="pill" title="Jours d'affilée">🔥 ${sk}</span></div>
  <div class="hero">
   <div class="ring">${ring(rd, 92, 9, '#fff', 'rgba(255,255,255,.22)')}<div class="v">${rd}%<small>prêt</small></div></div>
   <div class="txt"><div class="k">Prêt pour l'examen</div>
    <div class="big">${dl > 1 ? 'Examen dans ' + dl + ' jours' : dl === 1 ? 'Examen demain !' : dl === 0 ? 'C\'est le jour J 🍀' : 'Date d\'examen passée'}</div>
    <div class="sub">${dl >= 0 ? fmt(S.exam) + ' · ' : ''}${masteredCount()} / ${ALLK.length} panneaux maîtrisés</div></div>
  </div>
  <div class="card session">
   <div class="hd"><h3>Ta séance du jour</h3><span class="small mute">≈ ${S.min} min</span></div>
   <ul class="steps">${steps.map((s, i) => { const f = stepInfo(s); return `<li data-i="${i}" class="${s.done ? 'done' : i === nxt ? 'next' : ''}"><span class="ck">${s.done ? '✓' : i + 1}</span><div><div class="st">${f.t}</div><div class="sd">${f.d}</div></div><span class="go">›</span></li>`; }).join('')}</ul>
   ${allDone ? `<button class="btn g" id="go">✓ Séance terminée · encore une pause café ?</button>` : `<button class="btn p" id="go">${steps.some(s => s.done) ? 'Continuer ma séance' : 'Commencer ma séance'}</button>`}
   ${late ? `<div class="warn">⚠️ À ce rythme, tu n'auras pas vu tous les thèmes avant l'examen. Passe à un temps plus long dans <b>Progrès › Mon profil</b>.</div>` : ''}
   ${dl < 0 ? `<div class="warn">Ta date d'examen est passée. Modifie-la dans <b>Progrès › Mon profil</b>.</div>` : ''}
  </div>
  <div class="grid2">
   <button class="tile" id="t-pause"><span class="ic" style="background:var(--acc-soft)">☕</span><b>Pause café</b><span>6 panneaux + 4 diapos</span></button>
   <button class="tile" id="t-exam"><span class="ic" style="background:var(--pri-soft)">📝</span><b>Examen blanc</b><span>40 diapos, fiche réponse</span></button>
   <button class="tile" id="t-err"><span class="ic" style="background:var(--ko-soft)">❌</span><b>Mes erreurs</b><span>${ec ? ec + ' à retravailler' : 'Aucune pour l\'instant'}</span></button>
   <button class="tile" id="t-learn"><span class="ic" style="background:var(--ok-soft)">📖</span><b>Tous les thèmes</b><span>${ORDER.length - remaining().length} / ${ORDER.length} vus</span></button>
  </div><div style="margin-top:10px">${conduiteItem()}</div>`;
  V.querySelectorAll('.steps li').forEach(li => li.onclick = () => runStep(+li.dataset.i));
  $('go').onclick = () => allDone ? pause(() => goTab('home')) : runStep(nxt);
  $('t-pause').onclick = () => pause(() => goTab('home'));
  $('t-exam').onclick = () => goTab('exam');
  $('t-err').onclick = () => errorsView(() => goTab('home'));
  $('t-learn').onclick = () => goTab('learn');
  $('b-cond').onclick = conduiteListe;
}

/* ================= Onglet Apprendre ================= */
function learn() {
  V.innerHTML = `<h1>Apprendre</h1>
  <h2>Les bases</h2>
  <button class="item" id="b-formes"><span class="badge">🔺</span><div class="bd"><div class="t">Le code des formes</div><div class="d">Forme + couleur = famille du panneau</div></div><span class="chev">›</span></button>
  <button class="item" id="b-pairs"><span class="badge">⚖️</span><div class="bd"><div class="t">Les pièges en paires</div><div class="d">6 paires de panneaux souvent confondus</div></div><span class="chev">›</span></button>
  <h2>Passer au volant</h2>
  ${conduiteItem()}
  <h2>Apprendre avec les diapos</h2>
  <div class="card small mute" style="margin-bottom:8px">Pour chaque diapo d'examen : les indices à repérer, la bonne réponse et l'astuce pour la retenir.</div>
  ${SN.map(s => { const A = (window.ANNO || {})[s], n = SER[s].length, seen = (S.dl && S.dl[s]) || 0;
    return A ? `<button class="item" data-dl="${s}"><span class="badge">${s}</span><div class="bd"><div class="t">Série ${s}${seen >= n ? '<span class="tag ok">Vue</span>' : seen ? '<span class="tag mid">En cours</span>' : '<span class="tag new">Nouveau</span>'}</div><div class="d">${n} diapos commentées</div><div class="bar ${seen >= n ? 'ok' : ''}"><i style="width:${Math.round(seen / n * 100)}%"></i></div></div><span class="chev">›</span></button>`
      : `<div class="item" style="opacity:.5;cursor:default"><span class="badge">${s}</span><div class="bd"><div class="t">Série ${s}</div><div class="d">Bientôt disponible</div></div></div>`; }).join('')}
  <h2>Les thèmes</h2>
  ${ORDER.map((b, i) => {
    const ks = keysOf(b), p = Math.round(mastery(ks) * 100), seen = S.learned[b] != null;
    const tag = p >= 80 ? '<span class="tag ok">Maîtrisé</span>' : seen ? '<span class="tag mid">En cours</span>' : '<span class="tag new">À découvrir</span>';
    return `<button class="item" data-b="${b}"><span class="badge">${i + 1}</span><div class="bd"><div class="t">${B[b].n}${tag}</div><div class="d">${ks.length} panneaux · ${p} % maîtrisé</div><div class="bar ${p >= 80 ? 'ok' : ''}"><i style="width:${p}%"></i></div></div><span class="chev">›</span></button>`;
  }).join('')}`;
  V.querySelectorAll('[data-b]').forEach(x => x.onclick = () => themeView(x.dataset.b, () => goTab('learn')));
  $('b-formes').onclick = formes;
  $('b-cond').onclick = conduiteListe;
  V.querySelectorAll('[data-dl]').forEach(x => x.onclick = () => diapoLearn(x.dataset.dl, Math.min(((S.dl || {})[x.dataset.dl] || 0), SER[x.dataset.dl].length - 1)));
  $('b-pairs').onclick = pairs;
}
function signHTML(it) {
  const w = SELF.has(BLK[it.k]);
  return `<div class="sign${w ? ' wide' : ''}"><div class="imgbox"><img loading="lazy" src="${it.i}" alt=""></div><div><div class="l">${it.l}</div><div class="d">${it.d}</div></div></div>`;
}
function themeView(b, onDone) {
  sub(false);
  const ks = keysOf(b), p = Math.round(mastery(ks) * 100);
  V.innerHTML = `<button class="back" id="bk">‹ Retour</button>
  <div class="head"><div class="k">${ks.length} panneaux · ${p} % maîtrisé</div><h1>${B[b].n}</h1></div>
  <div class="card small mute">Lis chaque panneau à voix haute : <b>forme → famille → dessin → sens</b>. Ensuite, teste-toi.</div>
  ${B[b].x.map(signHTML).join('')}
  <button class="btn p" id="qz">Je suis prêt : me tester (${ks.length})</button>`;
  $('bk').onclick = () => history.back();
  $('qz').onclick = () => quiz(ks, B[b].n, () => {
    if (S.learned[b] == null) { S.learned[b] = dayNum(); save(); }
    onDone();
  });
}
function formes() {
  sub(false);
  const sh = (svg, t) => `<div class="shape"><svg viewBox="0 0 44 44">${svg}</svg>${t}</div>`;
  V.innerHTML = `<button class="back" id="bk">‹ Retour</button>
  <div class="head"><div class="k">Les bases</div><h1>Le code des formes</h1></div>
  <div class="card"><p class="small mute" style="margin-top:0">La forme et la couleur donnent la famille du panneau avant même de lire le dessin.</p>
  <div class="shapes">
   ${sh('<polygon points="22,4 41,38 3,38" fill="#fff" stroke="#d62828" stroke-width="5" stroke-linejoin="round"/>', 'Danger')}
   ${sh('<circle cx="22" cy="22" r="18" fill="#fff" stroke="#d62828" stroke-width="6"/>', 'Interdiction')}
   ${sh('<circle cx="22" cy="22" r="19" fill="#1f5fc8"/>', 'Obligation')}
   ${sh('<rect x="4" y="4" width="36" height="36" rx="4" fill="#1f5fc8"/>', 'Indication')}
   ${sh('<circle cx="22" cy="22" r="18" fill="#fff" stroke="#222" stroke-width="2"/><line x1="10" y1="34" x2="34" y2="10" stroke="#222" stroke-width="5"/>', 'Fin de…')}
   ${sh('<polygon points="22,4 41,38 3,38" fill="#f4c430" stroke="#d62828" stroke-width="5" stroke-linejoin="round"/>', 'Temporaire')}
  </div></div>
  <div class="card"><b>La méthode</b><ol class="small" style="padding-left:18px;margin:8px 0 0">
   <li><b>Comprendre</b> : reconnais la famille grâce à la forme.</li>
   <li><b>Lire</b> la leçon du jour à voix haute.</li>
   <li><b>Se tester</b> : chaque erreur revient le lendemain.</li>
   <li><b>Répéter</b> : un panneau réussi revient après 1, 3, 7 puis 15 jours.</li>
   <li><b>Appliquer</b> : dans la rue, nomme chaque panneau que tu croises.</li></ol></div>`;
  $('bk').onclick = () => history.back();
}
function pairs() {
  sub(false);
  const P = [['Stationnement interdit', '1 barre', 'Arrêt et stationnement interdits', 'croix'], ['Vitesse maximale', 'rond rouge', 'Vitesse minimale', 'rond bleu'],
    ['Cédez le passage', 'ralentir, céder', 'Stop', 'arrêt complet obligatoire'], ['Route prioritaire', 'losange jaune', 'Fin de route prioritaire', 'losange barré'],
    ['Priorité à droite', 'triangle avec X', 'Vous êtes prioritaire', 'triangle, grosse flèche'], ['Sens interdit', 'barre blanche', 'Circulation interdite', 'rond blanc vide']];
  V.innerHTML = `<button class="back" id="bk">‹ Retour</button>
  <div class="head"><div class="k">Les bases</div><h1>Les pièges en paires</h1></div>
  <div class="card"><table class="pairs">${P.map(p => `<tr><td><b>${p[0]}</b><br><span class="small mute">${p[1]}</span></td><td><b>${p[2]}</b><br><span class="small mute">${p[3]}</span></td></tr>`).join('')}</table></div>`;
  $('bk').onclick = () => history.back();
}

/* ================= Apprendre avec les diapos ================= */
function diapoLearn(s, start) {
  sub(true);
  const L = SER[s], A = window.ANNO[s] || {};
  let n = start || 0, shown = false;
  function draw() {
    const q = L[n], a = A[q.i] || {c: [], m: ''}, keys = (q.k || '').split('');
    if (!S.dl) S.dl = {};
    if ((S.dl[s] || 0) < n + 1) { S.dl[s] = n + 1; save(); }
    V.innerHTML = `<div class="ftop"><button class="x" id="qx" aria-label="Quitter">✕</button><div class="pbar"><i style="width:${(n + 1) / L.length * 100}%"></i></div><span class="cnt">${n + 1}/${L.length}</span></div>
     <div class="qtitle">Série ${s} · apprendre avec les diapos</div>
     <div class="dslide ${shown ? 'show' : ''}" id="ds"><img src="${q.q}" alt="">
      ${hlHTML(a)}</div>
     <div id="info">${shown ? `
      ${cuesHTML(a)}
      <div class="answer"><span class="k">${keys.join(' + ') || '?'}</span><span class="t">${a.m || ''}</span></div>
      ${q.e ? `<div class="expl memo">💡 ${q.e}</div>` : ''}`
      : `<div class="qq">Regarde bien la diapo : qu'est-ce qui te permet de trouver la réponse ?</div>
      <button class="btn p" id="rv">👁️ Montrer les indices et la réponse</button>`}</div>
     <div class="nav2"><button class="btn s" id="pv" ${n ? '' : 'disabled'}>‹ Précédente</button><button class="btn ${shown ? 'p' : 's'}" id="nx">${n + 1 < L.length ? 'Suivante ›' : 'Terminer'}</button></div>`;
    $('qx').onclick = () => history.back();
    if ($('rv')) $('rv').onclick = () => { shown = true; draw(); };
    $('pv').onclick = () => { n--; shown = false; draw(); };
    $('nx').onclick = () => { if (n + 1 < L.length) { n++; shown = false; draw(); } else end(); };
    if (n + 1 < L.length) { const pre = new Image(); pre.src = L[n + 1].q; }
    window.scrollTo(0, 0);
  }
  function end() {
    S.days[dayNum()] = 1; save();
    V.innerHTML = `<div class="result"><div class="emoji">🎓</div><div class="score">Série ${s}</div><div class="msg">Tu as vu les ${L.length} diapos commentées. Teste-toi maintenant dans les conditions de l'examen !</div></div>
     <button class="btn p" id="ts">Faire la série ${s} (correction immédiate)</button><button class="btn s" id="bk">Revenir à Apprendre</button>`;
    $('ts').onclick = () => serie(s, () => goTab('learn'));
    $('bk').onclick = () => goTab('learn');
  }
  draw();
}

/* ================= QCM panneaux ================= */
function distractors(k) {
  const it = IDX[k], b = BLK[k], fam = b.replace(/\d+$/, '');
  const seen = new Set([it.l]), out = [];
  const pools = [shuffle(keysOf(b)), shuffle(ALLK.filter(x => BLK[x] !== b && BLK[x].replace(/\d+$/, '') === fam)),
    shuffle(ALLK.filter(x => !SELF.has(BLK[x])))];
  for (const pool of pools) for (const x of pool) {
    if (out.length >= 3) break;
    const l = IDX[x].l; if (!seen.has(l)) { seen.add(l); out.push(l); }
  }
  return out;
}
function quiz(keys, title, onEnd, contLabel) {
  sub(true);
  const list = shuffle(keys); let n = 0, ok = 0; const miss = [];
  const quit = () => history.back();
  function frame(inner) {
    return `<div class="ftop"><button class="x" id="qx" aria-label="Quitter">✕</button><div class="pbar"><i style="width:${n / list.length * 100}%"></i></div><span class="cnt">${Math.min(n + 1, list.length)}/${list.length}</span></div>
    <div class="qtitle">${title}</div>${inner}`;
  }
  function next() { stopT(); n++; step(); }
  function step() {
    if (n >= list.length) return end();
    const k = list[n], it = IDX[k], self = SELF.has(BLK[k]);
    if (self) {
      V.innerHTML = frame(`<div class="qcard wide"><img src="${it.i}" alt=""></div>
       <div class="qq">Que montre cette scène ? Qui passe ?</div><div id="qa"><button class="btn p" id="see">Voir la réponse</button></div>`);
      $('see').onclick = () => {
        $('qa').innerHTML = `<div class="ans"><div class="l">${it.l}</div><div class="small mute">${it.d}</div></div>
         <div class="row"><button class="btn r" id="ko">✗ Raté</button><button class="btn g" id="okb">✓ Je savais</button></div>`;
        $('okb').onclick = () => { answer(k, true); ok++; next(); };
        $('ko').onclick = () => { answer(k, false); miss.push(k); next(); };
      };
    } else {
      const opts = shuffle([it.l, ...distractors(k)]);
      V.innerHTML = frame(`<div class="qcard"><img src="${it.i}" alt=""></div>
       <div class="qq">Que signifie ce panneau ?</div>
       <div class="choices">${opts.map((o, i) => `<button class="choice" data-o="${i}"><span class="lt">${'ABCD'[i]}</span><span>${o}</span></button>`).join('')}</div><div id="qa"></div>`);
      V.querySelectorAll('.choice').forEach(btn => btn.onclick = () => {
        if (V.querySelector('.choice.good')) return;
        const pick = opts[+btn.dataset.o], right = pick === it.l;
        V.querySelectorAll('.choice').forEach(c => {
          const o = opts[+c.dataset.o];
          c.classList.add(o === it.l ? 'good' : c === btn ? 'bad' : 'dim');
        });
        answer(k, right); if (right) ok++; else miss.push(k);
        $('qa').innerHTML = `<div class="fb ${right ? 'ok' : 'ko'}"><b>${right ? '✓ Bonne réponse' : '✗ C\'était : ' + it.l}</b>${it.d}</div>
          <button class="btn p" id="nx">Suivant ›</button>`;
        $('nx').onclick = next;
        if (right) TIMER = setTimeout(next, 1600);
        $('nx').scrollIntoView({block: 'nearest', behavior: 'smooth'});
      });
    }
    $('qx').onclick = quit;
    if (n + 1 < list.length) { const pre = new Image(); pre.src = IDX[list[n + 1]].i; }
  }
  function end() {
    const pc = Math.round(ok / list.length * 100);
    S.hist.push({d: dayNum(), type: 'quiz', t: title, ok, tot: list.length}); save();
    V.innerHTML = `<div class="result"><div class="emoji">${pc >= 80 ? '🎉' : pc >= 50 ? '💪' : '📚'}</div><div class="score">${ok} / ${list.length}</div>
     <div class="msg">${pc >= 80 ? 'Excellent, continue comme ça !' : pc >= 50 ? 'Pas mal ! Les ratés reviendront demain.' : 'Relis la leçon, les ratés reviendront demain.'}</div></div>
     <button class="btn p" id="cont">${contLabel || 'Continuer'}</button>
     ${miss.length && !contLabel ? `<button class="btn s" id="redo">Refaire mes ${miss.length} erreur${miss.length > 1 ? 's' : ''}</button><h2>À revoir</h2>${miss.map(k => signHTML(IDX[k])).join('')}` : ''}`;
    $('cont').onclick = onEnd;
    if ($('redo')) $('redo').onclick = () => quiz(miss, title + ' · erreurs', onEnd);
    window.scrollTo(0, 0);
  }
  step();
}
function pause(onEnd) {
  const learned = ALLK.filter(k => S.learned[BLK[k]] != null);
  const base = learned.length >= 10 ? learned : ALLK.filter(k => !SELF.has(BLK[k]));
  const pick = [...new Set([...shuffle(errKeys()).slice(0, 3), ...shuffle(dueKeys()).slice(0, 2), ...shuffle(base)])].slice(0, 6);
  // 4 diapos : d'abord celles à revoir, puis des diapos jamais vues, sinon au hasard
  const all = Object.keys(SLD).map(Number).filter(i => SLD[i].q.k);
  const slides = [...new Set([...dRev().slice(0, 2), ...shuffle(all.filter(i => !S.dm[i])), ...shuffle(all)])].slice(0, 4);
  quiz(pick, 'Pause café ☕ · panneaux', () => serie('rev', onEnd, slides, 'Pause café ☕ · diapos'), 'Passer aux 4 diapos ›');
}

/* ================= Onglet Examen ================= */
function examTab() {
  V.innerHTML = `<h1>Examen</h1>
  <div class="card"><b>📝 Examen blanc</b>
   <div class="small mute" style="margin:4px 0 8px">Comme le jour J : la diapo défile toute seule, tu coches sur une fiche identique à la vraie (8 blocs de 5). Correction à la fin. Admis avec 5 fautes maximum.</div>
   <div class="small"><b>Temps par diapo</b></div><div class="seg">${[5, 10].map(v => `<button data-et="${v}" class="${S.exT === v ? 'on' : ''}">${v} s</button>`).join('')}</div>
   <div class="small" style="margin-top:10px"><b>Ordre des blocs sur la fiche</b> <span class="mute">(demande à ton moniteur)</span></div>
   <div class="seg"><button data-eo="lig" class="${S.exOrd === 'lig' ? 'on' : ''}">Gauche → droite</button><button data-eo="col" class="${S.exOrd === 'col' ? 'on' : ''}">Colonne de gauche d'abord</button></div>
   <div class="small" style="margin-top:10px"><b>Choisis une série</b></div>
   <div class="seg">${SN.map(s => `<button data-ex="${s}">${s}${S.exb[s] != null ? '<br><small>' + S.exb[s] + '</small>' : ''}</button>`).join('')}</div>
   <button class="btn p" data-ex="rnd">🎲 Examen aléatoire (40 diapos)</button></div>
  <h2>Séries d'entraînement</h2>
  <div class="card"><div class="small mute">Correction tout de suite après chaque question, avec l'explication. Objectif : au moins 35 / 40.</div>
   <div class="small" style="margin-top:8px"><b>Minuteur par question</b></div>
   <div class="seg">${[0, 5, 10].map(v => `<button data-tm="${v}" class="${S.timer === v ? 'on' : ''}">${v ? v + ' s' : 'Sans'}</button>`).join('')}</div></div>
  ${SN.map(s => { const v = S.ser[s]; return `<div class="card ser"><div class="num">${s}</div><div style="flex:1"><b>Série ${s}</b><div class="best">${SER[s].length} questions · ${v == null ? 'pas encore faite' : 'meilleur : ' + v + ' / ' + SER[s].length}${S.serr[s] && S.serr[s].length ? ' · <a href="#" data-f="' + s + '">refaire ' + S.serr[s].length + ' faute(s)</a>' : ''}</div></div><button class="btn p play" data-s="${s}" aria-label="Lancer la série ${s}">▶</button></div>`; }).join('')}`;
  const back = () => goTab('exam');
  V.querySelectorAll('[data-et]').forEach(b => b.onclick = () => { S.exT = +b.dataset.et; save(); examTab(); });
  V.querySelectorAll('[data-eo]').forEach(b => b.onclick = () => { S.exOrd = b.dataset.eo; save(); examTab(); });
  V.querySelectorAll('[data-tm]').forEach(b => b.onclick = () => { S.timer = +b.dataset.tm; save(); examTab(); });
  V.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => exam(b.dataset.ex, back));
  V.querySelectorAll('[data-s]').forEach(b => b.onclick = () => serie(b.dataset.s, back));
  V.querySelectorAll('a[data-f]').forEach(a => a.onclick = e => { e.preventDefault(); const s = a.dataset.f; serie(s, back, S.serr[s].slice()); });
}
function serie(s, back, only, label) {
  sub(true);
  const R = s === 'rev', all = R ? only.map(i => SLD[i].q) : SER[s], list = R ? all : only ? all.filter(x => only.includes(x.i)) : all;
  let n = 0, ok = 0, sel = new Set(), done = false; const wrong = [];
  function finish() {
    stopT();
    if (!only && (S.ser[s] == null || ok > S.ser[s])) S.ser[s] = ok;
    if (!R) S.serr[s] = wrong.slice();
    if (!only && !label) pushResult('serie', 'Série ' + s, ok, list.length, wrong);
    S.hist.push({d: dayNum(), type: 'serie', t: label || (R ? 'Révision des diapos' : null) || 'Série ' + s + (only ? ' · fautes' : ''), ok, tot: list.length, part: !!only});
    S.days[dayNum()] = 1; save();
    const good = ok >= list.length - 5 && !only;
    V.innerHTML = `<div class="result"><div class="emoji">${good ? '🎉' : '💪'}</div><div class="score">${ok} / ${list.length}</div>
     <div class="msg">${good ? 'Niveau examen atteint !' : wrong.length ? wrong.length + ' faute(s). Refais-les tout de suite pendant que c\'est frais.' : 'Aucune faute 👏'}</div></div>
     <button class="btn p" id="cont">Continuer</button>
     ${wrong.length ? `<button class="btn s" id="rw">Refaire mes ${wrong.length} faute(s)</button>` : ''}`;
    $('cont').onclick = back;
    if ($('rw')) $('rw').onclick = () => serie(s, back, wrong.slice());
    window.scrollTo(0, 0);
  }
  function step() {
    stopT();
    if (n >= list.length) return finish();
    const it = list[n]; sel = new Set(); done = false;
    V.innerHTML = `<div class="ftop"><button class="x" id="qx" aria-label="Quitter">✕</button><div class="pbar"><i style="width:${n / list.length * 100}%"></i></div><span class="cnt">${n + 1}/${list.length}</span></div>
     <div class="qtitle">${label ? label + ' · série ' + SLD[it.i].s : R ? 'Révision · série ' + SLD[it.i].s : 'Série ' + s + (only ? ' · mes fautes' : '')} · ${ok} juste(s)</div>
     ${S.timer ? `<div class="tbar" id="tb"><i id="tbi" style="width:100%"></i></div><div class="tnum" id="tn">${S.timer}</div>` : ''}
     <div class="slide"><img src="${it.q}" alt=""></div>
     <div class="opts">${'ABCD'.split('').map(l => `<button data-l="${l}">${l}</button>`).join('')}</div>
     <div id="vd"></div>
     <button class="btn p" id="val">Valider</button>
     <div class="hint">Plusieurs bonnes réponses possibles : touche toutes celles qui sont justes.</div>`;
    $('qx').onclick = () => history.back();
    V.querySelectorAll('.opts button').forEach(b => b.onclick = () => { if (done) return; const l = b.dataset.l; sel.has(l) ? sel.delete(l) : sel.add(l); b.classList.toggle('sel'); });
    $('val').onclick = validate;
    if (S.timer) {
      let left = S.timer; const img = V.querySelector('.slide img');
      const start = () => {
        if (TIMER || done) return; const bi = $('tbi'); if (!bi) return;
        bi.style.transition = 'width ' + S.timer + 's linear';
        requestAnimationFrame(() => requestAnimationFrame(() => { bi.style.width = '0%'; }));
        TIMER = setInterval(() => { left--; const tn = $('tn'); if (tn) tn.textContent = Math.max(left, 0); if (left <= 3 && $('tb')) $('tb').classList.add('low'); if (left <= 0) validate(); }, 1000);
      };
      if (img.complete) start(); else { img.onload = start; img.onerror = start; }
    }
    if (n + 1 < list.length) { const pre = new Image(); pre.src = list[n + 1].q; }
  }
  function validate() {
    if (done) return; done = true; stopT(); const it = list[n];
    if (!it.k) {
      V.querySelector('.opts').outerHTML = '<div class="card small mute" style="margin-top:12px">Correction absente pour cette diapo : dis toi-même si tu avais juste.</div><div class="row"><button class="btn r" id="ko">✗ Faux</button><button class="btn g" id="okb">✓ Juste</button></div>';
      $('val').remove(); $('okb').onclick = () => { ok++; dAnswer(it.i, true); save(); n++; step(); }; $('ko').onclick = () => { wrong.push(it.i); dAnswer(it.i, false); save(); n++; step(); }; return;
    }
    const good = new Set(it.k.split('')), right = sel.size === good.size && [...sel].every(x => good.has(x));
    V.querySelectorAll('.opts button').forEach(b => { const l = b.dataset.l; b.classList.remove('sel'); if (good.has(l)) b.classList.add('good'); else if (sel.has(l)) b.classList.add('bad'); });
    if (right) ok++; else wrong.push(it.i);
    dAnswer(it.i, right); save();
    let h = right ? '<div class="verdict ok">✓ Juste</div>' : `<div class="verdict ko">✗ ${sel.size ? 'Faux' : 'Temps écoulé'} – réponse : ${it.k.split('').join(' + ')}</div>`;
    const a = !right && ((window.ANNO || {})[SLD[it.i].s] || {})[it.i];
    if (a && a.c.length) { // montre les indices à repérer
      const sl = V.querySelector('.slide'); sl.className = 'dslide'; sl.insertAdjacentHTML('beforeend', hlHTML(a));
      requestAnimationFrame(() => requestAnimationFrame(() => sl.classList.add('show')));
      h += '<div class="small mute" style="margin-top:10px"><b>À repérer sur la diapo :</b></div>' + cuesHTML(a) + (a.m ? `<div class="answer"><span class="k">${it.k.split('').join(' + ')}</span><span class="t">${a.m}</span></div>` : '');
    }
    if (!right) h += '<div class="small mute" style="margin-top:8px">↻ Cette diapo reviendra demain dans tes révisions.</div>';
    if (it.e) h += `<div class="expl">💡 ${it.e}</div>`;
    $('vd').innerHTML = h;
    const v = $('val'); v.textContent = 'Suivant ›'; v.onclick = () => { stopT(); n++; step(); };
    if (right && !it.e) TIMER = setTimeout(() => { TIMER = null; n++; step(); }, 900);
  }
  step();
}
function ficheHTML(n, ans, res) {
  const cells = [];
  for (let b = 0; b < 8; b++) {
    let h = `<div class="blkf"><table>`;
    for (let r = 0; r < 5; r++) {
      const q = b * 5 + r, off = q >= n; h += `<tr><td class="rn">${r + 1}</td>`;
      for (const l of 'ABCD') {
        let c = '';
        if (off) c = 'off';
        else if (res) { const k = res[q] || '', s = ans[q]; if (s.has(l) && k.includes(l)) c = 'g'; else if (s.has(l)) c = 'r'; else if (k.includes(l)) c = 'm'; }
        else if (ans[q].has(l)) c = 'x';
        h += `<td class="${c}" data-q="${q}" data-l="${l}">${l}</td>`;
      }
      h += '</tr>';
    }
    cells[b] = h + '</table></div>';
  }
  const out = new Array(8);
  for (let b = 0; b < 8; b++) out[S.exOrd === 'col' ? (b < 4 ? b * 2 : (b - 4) * 2 + 1) : b] = cells[b];
  return `<div class="fiche">${out.join('')}</div>`;
}
function exam(s, back) {
  sub(true);
  const list = s === 'rnd' ? shuffle(SN.flatMap(x => SER[x])).slice(0, 40) : SER[s];
  const n = list.length, ans = list.map(() => new Set()); let cur = 0;
  function bind() {
    V.querySelectorAll('.blkf td[data-q]').forEach(td => {
      if (td.classList.contains('off')) return;
      td.onclick = () => { const q = +td.dataset.q, l = td.dataset.l; ans[q].has(l) ? ans[q].delete(l) : ans[q].add(l); td.classList.toggle('x'); };
    });
  }
  function step() {
    stopT(); if (cur >= n) return finish(); const it = list[cur];
    V.innerHTML = `<div class="exhead"><div class="exq"><button class="x" id="qx" aria-label="Quitter">✕</button><span class="big">Question ${cur + 1}</span><span class="small mute">${s === 'rnd' ? 'Aléatoire' : 'Série ' + s}</span></div>
     <div class="tbar" id="tb"><i id="tbi" style="width:100%"></i></div>
     <div class="slide"><img src="${it.q}" alt=""></div></div>
     ${ficheHTML(n, ans, null)}
     <button class="btn s" id="nx">Question suivante ›</button>`;
    bind(); $('qx').onclick = () => { if (confirm('Abandonner l\'examen ?')) history.back(); }; $('nx').onclick = () => { cur++; step(); };
    let left = S.exT; const img = V.querySelector('.slide img');
    const start = () => {
      if (TIMER) return; const bi = $('tbi'); if (!bi) return;
      bi.style.transition = 'width ' + S.exT + 's linear';
      requestAnimationFrame(() => requestAnimationFrame(() => { bi.style.width = '0%'; }));
      TIMER = setInterval(() => { left--; if (left <= 2 && $('tb')) $('tb').classList.add('low'); if (left <= 0) { cur++; step(); } }, 1000);
    };
    if (img.complete) start(); else { img.onload = start; img.onerror = start; }
    if (cur + 1 < n) { const pre = new Image(); pre.src = list[cur + 1].q; }
  }
  function finish() {
    stopT();
    V.innerHTML = `<div class="card"><b>Fin de l'épreuve</b><div class="small mute" style="margin-top:4px">Vérifie ta fiche : tu peux encore corriger des cases avant de rendre.</div></div>
     ${ficheHTML(n, ans, null)}<button class="btn p" id="rd">Rendre ma fiche</button><button class="btn s" id="qb">Abandonner</button>`;
    bind(); $('qb').onclick = () => history.back(); $('rd').onclick = correct; window.scrollTo(0, 0);
  }
  function correct() {
    const keys = list.map(x => x.k); let ok = 0; const wrong = [];
    list.forEach((it, q) => { if (!it.k) return; const g = new Set(it.k.split('')), r = ans[q].size === g.size && [...ans[q]].every(x => g.has(x)); dAnswer(it.i, r); if (r) ok++; else wrong.push(q); });
    const tot = list.filter(x => x.k).length, pass = tot - ok <= 5;
    if (s !== 'rnd') { const prev = S.exb[s] ? parseInt(S.exb[s]) : -1; if (ok > prev) S.exb[s] = ok + '/' + tot; }
    pushResult('exam', s === 'rnd' ? 'Examen aléatoire' : 'Examen série ' + s, ok, tot, wrong.map(q => list[q].i));
    S.hist.push({d: dayNum(), type: 'exam', t: s === 'rnd' ? 'Examen aléatoire' : 'Examen série ' + s, ok, tot}); S.days[dayNum()] = 1; save();
    V.innerHTML = `<div class="result"><div class="emoji">${pass ? '🎉' : '📚'}</div><div class="score">${ok} / ${tot}</div>
     <div class="msg">${pass ? 'Admis (5 fautes maximum) !' : 'Pas encore : ' + (tot - ok) + ' fautes. Revois-les ci-dessous.'}</div></div>
     <button class="btn p" id="cont">Continuer</button>
     <div class="small mute" style="margin:6px 2px">Vert = juste, rouge = mauvaise case, contour vert = case oubliée.</div>
     ${ficheHTML(n, ans, keys)}
     ${wrong.length ? '<h2>Tes fautes</h2>' + wrong.map(q => { const it = list[q]; return `<div class="wrong"><img src="${it.q}" alt=""><div><b>Q${q + 1}</b> · bonne réponse : <b>${it.k.split('').join(' + ')}</b> · toi : ${[...ans[q]].sort().join(' + ') || 'rien'}${it.e ? '<div class="expl">💡 ' + it.e + '</div>' : ''}</div></div>`; }).join('') : ''}
     <button class="btn s" id="again">Refaire un examen</button>`;
    $('cont').onclick = back;
    $('again').onclick = () => exam(s, back);
    window.scrollTo(0, 0);
  }
  step();
}

/* ================= Mes erreurs ================= */
function errorsView(back) {
  sub();
  const ek = errKeys(), de = dErr(), dr = dRev();
  const thumbs = de.slice().sort((a, b) => S.dm[b].w - S.dm[a].w).slice(0, 12);
  V.innerHTML = `<h1>Mes erreurs</h1>
  <div class="card small">↻ Ce que tu rates revient tout seul : <b>le lendemain</b>, puis <b>3 jours</b> après, puis <b>une semaine</b> après. Une erreur disparaît quand tu la réussis <b>2 fois de suite</b>.</div>
  <h2>Diapos d'examen</h2>
  ${de.length ? `<div class="card">
    <div class="small mute">${de.length} diapo${de.length > 1 ? 's' : ''} ratée${de.length > 1 ? 's' : ''} · ${dr.length} à revoir aujourd'hui</div>
    <div class="thumbs">${thumbs.map(i => `<div><img src="${SLD[i].q.q}" alt="" loading="lazy"><span>S${SLD[i].s}${S.dm[i].w > 1 ? ' · ✗' + S.dm[i].w : ''}</span></div>`).join('')}</div>
    ${dr.length ? `<button class="btn p" id="e-dr">🎬 Revoir les ${dr.length} diapos du jour</button>` : ''}
    <button class="btn ${dr.length ? 's' : 'p'}" id="e-da">Revoir toutes mes diapos ratées</button></div>`
   : '<div class="card empty">Aucune diapo ratée pour l\'instant. Fais une série dans l\'onglet Examen : tes fautes arriveront ici.</div>'}
  <h2>Panneaux</h2>
  ${ek.length ? `<div class="card"><div class="small mute">${ek.length} panneau${ek.length > 1 ? 'x' : ''} à retravailler</div>
    <button class="btn p" id="e-pa">🚦 Revoir mes panneaux ratés</button></div>`
   : '<div class="card empty">Aucun panneau raté 👍</div>'}
  <button class="btn s" id="e-bk">‹ Retour</button>`;
  if ($('e-dr')) $('e-dr').onclick = () => serie('rev', back, dr);
  if ($('e-da')) $('e-da').onclick = () => serie('rev', back, shuffle(de).slice(0, 30));
  if ($('e-pa')) $('e-pa').onclick = () => quiz(ek, 'Mes erreurs', back);
  $('e-bk').onclick = back;
}

/* ================= Onglet Progrès ================= */
function prog() {
  const rd = readiness(), ec = errKeys().length + dErr().length;
  const exams = S.hist.filter(h => h.type === 'exam');
  const be = exams.reduce((a, h) => !a || h.ok / h.tot > a.ok / a.tot ? h : a, null), bestEx = be ? be.ok + '/' + be.tot : '–';
  const hist = S.hist.slice(-10).reverse();
  V.innerHTML = `<h1>Mes progrès</h1>
  <div class="card" style="text-align:center">
   <div class="ring" style="display:inline-block">${ring(rd, 132, 12, 'var(--pri)', 'var(--line)')}<div class="v" style="font-size:1.8rem">${rd}%<small style="font-size:.72rem;color:var(--mute)">prêt</small></div></div>
   <div class="small mute" style="margin-top:6px">${examPart() == null ? 'Fais un examen blanc ou une série pour mesurer ton niveau d\'examen.' : 'Calculé sur tes panneaux maîtrisés et tes 3 derniers examens ou séries.'}</div>
   <div class="stats"><div class="stat"><b>${masteredCount()}</b><span>panneaux maîtrisés / ${ALLK.length}</span></div><div class="stat"><b>🔥 ${streak()}</b><span>jours d'affilée</span></div><div class="stat"><b>${bestEx}</b><span>meilleur examen blanc</span></div></div>
  </div>
  ${ec ? `<button class="btn r" id="err">❌ Mes erreurs : ${ec} à retravailler</button>` : ''}
  <h2>Par thème</h2>
  <div class="card">${ORDER.map(b => { const p = Math.round(mastery(keysOf(b)) * 100); return `<div class="th"><b>${B[b].n}</b><span class="mute">${p} %</span></div><div class="bar ${p >= 80 ? 'ok' : ''}"><i style="width:${p}%"></i></div>`; }).join('')}</div>
  <h2>Historique</h2>
  <div class="card">${hist.length ? hist.map(h => `<div class="hist"><span>${h.t}<br><span class="small mute">${fmt(h.d)}</span></span><span class="sc">${h.ok} / ${h.tot}</span></div>`).join('') : '<div class="empty">Tes tests apparaîtront ici.</div>'}</div>
  <h2>Mon profil</h2>
  ${Cloud.on && !S.cloud ? `<div class="card acct"><div class="small"><b>🎯 Tu t'entraînes seul</b> · ta progression reste sur ce téléphone.</div>
   <button class="btn p" id="joi">🏫 Rejoindre mon auto-école</button><button class="btn s" id="sav">💾 Créer un compte pour sauvegarder</button>
   <button class="lnk" id="lgi">J'ai déjà un compte</button></div>` : ''}
  ${S.cloud && !S.cloud.ecole ? `<div class="card acct"><div class="small"><b>🎯 Sans auto-école</b> · 📱 ${esc(S.cloud.tel)} · ${S.syncAt ? '✓ progression sauvegardée' : 'sauvegarde en attente'}</div>
   <button class="btn p" id="joi">🏫 Rejoindre mon auto-école</button></div>` : ''}
  ${S.cloud && S.cloud.ecole ? `<div class="card acct"><div class="small">🏫 <b>${esc(S.cloud.ecole.nom)}</b></div>
   <div class="small" style="margin-top:4px">👤 Moniteur : <b>${S.cloud.moniteur ? esc(S.cloud.moniteur.nom) : 'pas encore choisi'}</b> · <a href="#" id="chm">changer</a></div>
   <div class="small mute" style="margin-top:4px">📱 ${esc(S.cloud.tel)} · ${S.q.length ? '⏳ ' + S.q.length + ' résultat(s) en attente d\'envoi' : S.syncAt ? '✓ Synchronisé ' + fmt(dayNum(new Date(S.syncAt))) : 'pas encore synchronisé'}</div></div>` : ''}
  <div class="card"><div class="small">${S.name ? '<b>' + esc(S.name) + '</b> · ' : ''}Examen le <b>${fmt(S.exam)}</b> · <b>${S.min} min</b> par jour</div>
   <button class="btn s" id="edit">Modifier mon profil</button>
   <button class="btn r" id="reset">Effacer toute ma progression</button>
   ${S.cloud ? '<button class="btn s" id="logout">Se déconnecter de ce téléphone</button>' : ''}</div>
  <button class="item" id="credits"><span class="badge">©</span><div class="bd"><div class="t">Crédits des images</div><div class="d">Panneaux officiels : Wikimedia Commons</div></div><span class="chev">›</span></button>
  <p class="small mute" style="text-align:center">Fonctionne sans internet · ${ALLK.length} panneaux · ${SN.length} séries</p>`;
  if ($('err')) $('err').onclick = () => errorsView(() => goTab('prog'));
  $('edit').onclick = () => onboarding(true);
  const back = () => goTab('prog');
  if ($('joi')) $('joi').onclick = () => compte(back, {mode: S.cloud ? 'join' : 'code', cancel: true});
  if ($('sav')) $('sav').onclick = () => compte(back, {mode: 'solo', cancel: true});
  if ($('lgi')) $('lgi').onclick = () => compte(back, {mode: 'login', cancel: true});
  if ($('chm')) $('chm').onclick = e => { e.preventDefault(); choisirMoniteur(); };
  if ($('logout')) $('logout').onclick = deconnexion;
  $('credits').onclick = creditsView;
  $('reset').onclick = () => {
    if (!confirm('Effacer toute ta progression ? Cette action est définitive.')) return;
    const keep = {name: S.name, exam: S.exam, min: S.min, onb: true, cloud: S.cloud, q: S.q};
    S = Object.assign(defaults(), keep); buildToday(true); save(); goTab('home'); toast('Progression effacée');
  };
}

function creditsView() {
  sub(false);
  const C = window.CREDITS || [];
  V.innerHTML = `<button class="back" id="bk">‹ Retour</button>
  <div class="head"><div class="k">À propos</div><h1>Crédits des images</h1></div>
  <div class="card small">Les panneaux de signalisation officiels proviennent de <b>Wikimedia Commons</b>. Ils sont réutilisés selon leur licence (le plus souvent CC BY-SA). Les panneaux propres au Burkina Faso ont été redessinés pour l'application.</div>
  <div class="card">${C.map(c => `<div class="hist"><span>Panneau ${esc(c.code)}<br><span class="small mute">${esc(c.author)}</span></span><span class="small mute" style="text-align:right">${esc(c.license)}</span></div>`).join('')}</div>`;
  $('bk').onclick = () => history.back();
}

/* ================= Démarrage ================= */
renderTab();
if (Cloud.on && S.cloud) { syncNow(true); majProfil(); }
window.addEventListener('online', () => syncNow(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') syncNow(true); });
// Pas de service worker dans l'APK (fichiers déjà locaux) ; ?sw=1 pour le tester en local
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && (location.hostname !== 'localhost' || location.search.includes('sw=1'))) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
