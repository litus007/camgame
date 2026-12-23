/* PopToy - mode online supervisat (Supabase).
   Les partides online les obre un adult amb la identitat habilitada per l'administracio.
   Els jugadors entren amb un codi i un nom, juguen al seu aparell i envien la puntuacio.
   La seguretat la posen les regles RLS i les funcions de supabase/setup.sql: el navegador
   nomes fa servir la clau anon publica i no pot tocar les taules directamente. */
import { ONLINE } from './online-config.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AUTH_KEY = 'poptoy.online.auth';
const TOKEN_KEY = 'poptoy.online.token';
const JOINED_KEY = 'poptoy.online.joined';

let hooks = { games: [], openGame: () => {}, toast: () => {}, sfx: null, isBlocked: () => false, profileName: () => '' };
let cfg = { url: '', anonKey: '' };
let auth = null;
let me = null;
let joined = null;      // { code, token, session }
let ownSessions = [];   // sessions created by this adult
let admins = [];        // adults list for admin panel
let adminOpen = false;
let view = '';          // '' | 'login' | 'signup'
let notice = null;      // { kind: 'err'|'ok', text }
let busy = false;
let draft = { email: '', code: '', nick: '', title: '', centre: '' };
let pollT = null, pollBusy = false, inited = false;

/* ---------- Configuracio i xarxa ---------- */
function configured() {
  return !!(cfg.url && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.url) && cfg.anonKey && cfg.anonKey.length >= 20);
}
function normalUrl(u) { return String(u || '').trim().replace(/\/+$/, ''); }

async function api(path, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const token = opts.token || (opts.auth === false ? cfg.anonKey : ((auth && auth.access_token) || cfg.anonKey));
    const res = await fetch(cfg.url + path, {
      method: opts.method || 'GET',
      headers: {
        apikey: cfg.anonKey,
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      body: opts.body != null ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: { message: 'network' } };
  } finally { clearTimeout(timer); }
}

function errText(r) {
  const d = r && r.data;
  const raw = String((d && (d.message || d.error_description || d.msg || d.error)) || '').trim();
  const map = {
    not_verified: 'El compte d\'adult encara no està habilitat per l\'administració.',
    not_logged: 'Has d\'entrar amb el teu compte d\'adult.',
    forbidden: 'No tens permís per fer això.',
    bad_code: 'El codi de sessió no existeix o ha caducat.',
    bad_nick: 'Escriu un nom d\'entre 2 i 16 caràcters.',
    bad_input: 'Revisa les dades i torna-ho a provar.',
    full: 'Aquesta sessió ja és plena.',
    mismatch: 'Aquesta puntuació no és del joc ni de la durada de la sessió.',
    not_joined: 'Has tornat a entrar a la sessió.',
    try_again: 'No s\'ha pogut crear la sessió. Torna-ho a provar.',
    network: 'No hi ha connexió amb el servidor. Comprova internet i torna-ho a provar.'
  };
  if (map[raw]) return map[raw];
  if (/invalid login credentials/i.test(raw)) return 'Correu o contrasenya incorrectes.';
  if (/email not confirmed/i.test(raw)) return 'El correu encara no està confirmat. Mira la safata d\'entrada.';
  if (/already registered|already been registered/i.test(raw)) return 'Ja existeix un compte amb aquest correu.';
  if (/password/i.test(raw) && /least|short|6/i.test(raw)) return 'La contrasenya ha de tenir com a mínim 6 caràcters.';
  if (/rate limit|too many/i.test(raw)) return 'Massa intents seguits. Espera un moment.';
  return 'No s\'ha pogut completar. Torna-ho a provar.';
}

async function rpc(name, args = {}, useAuth = true) {
  let r = await api('/rest/v1/rpc/' + name, { method: 'POST', body: args, auth: useAuth });
  if (r.status === 401 && useAuth && auth && auth.refresh_token) {
    await refreshAuth();
    r = await api('/rest/v1/rpc/' + name, { method: 'POST', body: args });
  }
  if (!r.ok) throw new Error(errText(r));
  return r.data;
}

/* ---------- Auth ---------- */
function loadAuth() {
  try {
    const a = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
    if (a && a.access_token) auth = a;
  } catch (e) { auth = null; }
}
function saveAuth(d) {
  if (!d || !d.access_token) return;
  auth = {
    access_token: d.access_token,
    refresh_token: d.refresh_token || '',
    expires_at: Date.now() + (Number(d.expires_in) || 3600) * 1000,
    email: d.user && d.user.email ? d.user.email : (auth && auth.email) || ''
  };
  try { localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); } catch (e) { /* ignore */ }
}
async function refreshAuth() {
  if (!auth || !auth.refresh_token) return false;
  const r = await api('/auth/v1/token?grant_type=refresh_token', {
    method: 'POST', body: { refresh_token: auth.refresh_token }, auth: false
  });
  if (!r.ok || !r.data || !r.data.access_token) { auth = null; me = null; try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* ignore */ } return false; }
  saveAuth(r.data);
  return true;
}
async function signIn(email, password) {
  const r = await api('/auth/v1/token?grant_type=password', {
    method: 'POST', body: { email: String(email || '').trim().toLowerCase(), password: String(password || '') }, auth: false
  });
  if (!r.ok) throw new Error(errText(r));
  saveAuth(r.data);
  await loadMe();
}
async function signUp(email, password, name, centre) {
  const r = await api('/auth/v1/signup', {
    method: 'POST',
    body: { email: String(email || '').trim().toLowerCase(), password: String(password || ''), data: { display_name: String(name || '').trim(), centre: String(centre || '').trim() } },
    auth: false
  });
  if (!r.ok) throw new Error(errText(r));
  if (r.data && r.data.access_token) {
    saveAuth(r.data);
    await loadMe();
    return 'created';
  }
  return 'confirm';
}
async function signOut() {
  const t = auth && auth.access_token;
  auth = null; me = null; ownSessions = []; admins = []; adminOpen = false;
  try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* ignore */ }
  if (t && configured()) api('/auth/v1/logout', { method: 'POST', token: t }).catch(() => {});
}
async function loadMe() {
  if (!configured()) { me = null; return; }
  if (auth && auth.expires_at && Date.now() > auth.expires_at - 30000) await refreshAuth();
  if (!auth) { me = null; return; }
  try {
    const data = await rpc('online_me', {});
    if (data && data.logged) me = data;
    else { me = null; auth = null; try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* ignore */ } }
  } catch (e) { me = null; }
}

/* ---------- Jugador ---------- */
function playerToken() {
  let t = '';
  try { t = localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { t = ''; }
  if (/^[A-Za-z0-9_-]{16,80}$/.test(t)) return t;
  const a = new Uint8Array(18);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
  else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
  t = 'p' + Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem(TOKEN_KEY, t); } catch (e) { /* ignore */ }
  return t;
}
function saveJoined() {
  try {
    if (joined) localStorage.setItem(JOINED_KEY, JSON.stringify(joined));
    else localStorage.removeItem(JOINED_KEY);
  } catch (e) { /* ignore */ }
}
function loadJoined() {
  try {
    const j = JSON.parse(localStorage.getItem(JOINED_KEY) || 'null');
    if (j && /^[A-Z0-9]{6}$/.test(j.code) && /^[A-Za-z0-9_-]{16,80}$/.test(j.token || '')) return j;
  } catch (e) { /* ignore */ }
  return null;
}
function gameTitle(id) {
  const g = (hooks.games || []).find((x) => x.id === id);
  return g ? (g.emoji + ' ' + g.title) : id;
}
function ordinal(n) {
  n = Number(n) || 0;
  const map = { 1: '1r', 2: '2n', 3: '3r', 4: '4t' };
  return map[n] || (n + 'è');
}
function boardHTML(board, ownId) {
  if (!Array.isArray(board) || !board.length) return '<li class="online-empty">Encara no hi ha cap jugador.</li>';
  const medals = ['🥇', '🥈', '🥉'];
  return board.map((r, i) => {
    const mine = r.mine || (ownId && r.player_id === ownId);
    return '<li class="rank-row online-row' + (mine ? ' online-me' : '') + (i === 0 && r.score > 0 ? ' top' : '') + '">' +
      '<span class="rank-pos">' + (medals[i] || (i + 1)) + '</span>' +
      '<span class="rank-name">' + esc(r.nickname) + (mine ? ' · tu' : '') + '</span>' +
      '<span class="rank-pts">' + Math.round(Number(r.score) || 0) + '</span></li>';
  }).join('');
}
function sessionLabel(s) {
  const kind = s.centre ? ' · ' + esc(s.centre) : '';
  const title = s.title ? '«' + esc(s.title) + '» · ' : '';
  return title + gameTitle(s.game_id) + ' · ' + s.duration + ' s · ' + esc(s.adult_name) + kind +
    (s.adult_verified ? ' <span class="online-tag ok">✅ Adult identificat</span>' : '');
}

/* ---------- Accions ---------- */
function flash(kind, text) { notice = { kind, text }; }

async function doLogin(email, password) {
  draft.email = String(email || '').trim();
  if (!draft.email || !password) { flash('err', 'Escriu el correu i la contrasenya.'); return; }
  await signIn(draft.email, password);
  notice = null; view = ''; draft.email = '';
  if (me && me.verified) await loadOwnSessions();
}
async function doSignUp(email, password, name, centre) {
  draft.email = String(email || '').trim();
  draft.centre = String(centre || '').trim();
  if (!draft.email || !password) { flash('err', 'Escriu el correu i la contrasenya.'); return; }
  if (String(password).length < 6) { flash('err', 'La contrasenya ha de tenir com a mínim 6 caràcters.'); return; }
  if (String(name || '').trim().length < 2) { flash('err', 'Escriu el teu nom (2 caràcters o més).'); return; }
  const res = await signUp(draft.email, password, name, centre);
  if (res === 'confirm') {
    flash('ok', 'Compte creat! Revisa el correu per confirmar-lo i després entra.');
    view = 'login';
  } else {
    notice = null; view = ''; draft.email = '';
    flash('ok', 'Compte creat. La identificació ha d\'estat habilitada per l\'administració.');
  }
}
async function doSaveProfile(name, centre) {
  const p = await rpc('adult_update_profile', { p_name: name, p_centre: centre });
  if (p && p.logged) me = p;
  flash('ok', 'Dades desades.');
}
async function loadOwnSessions() {
  if (!me || !me.verified) { ownSessions = []; return; }
  try { ownSessions = await rpc('adult_my_sessions', {}); } catch (e) { ownSessions = []; }
  if (!Array.isArray(ownSessions)) ownSessions = [];
}
async function createSession(title, gameId, duration, centre) {
  draft.title = String(title || '').trim();
  draft.centre = String(centre || '').trim();
  const s = await rpc('adult_create_session', { p_title: draft.title, p_game: gameId, p_duration: Number(duration), p_centre: draft.centre });
  draft.title = '';
  await loadOwnSessions();
  if (s && s.code) flash('ok', 'Sessió oberta amb el codi ' + s.code + '. Comparteix-lo amb els jugadors!');
}
async function closeSession(code) {
  await rpc('adult_close_session', { p_code: code });
  await loadOwnSessions();
  flash('ok', 'Sessió tancada.');
}
async function loadAdmins() {
  if (!me || !me.is_admin) { admins = []; return; }
  admins = await rpc('admin_list_adults', {});
  if (!Array.isArray(admins)) admins = [];
}
async function setVerified(id, verified) {
  await rpc('admin_set_verified', { p_user: id, p_verified: !!verified });
  await loadAdmins();
  flash('ok', verified ? 'Identificació habilitada.' : 'Identificació deshabilitada.');
}
async function doJoin(code, nick) {
  draft.code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  draft.nick = String(nick || '').trim().slice(0, 16);
  if (draft.code.length !== 6) { flash('err', 'El codi de sessió té 6 caràcters.'); return; }
  if (draft.nick.length < 2) { flash('err', 'Escriu un nom d\'entre 2 i 16 caràcters.'); return; }
  const session = await rpc('session_join', { p_code: draft.code, p_nick: draft.nick, p_token: playerToken() }, false);
  joined = { code: draft.code, token: playerToken(), session };
  saveJoined();
  notice = null; draft.code = ''; draft.nick = '';
  flash('ok', 'Ja ets dins de la sessió! Prem «Juga ara» quan estiguis a punt.');
}
function leaveSession() {
  joined = null; saveJoined();
  flash('ok', 'Has sortit de la sessió.');
}
function playSession() {
  if (!joined || !joined.session) return;
  if (hooks.isBlocked && hooks.isBlocked()) { flash('err', 'El mode TV necessita el mòbil connectat per jugar.'); return; }
  const s = joined.session;
  if (s.status !== 'open') { flash('err', 'Aquesta sessió ja està tancada.'); return; }
  hooks.openGame(s.game_id, Number(s.duration));
}

/* ---------- Puntuacions ---------- */
async function reportScore(gameId, secs, score) {
  if (!configured() || !joined || !joined.session) return;
  const s = joined.session;
  if (s.game_id !== gameId || Number(s.duration) !== Number(secs)) return;
  if (s.status !== 'open') return;
  try {
    const res = await rpc('session_submit_score', {
      p_code: joined.code, p_token: joined.token, p_game: gameId,
      p_duration: Number(secs), p_score: Math.max(0, Math.floor(Number(score) || 0))
    }, false);
    if (res && res.ok) {
      hooks.toast('🌐 Puntuació enviada a la sessió! Ets ' + ordinal(res.rank) + ' amb ' + res.best + ' punts.', 4200);
      refreshLive();
    }
  } catch (e) {
    hooks.toast('No s\'ha pogut enviar la puntuació: ' + e.message, 4800);
  }
}

/* ---------- Render ---------- */
function boardSkeleton(id) {
  return '<ol class="rank-list online-board" id="' + id + '"><li class="online-empty">Carregant…</li></ol>';
}
function joinSection() {
  if (!joined) {
    return '<div class="online-section"><h3>🎮 Entrar en una sessió</h3>' +
      '<p class="panel-note">Escriu el codi que et doni l\'adult supervisor i un nom.</p>' +
      '<form class="online-form" data-form="join" autocomplete="off">' +
      '<label class="field" for="on-code">Codi de sessió<input id="on-code" maxlength="6" autocapitalize="characters" spellcheck="false" placeholder="ABC123" value="' + esc(draft.code) + '"></label>' +
      '<label class="field" for="on-nick">El teu nom<input id="on-nick" maxlength="16" placeholder="Nom (2-16 caràcters)" value="' + esc(draft.nick) + '" autocomplete="off"></label>' +
      '<button class="btn primary" type="submit"' + (busy ? ' disabled' : '') + '>Entrar-hi</button>' +
      '</form></div>';
  }
  const s = joined.session || {};
  const closed = s.status !== 'open';
  return '<div class="online-section"><h3>🎮 La teva sessió</h3>' +
    '<div class="online-box">' +
    '<p class="online-meta" id="on-joined-meta">' + sessionLabel(s) + '</p>' +
    '<div class="online-actions">' +
    '<button class="btn primary" type="button" data-act="play"' + (closed ? ' disabled' : '') + '>▶ Juga ara</button>' +
    '<button class="btn" type="button" data-act="copy-code" data-code="' + esc(joined.code) + '">📋 Copiar codi ' + esc(joined.code) + '</button>' +
    '<button class="btn" type="button" data-act="leave">Sortir de la sessió</button>' +
    '</div>' +
    (closed ? '<p class="panel-note">Aquesta sessió ja està tancada. El marcador és definitiu.</p>' : '') +
    '<h4>Marcador de la sessió</h4>' +
    boardSkeleton('on-joined-board') +
    '</div></div>';
}
function adultSection() {
  if (!me) {
    if (view === 'login' || view === 'signup') {
      const isLogin = view === 'login';
      return '<div class="online-section"><h3>👩‍🏫 Adults</h3>' +
        '<div class="online-tabs">' +
        '<button class="rank-dur-btn' + (isLogin ? ' active' : '') + '" type="button" data-act="view-login">Entrar</button>' +
        '<button class="rank-dur-btn' + (!isLogin ? ' active' : '') + '" type="button" data-act="view-signup">Crear compte</button>' +
        '</div>' +
        '<form class="online-form" data-form="' + (isLogin ? 'login' : 'signup') + '" autocomplete="on">' +
        (isLogin ? '' :
          '<label class="field" for="on-name">Nom i cognoms<input id="on-name" maxlength="40" autocomplete="name" placeholder="El teu nom"></label>' +
          '<label class="field" for="on-centre">Casal o centre<input id="on-centre" maxlength="40" placeholder="Nom del casal" value="' + esc(draft.centre) + '"></label>') +
        '<label class="field" for="on-email">Correu<input id="on-email" type="email" maxlength="120" autocomplete="email" placeholder="nom@exemple.cat" value="' + esc(draft.email) + '"></label>' +
        '<label class="field" for="on-pass">Contrasenya<input id="on-pass" type="password" maxlength="100" autocomplete="' + (isLogin ? 'current-password' : 'new-password') + '" placeholder="Mínim 6 caràcters"></label>' +
        '<div class="online-actions"><button class="btn primary" type="submit"' + (busy ? ' disabled' : '') + '>' + (isLogin ? 'Entrar' : 'Crear compte') + '</button>' +
        '<button class="btn" type="button" data-act="view-none">Cancel·la</button></div>' +
        '</form></div>';
    }
    return '<div class="online-section"><h3>👩‍🏫 Adults</h3>' +
      '<p class="panel-note">Per obrir una sessió online cal un compte d\'adult i que l\'administració n\'habiliti la identificació.</p>' +
      '<div class="online-actions">' +
      '<button class="btn" type="button" data-act="view-login">Entrar</button>' +
      '<button class="btn" type="button" data-act="view-signup">Crear compte d\'adult</button>' +
      '</div></div>';
  }
  const status = me.verified
    ? '<span class="online-tag ok">✅ Identificació habilitada per l\'administració</span>'
    : '<span class="online-tag wait">⏳ Pendent d\'habilitació per l\'administració</span>';
  let html = '<div class="online-section"><h3>👩‍🏫 El teu compte d\'adult</h3>' +
    '<div class="online-box">' +
    '<p class="online-meta"><strong>' + esc(me.display_name) + '</strong> · ' + esc(me.email) + ' ' + status + '</p>' +
    (me.verified || me.is_admin ? '' : '<p class="panel-note">Un administrador ha d\'habilitar la teva identificació perquè puguis obrir sessions supervisades. Quan ho faci, torna a entrar o recarrega.</p>') +
    '<form class="online-form online-form-row" data-form="profile">' +
    '<label class="field" for="on-pname">Nom<input id="on-pname" maxlength="40" value="' + esc(me.display_name) + '"></label>' +
    '<label class="field" for="on-pcentre">Casal o centre<input id="on-pcentre" maxlength="40" value="' + esc(me.centre || '') + '"></label>' +
    '<button class="btn" type="submit"' + (busy ? ' disabled' : '') + '>Desa les dades</button>' +
    '<button class="btn" type="button" data-act="sign-out">Tancar sessió</button>' +
    '</form></div></div>';

  // Panel d'administració
  if (me.is_admin) {
    html += '<div class="online-section"><h3>🛡️ Administració</h3>' +
      '<p class="panel-note">Habilita o deshabilita la identificació dels adults perquè puguin obrir sessions supervisades.</p>' +
      '<div class="online-actions"><button class="btn" type="button" data-act="admin-toggle">' + (adminOpen ? 'Amagar adults' : 'Veure i gestionar adults') + '</button></div>';
    if (adminOpen) {
      if (!admins.length) html += '<p class="panel-note">Encara no hi ha cap compte registrat.</p>';
      else html += '<ol class="rank-list online-admins">' + admins.map((a) =>
        '<li class="rank-row online-row">' +
        '<span class="online-admin-info"><strong>' + esc(a.display_name) + '</strong>' + (a.role === 'admin' ? ' <span class="online-tag">admin</span>' : '') +
        '<small>' + esc(a.email) + (a.centre ? ' · ' + esc(a.centre) : '') + '</small></span>' +
        (a.verified
          ? '<span class="online-tag ok">Habilitat</span><button class="btn small" type="button" data-act="verify" data-id="' + esc(a.id) + '" data-v="0">Deshabilitar</button>'
          : '<span class="online-tag wait">Pendent</span><button class="btn small primary" type="button" data-act="verify" data-id="' + esc(a.id) + '" data-v="1">Habilitar identificació</button>') +
        '</li>').join('') + '</ol>';
    }
    html += '</div>';
  }

  if (me.verified || me.is_admin) {
    const games = (hooks.games || []).filter((g) => !g.duoOnly);
    html += '<div class="online-section"><h3>🟢 Obrir una sessió supervisada</h3>' +
      '<p class="panel-note">Els jugadors entren amb el codi i juguen aquest joc i aquesta durada. Les puntuacions surten aquí mateix.</p>' +
      '<form class="online-form online-form-row" data-form="session">' +
      '<label class="field" for="on-title">Títol (opcional)<input id="on-title" maxlength="60" placeholder="Ex.: Repte del dijous" value="' + esc(draft.title) + '"></label>' +
      '<label class="field" for="on-centre2">Casal o centre<input id="on-centre2" maxlength="40" value="' + esc(draft.centre || me.centre || '') + '"></label>' +
      '<label class="field" for="on-game">Joc<select id="on-game">' + games.map((g) => '<option value="' + esc(g.id) + '">' + esc(g.emoji + ' ' + g.title) + '</option>').join('') + '</select></label>' +
      '<label class="field" for="on-dur">Durada<select id="on-dur"><option value="30">30 s</option><option value="45" selected>45 s</option><option value="60">60 s</option></select></label>' +
      '<button class="btn primary" type="submit"' + (busy ? ' disabled' : '') + '>Obrir la sessió</button>' +
      '</form></div>';
    if (ownSessions.length) {
      html += '<div class="online-section"><h3>📋 Les teves sessions</h3>' + ownSessions.map((s) =>
        '<div class="online-box" id="on-sup-box-' + esc(s.code) + '">' +
        '<p class="online-meta"><strong class="online-code">' + esc(s.code) + '</strong> · ' + sessionLabel(s) + ' · ' +
        '<span id="on-sup-meta-' + esc(s.code) + '">' + (s.status === 'open' ? 'Oberta' : 'Tancada') + '</span></p>' +
        '<div class="online-actions">' +
        '<button class="btn" type="button" data-act="copy-code" data-code="' + esc(s.code) + '">📋 Copiar codi</button>' +
        (s.status === 'open' ? '<button class="btn" type="button" data-act="close-session" data-code="' + esc(s.code) + '">Tancar la sessió</button>' : '') +
        '</div>' +
        boardSkeleton('on-sup-board-' + esc(s.code)) +
        '</div>').join('') + '</div>';
    }
  }
  return html;
}

function joinDisabledNote() {
  return '<p class="online-warn">Per jugar online en mode TV, connecta primer el mòbil com a càmera.</p>';
}

function render() {
  const box = $('#online-body');
  if (!box) return;
  if (!configured()) {
    box.innerHTML = '<div class="online-section"><h3>🔒 Mode online no configurat</h3>' +
      '<p class="panel-lead">Aquesta còpia de PopToy encara no té el servidor online configurat. Quan l\'administració posi les dades de Supabase al fitxer <code>js/online-config.js</code>, el mode online s\'activarà sol.</p>' +
      '<p class="panel-note">Les partides locals segueixen funcionant exactament igual.</p></div>';
    return;
  }
  box.innerHTML =
    (notice ? '<p class="online-notice ' + (notice.kind === 'ok' ? 'ok' : 'err') + '" role="status">' + esc(notice.text) + '</p>' : '') +
    (hooks.isBlocked && hooks.isBlocked() ? joinDisabledNote() : '') +
    joinSection() + adultSection();
}

/* ---------- Actualitzacions en directe ---------- */
function updateJoinedLive(st) {
  if (!joined || !st) return;
  joined.session = Object.assign({}, joined.session, st);
  const meta = document.getElementById('on-joined-meta');
  if (meta) meta.innerHTML = sessionLabel(joined.session);
  const board = document.getElementById('on-joined-board');
  if (board) board.innerHTML = boardHTML(st.board, joined.session.player_id);
  const play = document.querySelector('#online-body [data-act="play"]');
  if (play) play.disabled = st.status !== 'open';
}
async function refreshLive() {
  if (!configured() || pollBusy) return;
  pollBusy = true;
  try {
    if (joined) {
      try {
        const st = await rpc('session_state', { p_code: joined.code, p_token: joined.token }, false);
        updateJoinedLive(st);
      } catch (e) {
        if (/codi de sessió|bad_code/i.test(e.message)) { joined = null; saveJoined(); if (stateScreenOnline()) render(); }
      }
    }
    if (me && (me.verified || me.is_admin) && ownSessions.length) {
      for (const s of ownSessions) {
        try {
          const st = await rpc('session_state', { p_code: s.code, p_token: null });
          const board = document.getElementById('on-sup-board-' + s.code);
          if (board) board.innerHTML = boardHTML(st.board, null);
          const meta = document.getElementById('on-sup-meta-' + s.code);
          if (meta) meta.textContent = (st.status === 'open' ? 'Oberta' : 'Tancada') + ' · ' + (Number(st.players) || 0) + ' jugadors';
        } catch (e) { /* sessio caducada: ignorem */ }
      }
    }
  } finally { pollBusy = false; }
}
function stateScreenOnline() {
  const sec = $('#screen-online');
  return !!(sec && sec.classList.contains('active'));
}
function startPoll() {
  stopPolling();
  pollT = setInterval(() => { if (!document.hidden && stateScreenOnline()) refreshLive(); }, 4000);
  refreshLive();
}
function stopPolling() {
  if (pollT) clearInterval(pollT);
  pollT = null;
}

/* ---------- Esdeveniments ---------- */
async function run(task) {
  if (busy) return;
  busy = true;
  try { await task(); }
  catch (e) { flash('err', e && e.message ? e.message : String(e)); }
  finally { busy = false; render(); }
}

function bind() {
  const box = $('#online-body');
  if (!box || box.dataset.bound) return;
  box.dataset.bound = '1';
  box.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const kind = form.dataset.form;
    if (kind === 'join') {
      run(() => doJoin($('#on-code').value, $('#on-nick').value));
    } else if (kind === 'login') {
      run(() => doLogin($('#on-email').value, $('#on-pass').value));
    } else if (kind === 'signup') {
      run(() => doSignUp($('#on-email').value, $('#on-pass').value, $('#on-name').value, $('#on-centre').value));
    } else if (kind === 'profile') {
      run(() => doSaveProfile($('#on-pname').value, $('#on-pcentre').value));
    } else if (kind === 'session') {
      run(() => createSession($('#on-title').value, $('#on-game').value, $('#on-dur').value, $('#on-centre2').value));
    }
  });
  box.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'view-login') { view = 'login'; notice = null; render(); }
    else if (act === 'view-signup') { view = 'signup'; notice = null; render(); }
    else if (act === 'view-none') { view = ''; notice = null; render(); }
    else if (act === 'sign-out') run(async () => { await signOut(); notice = null; flash('ok', 'Has tancat la sessió.'); });
    else if (act === 'join') return;
    else if (act === 'play') { playSession(); }
    else if (act === 'leave') run(async () => { leaveSession(); });
    else if (act === 'copy-code') {
      const code = el.dataset.code || '';
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(() => hooks.toast('Codi copiat: ' + code), () => hooks.toast('Copia el codi a mà: ' + code, 4000));
      else hooks.toast('Copia el codi a mà: ' + code, 4000);
    }
    else if (act === 'close-session') run(() => closeSession(el.dataset.code));
    else if (act === 'admin-toggle') run(async () => { adminOpen = !adminOpen; if (adminOpen) await loadAdmins(); });
    else if (act === 'verify') run(() => setVerified(el.dataset.id, el.dataset.v === '1'));
  });
}

/* ---------- API publica ---------- */
export const online = {
  init(options) {
    hooks = Object.assign(hooks, options || {});
    cfg = { url: normalUrl(ONLINE && ONLINE.url), anonKey: String((ONLINE && ONLINE.anonKey) || '').trim() };
    if (!inited) {
      loadAuth();
      joined = loadJoined();
      bind();
      inited = true;
    }
  },
  get configured() { return configured(); },
  async open() {
    notice = null; busy = false;
    if (!configured()) { render(); return; }
    await loadMe();
    if (me && me.verified) await loadOwnSessions();
    if (me && me.is_admin && adminOpen) { try { await loadAdmins(); } catch (e) { admins = []; } }
    if (joined) {
      try {
        const st = await rpc('session_state', { p_code: joined.code, p_token: joined.token }, false);
        updateJoinedLive(st);
      } catch (e) { joined = null; saveJoined(); }
    }
    render();
    startPoll();
  },
  stopPolling,
  reportScore
};
