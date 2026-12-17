'use strict';
/* =====================================================================
   Espace moniteur / gérant : suivi des candidats et des examens blancs
   ===================================================================== */
const $ = id => document.getElementById(id);
const V = $('view');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const SLD = {}; Object.keys(window.SER || {}).forEach(s => window.SER[s].forEach(q => { SLD[q.i] = {s, q}; }));
const jour = d => new Date(d).toLocaleDateString('fr-FR', {weekday: 'short', day: 'numeric', month: 'short'});
const heure = d => new Date(d).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
const depuis = d => d ? Math.floor((Date.now() - new Date(d)) / 864e5) : null;
let toastT;
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3000); }
const busy = (b, t) => { b.disabled = true; b.dataset.t = b.textContent; b.textContent = t || 'Patiente…'; };
const free = b => { b.disabled = false; b.textContent = b.dataset.t; };

let ME = null, CODES = null, DATA = null, F = {q: '', m: '', tri: 'act'};

/* ---------------- Connexion / inscription ---------------- */
function login(mode) {
  if (!Cloud.on) { V.innerHTML = '<div class="card">L\'application n\'est pas encore reliée à son serveur (config.js).</div>'; return; }
  mode = mode || 'login';
  if (mode === 'login') {
    V.innerHTML = `<div class="onb"><img class="logo" src="icons/icon-192.png" alt="">
     <h1>Espace moniteur</h1><p>Suis la progression et les examens blancs de tes élèves.</p>
     <label class="small mute" for="tl">Numéro de téléphone</label><input id="tl" class="field" type="tel" autocomplete="tel" placeholder="Ex. 70 12 34 56">
     <label class="small mute" for="pw">Mot de passe</label><input id="pw" class="field" type="password" autocomplete="current-password">
     <div class="sp"></div><button class="btn p" id="ok">Me connecter</button>
     <button class="lnk" id="sg">Créer un compte moniteur ou gérant</button></div>`;
    $('pw').onkeydown = e => { if (e.key === 'Enter') $('ok').click(); };
    $('sg').onclick = () => login('signup');
    $('ok').onclick = async () => {
      const b = $('ok'); busy(b, 'Connexion…');
      try { const p = await Cloud.connecter($('tl').value, $('pw').value); await entrer(p); }
      catch (e) { free(b); toast(Cloud.err(e)); }
    };
  } else {
    V.innerHTML = `<div class="onb"><button class="back" id="bk">‹ Retour</button>
     <h1>Créer mon compte</h1><p>Le gérant de l'auto-école te donne le code de l'école et ton code d'accès.</p>
     <label class="small mute" for="ec">Code de l'auto-école</label><input id="ec" class="field up" maxlength="12" placeholder="Ex. SAHEL">
     <label class="small mute" for="cs">Code d'accès moniteur (ou gérant)</label><input id="cs" class="field up" maxlength="12" autocomplete="off">
     <label class="small mute" for="nm">Nom et prénom</label><input id="nm" class="field" maxlength="60" autocomplete="name">
     <label class="small mute" for="tl">Numéro de téléphone</label><input id="tl" class="field" type="tel" autocomplete="tel" placeholder="Ex. 70 12 34 56">
     <label class="small mute" for="pw">Mot de passe (8 caractères minimum)</label><input id="pw" class="field" type="password" autocomplete="new-password">
     <div class="sp"></div><button class="btn p" id="ok">Créer mon compte</button></div>`;
    $('bk').onclick = () => login('login');
    $('ok').onclick = async () => {
      const ec = $('ec').value.trim().toUpperCase(), cs = $('cs').value.trim(), nm = $('nm').value.trim(), tl = $('tl').value, pw = $('pw').value;
      if (nm.length < 3) return toast('Écris ton nom et ton prénom');
      if (!Cloud.telOk(tl)) return toast('Numéro de téléphone incorrect');
      if (pw.length < 8) return toast('Mot de passe trop court (8 caractères minimum)');
      const b = $('ok'); busy(b, 'Vérification…');
      try {
        const role = await Cloud.verifierCode(ec, cs);
        if (!role) { free(b); return toast('Code de l\'école ou code d\'accès incorrect'); }
        const p = await Cloud.inscrire({ecole: ec, nom: nm, telephone: tl, code: pw, role, code_secret: cs});
        toast('Compte ' + (role === 'gerant' ? 'gérant' : 'moniteur') + ' créé ✓'); await entrer(p);
      } catch (e) { free(b); toast(Cloud.err(e)); }
    };
  }
}
async function entrer(p) {
  if (!p) throw new Error('Profil introuvable');
  if (p.role === 'candidat') { await Cloud.deconnecter(); throw new Error('Ce compte est un compte candidat : utilise l\'application.'); }
  ME = p;
  if (p.role === 'gerant' || p.role === 'admin') { try { CODES = (await Cloud.sb.rpc('codes_ecole')).data; } catch (e) { CODES = null; } }
  await charger();
}

/* ---------------- Données ---------------- */
async function charger() {
  V.innerHTML = '<div class="card empty">Chargement…</div>';
  const sb = Cloud.sb;
  const [pr, pg, rs] = await Promise.all([
    sb.from('profils').select('id, nom, telephone, role, moniteur_id, actif, created_at').eq('ecole_id', ME.ecole_id).order('nom'),
    sb.from('progression').select('candidat_id, pret, serie_jours, maitrises, date_examen, updated_at'),
    sb.from('resultats').select('id, candidat_id, type, titre, ok, tot, fautes, fait_le').order('fait_le', {ascending: false}).limit(5000),
  ]);
  const e = pr.error || pg.error || rs.error;
  if (e) { V.innerHTML = `<div class="card">${esc(Cloud.err(e))}</div><button class="btn p" onclick="charger()">Réessayer</button>`; return; }
  const prog = Object.fromEntries(pg.data.map(x => [x.candidat_id, x]));
  const staff = pr.data.filter(x => x.role !== 'candidat');
  const cands = pr.data.filter(x => x.role === 'candidat').map(c => {
    const R = rs.data.filter(r => r.candidat_id === c.id), ex = R.filter(r => r.type === 'exam');
    const last3 = ex.slice(0, 3);
    return Object.assign(c, {p: prog[c.id] || {}, R, ex, last: ex[0] || null,
      moy: last3.length ? last3.reduce((a, r) => a + r.ok / r.tot, 0) / last3.length : null,
      admis: last3.length >= 2 && last3.every(r => r.tot - r.ok <= 5)});
  });
  DATA = {staff, cands};
  liste();
}

/* ---------------- Tableau de bord ---------------- */
function entete() {
  const role = {gerant: 'Gérant', admin: 'Administrateur', moniteur: 'Moniteur'}[ME.role];
  return `<div class="mtop"><div><h1>${esc(ME.ecole ? ME.ecole.nom : '')}</h1><div class="who">${role} · ${esc(ME.nom)}</div></div>
   <div class="row" style="gap:6px"><button class="btn s" id="rf" style="width:auto;margin:0;padding:9px 12px">↻</button><button class="btn s" id="lo" style="width:auto;margin:0;padding:9px 12px">Quitter</button></div></div>`;
}
function lier() {
  $('rf').onclick = charger;
  $('lo').onclick = async () => { await Cloud.deconnecter(); ME = null; login(); };
}
function badges(c) {
  const out = [], j = depuis(c.p.updated_at), dx = c.p.date_examen ? Math.ceil((new Date(c.p.date_examen) - Date.now()) / 864e5) : null;
  if (!c.actif) out.push('<span class="chip ko">Désactivé</span>');
  if (c.last) out.push(`<span class="chip ${c.last.tot - c.last.ok <= 5 ? 'ok' : 'ko'}">Dernier examen ${c.last.ok}/${c.last.tot}</span>`);
  else out.push('<span class="chip">Aucun examen blanc</span>');
  if (c.admis) out.push('<span class="chip ok">✓ Prêt (2 examens réussis)</span>');
  if (j != null && j >= 5) out.push(`<span class="chip ko">Inactif ${j} j</span>`);
  if (dx != null && dx >= 0 && dx <= 14) out.push(`<span class="chip mid">Examen dans ${dx} j</span>`);
  return out.join('');
}
function liste() {
  const {staff, cands} = DATA, gerant = ME.role !== 'moniteur';
  const nomMon = id => (staff.find(s => s.id === id) || {}).nom || 'Sans moniteur';
  let L = cands.filter(c => (!F.q || (c.nom + ' ' + c.telephone).toLowerCase().includes(F.q.toLowerCase())) && (!gerant || !F.m || (F.m === '-' ? !c.moniteur_id : c.moniteur_id === F.m)));
  const T = {
    act: (a, b) => new Date(b.p.updated_at || 0) - new Date(a.p.updated_at || 0),
    pret: (a, b) => (a.p.pret || 0) - (b.p.pret || 0),
    exam: (a, b) => (a.p.date_examen || '9999') < (b.p.date_examen || '9999') ? -1 : 1,
    nom: (a, b) => a.nom.localeCompare(b.nom),
  };
  L = L.slice().sort(T[F.tri]);
  const semaine = cands.reduce((a, c) => a + c.ex.filter(r => depuis(r.fait_le) < 7).length, 0);
  const lien = location.origin + '/?ecole=' + encodeURIComponent(ME.ecole.code);
  V.innerHTML = `${entete()}
  <div class="kpis"><div class="kpi"><b>${cands.length}</b><span>élèves</span></div>
   <div class="kpi"><b>${cands.filter(c => depuis(c.p.updated_at) != null && depuis(c.p.updated_at) < 7).length}</b><span>actifs cette semaine</span></div>
   <div class="kpi"><b>${semaine}</b><span>examens blancs (7 j)</span></div>
   <div class="kpi"><b>${cands.filter(c => c.admis).length}</b><span>prêts pour l'examen</span></div></div>
  <details class="card"${cands.length ? '' : ' open'}><summary><b>📲 Inscrire des élèves${gerant ? ' et des moniteurs' : ''}</b></summary>
   <div class="small mute" style="margin-top:8px">Envoie ce lien aux élèves : ils choisissent leur moniteur à l'inscription.</div>
   <div class="copy"><code>${esc(lien)}</code><button data-c="${esc(lien)}">Copier</button></div>
   <div class="small mute">Ou code de l'auto-école à taper dans l'appli : <b>${esc(ME.ecole.code)}</b></div>
   <a class="btn g" style="margin-top:8px" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Révise ton code de la route avec ' + ME.ecole.nom + ' : ' + lien)}">Partager sur WhatsApp</a>
   ${gerant && CODES ? `<div class="small mute" style="margin-top:12px">Code d'accès à donner à tes <b>moniteurs</b> (page ${esc(location.origin)}/moniteur) :</div>
   <div class="copy"><code>${esc(CODES.code_moniteur)}</code><button data-c="${esc(CODES.code_moniteur)}">Copier</button></div>
   <div class="small mute">Moniteurs : ${staff.map(s => esc(s.nom) + ' (' + cands.filter(c => c.moniteur_id === s.id).length + ')').join(' · ') || 'aucun'}</div>` : ''}
  </details>
  <div class="mbar"><input id="q" class="field" placeholder="🔍 Rechercher un élève" value="${esc(F.q)}">
   ${gerant ? `<select id="fm" class="field"><option value="">Tous les moniteurs</option>${staff.map(s => `<option value="${s.id}" ${F.m === s.id ? 'selected' : ''}>${esc(s.nom)}</option>`).join('')}<option value="-" ${F.m === '-' ? 'selected' : ''}>Sans moniteur</option></select>` : ''}
   <select id="tri" class="field">${[['act', 'Activité récente'], ['pret', 'Les moins prêts d\'abord'], ['exam', 'Examen le plus proche'], ['nom', 'Nom']].map(o => `<option value="${o[0]}" ${F.tri === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
  ${L.length ? L.map(c => `<button class="stu" data-id="${c.id}"><div class="n">${esc(c.nom)}</div><div class="pc">${c.p.pret != null ? c.p.pret + ' %' : '–'}<small>prêt</small></div>
    <div class="d">${esc(c.telephone)}${gerant ? ' · ' + esc(nomMon(c.moniteur_id)) : ''} · ${c.p.updated_at ? 'vu ' + jour(c.p.updated_at) : 'jamais synchronisé'}</div>
    <div class="chips">${badges(c)}</div></button>`).join('')
    : `<div class="card empty">${cands.length ? 'Aucun élève ne correspond.' : 'Aucun élève pour l\'instant. Partage le lien d\'inscription ci-dessus.'}</div>`}`;
  lier();
  V.querySelectorAll('[data-c]').forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.c).then(() => toast('Copié ✓'), () => toast('Copie impossible')));
  const q = $('q'); q.oninput = () => { F.q = q.value; const pos = q.selectionStart; liste(); const n = $('q'); n.focus(); n.setSelectionRange(pos, pos); };
  if ($('fm')) $('fm').onchange = e => { F.m = e.target.value; liste(); };
  $('tri').onchange = e => { F.tri = e.target.value; liste(); };
  V.querySelectorAll('[data-id]').forEach(b => b.onclick = () => eleve(b.dataset.id));
}

/* ---------------- Fiche élève ---------------- */
function eleve(id) {
  const c = DATA.cands.find(x => x.id === id), gerant = ME.role !== 'moniteur';
  const tel = c.telephone.replace(/\D/g, '');
  V.innerHTML = `${entete()}<button class="back" id="bk">‹ Tous les élèves</button>
  <div class="card"><h2 style="margin:0 0 4px">${esc(c.nom)}</h2>
   <div class="small mute">${esc(c.telephone)} · inscrit le ${jour(c.created_at)}${c.p.date_examen ? ' · examen le <b>' + jour(c.p.date_examen) + '</b>' : ''}</div>
   <div class="chips" style="margin-top:8px">${badges(c)}</div>
   <div class="kpis"><div class="kpi"><b>${c.p.pret != null ? c.p.pret + ' %' : '–'}</b><span>prêt</span></div>
    <div class="kpi"><b>${c.ex.length}</b><span>examens blancs</span></div>
    <div class="kpi"><b>${c.moy != null ? Math.round(c.moy * 40) + '/40' : '–'}</b><span>moyenne 3 derniers</span></div>
    <div class="kpi"><b>🔥 ${c.p.serie_jours || 0}</b><span>jours d'affilée</span></div></div>
   <div class="row"><a class="btn g" href="https://wa.me/${tel}" target="_blank" rel="noopener">WhatsApp</a><a class="btn s" href="tel:+${tel}">Appeler</a></div>
   ${gerant ? `<div class="mbar"><select id="mm" class="field"><option value="">Sans moniteur</option>${DATA.staff.map(s => `<option value="${s.id}" ${c.moniteur_id === s.id ? 'selected' : ''}>${esc(s.nom)}</option>`).join('')}</select>
    <button class="btn ${c.actif ? 'r' : 'g'}" id="act" style="width:auto;margin:0">${c.actif ? 'Désactiver' : 'Réactiver'}</button></div>` : ''}</div>
  <h2>Résultats</h2>
  <div class="card">${c.R.length ? c.R.map(r => `<button class="res" data-r="${r.id}"><span><b>${esc(r.titre)}</b><br><span class="small mute">${r.type === 'exam' ? 'Examen blanc' : 'Série d\'entraînement'} · ${jour(r.fait_le)} ${heure(r.fait_le)}</span></span>
    <span class="sc" style="color:${r.tot - r.ok <= 5 ? 'var(--ok)' : 'var(--ko)'}">${r.ok}/${r.tot} ›</span></button>`).join('') : '<div class="empty">Pas encore de résultat envoyé.</div>'}</div>`;
  lier();
  $('bk').onclick = liste;
  V.querySelectorAll('[data-r]').forEach(b => b.onclick = () => resultat(c, c.R.find(r => String(r.id) === b.dataset.r)));
  if ($('mm')) $('mm').onchange = async e => {
    const {error} = await Cloud.sb.from('profils').update({moniteur_id: e.target.value || null}).eq('id', c.id);
    if (error) return toast(Cloud.err(error));
    c.moniteur_id = e.target.value || null; toast('Moniteur modifié ✓');
  };
  if ($('act')) $('act').onclick = async () => {
    if (c.actif && !confirm('Désactiver ' + c.nom + ' ? Il ne pourra plus utiliser l\'application.')) return;
    const {error} = await Cloud.sb.from('profils').update({actif: !c.actif}).eq('id', c.id);
    if (error) return toast(Cloud.err(error));
    c.actif = !c.actif; eleve(id);
  };
  window.scrollTo(0, 0);
}
function resultat(c, r) {
  const A = window.ANNO || {};
  V.innerHTML = `${entete()}<button class="back" id="bk">‹ ${esc(c.nom)}</button>
  <div class="card"><b>${esc(r.titre)}</b> · ${jour(r.fait_le)} ${heure(r.fait_le)}
   <div class="score" style="font-size:2rem;font-weight:800;color:${r.tot - r.ok <= 5 ? 'var(--ok)' : 'var(--ko)'}">${r.ok} / ${r.tot}</div>
   <div class="small mute">${r.tot - r.ok <= 5 ? 'Admis (5 fautes maximum)' : (r.tot - r.ok) + ' fautes : pas encore le niveau'}</div></div>
  <h2>Diapos ratées (${r.fautes.length})</h2>
  ${r.fautes.length ? `<div class="fts">${r.fautes.map(i => { const d = SLD[i]; if (!d) return ''; const a = (A[d.s] || {})[i];
    return `<div><img src="${d.q.q}" alt="" loading="lazy"><p><b>Série ${d.s}</b> · réponse <b>${(d.q.k || '?').split('').join(' + ')}</b>${a && a.m ? '<br><span class="small mute">' + esc(a.m) + '</span>' : ''}</p></div>`; }).join('')}</div>`
    : '<div class="card empty">Aucune faute 👏</div>'}`;
  lier();
  $('bk').onclick = () => eleve(c.id);
  window.scrollTo(0, 0);
}

/* ---------------- Démarrage ---------------- */
(async () => {
  if (!Cloud.on) return login();
  try { const p = await Cloud.profil(); if (p && p.role !== 'candidat') return await entrer(p); } catch (e) { /* session expirée */ }
  login();
})();
