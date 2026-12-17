'use strict';
/* =====================================================================
   Liaison avec Supabase (comptes, résultats, progression).
   Sans configuration (config.js vide), l'application reste 100 % hors ligne.
   ===================================================================== */
const Cloud = (() => {
  const C = window.CFG || {};
  const on = !!(C.url && C.key && window.supabase);
  const sb = on ? window.supabase.createClient(C.url, C.key, {auth: {persistSession: true, autoRefreshToken: true, storageKey: 'cr-auth'}}) : null;

  // Le téléphone sert d'identifiant : 226 + 8 chiffres pour le Burkina
  function tel(t) {
    let d = String(t || '').replace(/\D/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    if (d.length === 8) d = '226' + d;
    return d;
  }
  const telOk = t => /^\d{10,15}$/.test(tel(t));
  const mail = t => tel(t) + '@tel.code-route.app';
  const pwd = p => 'cr#' + String(p).trim();       // un PIN de 4 chiffres suffit côté utilisateur

  const MSG = {
    ECOLE_INVALIDE: 'Code d\'auto-école inconnu ou école désactivée.',
    MONITEUR_INVALIDE: 'Ce moniteur n\'existe pas dans ton auto-école.',
    CODE_INVALIDE: 'Code moniteur ou gérant incorrect.',
    COMPTE_INACTIF: 'Ton compte ou ton auto-école est désactivé.',
  };
  function err(e) {
    const m = (e && (e.message || e.error_description)) || String(e || '');
    for (const k in MSG) if (m.includes(k)) return MSG[k];
    if (/already registered|already exists/i.test(m)) return 'Ce numéro a déjà un compte : utilise « J\'ai déjà un compte ».';
    if (/Invalid login credentials/i.test(m)) return 'Numéro ou code incorrect.';
    if (/Database error saving new user/i.test(m)) return 'Inscription refusée : vérifie le code de l\'auto-école et le moniteur.';
    if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Pas de connexion internet. Réessaie quand tu es connecté.';
    if (/rate limit|too many/i.test(m)) return 'Trop d\'essais. Patiente quelques minutes.';
    return 'Erreur : ' + m;
  }
  const chk = ({data, error}) => { if (error) throw error; return data; };

  async function ecole(code) { return chk(await sb.rpc('ecole_info', {p_code: code})); }
  async function verifierCode(ecoleCode, code) { return chk(await sb.rpc('verifier_code', {p_ecole: ecoleCode, p_code: code})); }

  async function inscrire({ecole, nom, telephone, code, moniteur_id, role = 'candidat', code_secret}) {
    const t = tel(telephone);
    const d = chk(await sb.auth.signUp({email: mail(t), password: pwd(code),
      options: {data: {ecole, nom, telephone: t, moniteur_id: moniteur_id || '', role, code_secret: code_secret || ''}}}));
    if (!d.session) { // l'option « Confirm email » est encore active dans Supabase
      chk(await sb.auth.signInWithPassword({email: mail(t), password: pwd(code)}));
    }
    return profil();
  }
  async function connecter(telephone, code) {
    chk(await sb.auth.signInWithPassword({email: mail(telephone), password: pwd(code)}));
    return profil();
  }
  async function deconnecter() { if (sb) await sb.auth.signOut({scope: 'local'}).catch(() => {}); }
  async function uid() { if (!sb) return null; const {data} = await sb.auth.getSession(); return data.session ? data.session.user.id : null; }

  async function profil() {
    const id = await uid(); if (!id) return null;
    const p = chk(await sb.from('profils').select('id, nom, telephone, role, actif, moniteur_id, ecole_id').eq('id', id).maybeSingle());
    if (!p) return null;
    const e = p.ecole_id ? chk(await sb.from('ecoles').select('code, nom, ville, actif').eq('id', p.ecole_id).maybeSingle()) : null;
    let m = null;
    if (p.moniteur_id) m = chk(await sb.from('profils').select('id, nom').eq('id', p.moniteur_id).maybeSingle());
    return Object.assign(p, {ecole: e, moniteur: m});
  }
  async function rejoindre(code, mid) {
    chk(await sb.rpc('rejoindre_ecole', {p_code: code, p_moniteur: mid || null}));
    return profil();
  }
  async function changerMoniteur(mid) {
    const id = await uid();
    chk(await sb.from('profils').update({moniteur_id: mid || null}).eq('id', id));
    return profil();
  }

  // Résultats en attente (file d'envoi gardée sur le téléphone)
  async function envoyer(liste) {
    if (!liste.length) return 0;
    const rows = liste.map(r => ({client_id: r.cid, type: r.type, titre: r.titre, ok: r.ok, tot: r.tot, fautes: r.fautes || [], fait_le: r.at}));
    chk(await sb.from('resultats').upsert(rows, {onConflict: 'candidat_id,client_id', ignoreDuplicates: true}));
    return rows.length;
  }
  async function sauver(data, resume) {
    const id = await uid(); if (!id) return;
    chk(await sb.from('progression').upsert(Object.assign({candidat_id: id, data, updated_at: new Date().toISOString()}, resume)));
  }
  async function charger() {
    const id = await uid(); if (!id) return null;
    const r = chk(await sb.from('progression').select('data, updated_at').eq('candidat_id', id).maybeSingle());
    return r && r.data && Object.keys(r.data).length ? r.data : null;
  }

  return {on, sb, tel, telOk, err, ecole, verifierCode, inscrire, connecter, deconnecter, uid, profil, rejoindre, changerMoniteur, envoyer, sauver, charger};
})();
