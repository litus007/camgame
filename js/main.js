/* PopToy - aplicacio principal: menu, camera, modes (aqui / TV + mobil), 1 o 2 jugadors,
   bucle de joc, resultats, foto i musica. */
import { sfx, music } from './audio.js';
import { octopusSVG } from './octopus.js';
import { popArt } from './art.js';
import { Motion } from './motion.js';
import { Particles, clamp, rand, pick } from './util.js';
import { GAMES, PHASES } from './games/index.js';
import { TvLink, genCode } from './net.js';
import { gameDemoSVG, positionGuideSVG } from './illustrations.js';
import { profiles } from './profile.js';
import { online } from './online.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const video = $('#video');
const canvas = $('#overlay');
const ctx = canvas.getContext('2d');
const motion = new Motion(video);
const pParticles = [new Particles(), new Particles()];
const view = { w: 1, h: 1, dpr: 1 };

// Durades que es poden triar a la guia previa. Es recorden en aquest aparell.
const DURATIONS = [30, 45, 60];

const state = {
  mode: 'solo', players: 1, screen: 'menu',
  room: null, tv: null, tvStatus: 'idle', tvInfo: null, tvAltT: null,
  stream: null,
  gameDef: null, games: [], phase: 'idle', timer: 0, total: 45, elapsed: 0,
  scores: [0, 0], livesArr: [Infinity, Infinity], maxLivesArr: [0, 0],
  over: [false, false], objectives: ['', ''],
  last: 0, cdT: 0, cdLast: 99,
  paused: false,
  toastT: null, coachT: [null, null], duo: null,
  duoLayout: 'split', split: false, turns: false, turnIndex: 0, slot: [0]
};

/* Es tracta d'una TV o de l'app de Google TV? Un mobil mai no ho es, encara que
   l'app hi sigui instal·lada: el seu navegador sempre porta "Mobile" a l'agent. */
const isMobileUA = () => /Mobile|iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent)
  || (navigator.maxTouchPoints > 0 && innerWidth < 900);
const isTvDevice = () => {
  if (isMobileUA()) return false;
  return /PopToyTV/.test(navigator.userAgent)
    || /(Android TV|GoogleTV|Google TV|SmartTV|BRAVIA|AFT[A-Z])/i.test(navigator.userAgent)
    || location.hostname === 'appassets.androidplatform.net';
};

/* Dins de l'app de la TV no hi ha cap APK per descarregar (el joc ja hi és):
   el botó de descarrega no surt. L'app obre la pagina amb ?app=1. */
const IS_APP = new URLSearchParams(location.search).get('app') === '1';
if (IS_APP) { const a = $('#link-app'); if (a) a.remove(); }

/* ---------- Utilitats UI ---------- */
function showToast(msg, ms = 3200) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(state.toastT);
  state.toastT = setTimeout(() => el.classList.remove('show'), ms);
}
function setMascot(el, mood, text) {
  if (!el) return;
  el.dataset.mood = mood;
  setMascotArt(el, mood);
  const b = el.querySelector('.bubble');
  if (b && text != null) {
    b.textContent = text;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  }
}
function coachSay(index, text, mood = 'happy', ms = 2400) {
  const el = index === 1 ? $('#coach2') : $('#coach');
  setMascot(el, mood, text);
  clearTimeout(state.coachT[index]);
  if (ms > 0) state.coachT[index] = setTimeout(() => { if (el && el.dataset.mood !== 'happy') setMascot(el, 'happy'); }, ms);
}
function showScreen(name) {
  state.screen = name;
  if (name !== 'brief') stopBriefLoop();
  if (name !== 'results') clearConfetti();
  if (name !== 'online') online.stopPolling();
  if (name !== 'brief' && name !== 'results') hushVoice();
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
  const hideBg = name === 'game' || name === 'brief';
  $('#bg-bubbles').style.display = hideBg ? 'none' : '';
}
/* Rècords per joc i per durada: cada temps (30, 45 o 60 s) té el seu propi rècord.
   Els rècords antics (abans del canvi) eren de 45 s i es fan servir com a tals. */
function bestOf(id, secs = durSecs()) {
  try {
    let raw = localStorage.getItem('poptoy.best.' + id + '.' + secs);
    if (raw == null && secs === 45) raw = localStorage.getItem('poptoy.best.' + id);
    return Number(raw || 0);
  } catch (e) { return 0; }
}
const escHTML = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Confeti de festa als resultats ---------- */
const CONFETTI_COLORS = ['#ffd21f', '#ff6b5a', '#22d3c5', '#2f9bff', '#ff8ad8', '#8dff9e'];
let confettiT = null;
function clearConfetti() {
  clearTimeout(confettiT);
  const box = $('#confetti');
  if (box) box.innerHTML = '';
}
function launchConfetti(n = 46) {
  const box = $('#confetti');
  if (!box || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  clearConfetti();
  const frag = document.createDocumentFragment();
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.style.left = rand(2, 98).toFixed(1) + '%';
    s.style.background = pick(CONFETTI_COLORS);
    s.style.width = rand(7, 13).toFixed(0) + 'px';
    s.style.height = rand(10, 18).toFixed(0) + 'px';
    s.style.animationDelay = rand(0, 0.9).toFixed(2) + 's';
    s.style.animationDuration = rand(2.2, 3.8).toFixed(2) + 's';
    s.style.setProperty('--spin', rand(-360, 360).toFixed(0) + 'deg');
    frag.appendChild(s);
  }
  box.appendChild(frag);
  confettiT = setTimeout(clearConfetti, 5400);
}

/* ---------- Resum del dia (partides i punts d'avui) ---------- */
function todayKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function readSession() {
  try {
    const s = JSON.parse(localStorage.getItem('poptoy.session') || 'null');
    if (s && s.date === todayKey()) return { date: s.date, games: Number(s.games) || 0, points: Number(s.points) || 0 };
  } catch (e) { /* ignore */ }
  return { date: todayKey(), games: 0, points: 0 };
}
function addSession(pts) {
  const s = readSession();
  s.games += 1;
  s.points += Math.max(0, Math.round(pts || 0));
  try { localStorage.setItem('poptoy.session', JSON.stringify(s)); } catch (e) { /* ignore */ }
  return s;
}
function avatarHTML(photo) {
  return photo ? `<img src="${photo}" alt="">` : `<img class="pop-art" src="${popArt('avatar')}" alt="">`;
}
function mascotHTML(mood) {
  return `<img class="pop-art" src="${popArt(mood)}" alt="" draggable="false">`;
}
function setMascotArt(el, mood) {
  const box = el && el.querySelector('.mascot-art');
  if (!box) return;
  const src = popArt(mood);
  let img = box.querySelector('img');
  if (!img) {
    box.innerHTML = mascotHTML(mood);
    img = box.querySelector('img');
    // Recanvi: si falta el dibuix, es torna a l'en Pop dibuixat en SVG.
    img.addEventListener('error', () => { box.innerHTML = octopusSVG(); }, { once: true });
  } else if (img.getAttribute('src') !== src) img.setAttribute('src', src);
}
function setBest(id, v, secs = durSecs()) {
  try {
    localStorage.setItem('poptoy.best.' + id + '.' + secs, String(v));
    if (secs === 45) localStorage.setItem('poptoy.best.' + id, String(v));
  } catch (e) { /* ignore */ }
}

/* So: desbloqueja el context d'audio i arrenca la musica si toca. */
function wakeAudio() {
  sfx.unlock();
  music.sync();
}

/* ---------- Mascotes i decoracio ---------- */
$$('.mascot-art').forEach((el) => { setMascotArt(el.closest('.mascot'), (el.closest('.mascot') && el.closest('.mascot').dataset.mood) || 'happy'); });
(function deco() {
  const box = $('#bg-bubbles');
  for (let i = 0; i < 16; i++) {
    const b = document.createElement('span');
    const sz = rand(10, 46);
    b.style.left = rand(0, 100) + '%';
    b.style.width = b.style.height = sz.toFixed(0) + 'px';
    b.style.animationDuration = rand(10, 24).toFixed(1) + 's';
    b.style.animationDelay = (-rand(0, 22)).toFixed(1) + 's';
    box.appendChild(b);
  }
})();

/* ---------- Menu ---------- */
const POP_CHEERS = ['Aquest és molt divertit!', 'Prova\'l, que t\'agradarà!', 'Vinga, va! A fer punts!', 'Mira aquest, és dels meus preferits!', 'Endavant! Tu pots!'];
let popSayT = null, popSayLast = 0;
// En Pop anima el menú quan passes per sobre d'una targeta.
function popHover() {
  if (state.screen !== 'menu') return;
  const now = performance.now();
  if (now - popSayLast < 2600) return;
  popSayLast = now;
  const m = $('#menu-mascot');
  if (!m) return;
  setMascot(m, 'cheer', pick(POP_CHEERS));
  clearTimeout(popSayT);
  popSayT = setTimeout(() => {
    if (state.screen === 'menu') setMascot(m, 'happy', 'Quin joc tries? Mou-te molt!');
  }, 2400);
}
let menuOrder = [];
function buildMenu() {
  const grid = $('#menu-games');
  grid.innerHTML = '';
  menuOrder = [];
  const byId = new Map(GAMES.map((g) => [g.id, g]));
  const used = new Set();
  const addCard = (g) => {
    const i = menuOrder.length;
    menuOrder.push(g);
    const secs = durSecs();
    const best = bestOf(g.id, secs);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'game-card' + (g.duoOnly ? ' duo-card' : '');
    btn.style.setProperty('--accent', g.color);
    btn.style.setProperty('--i', String(i));
    const meta = g.duoOnly
      ? `<span>⏱ ${secs} s</span><span class="card-duo">👥 2J</span>`
      : `<span>⏱ ${secs} s</span><span class="card-best" title="Rècord amb ${secs} s">${best ? '🏆 ' + best + ' rècord' : '🆕 Sense rècord'}</span>`;
    btn.innerHTML = `<div class="card-icon">${g.emoji}</div><h3>${g.title}</h3><p>${g.tagline}</p>` +
      `<div class="card-meta">${meta}</div>` + (i < 9 ? `<kbd>${i + 1}</kbd>` : '');
    btn.addEventListener('click', () => { wakeAudio(); openBrief(g); });
    btn.addEventListener('pointerenter', popHover);
    btn.addEventListener('focus', popHover);
    grid.appendChild(btn);
  };
  // El menu es presenta en fases, de mes facil a mes dificil.
  for (const ph of PHASES) {
    if (ph.duoOnly && state.players !== 2) continue;
    const ids = ph.ids.filter((id) => byId.has(id) && !used.has(id));
    if (!ids.length) continue;
    const title = document.createElement('h3');
    title.className = 'fase-title';
    title.textContent = ph.title;
    grid.appendChild(title);
    for (const id of ids) { used.add(id); addCard(byId.get(id)); }
  }
  for (const g of GAMES) {
    if (used.has(g.id)) continue;
    if (g.duoOnly && state.players !== 2) continue;
    addCard(g);
  }
}

/* Els botons que fan de pestanya diuen tambe quin esta triat als lectors de pantalla. */
function setTabs(sel, isActive) {
  $$(sel).forEach((b) => {
    b.classList.toggle('active', isActive(b));
    b.setAttribute('aria-selected', isActive(b) ? 'true' : 'false');
  });
}

function updateModeUI() {
  setTabs('.mode-btn', (b) => b.dataset.mode === state.mode);
  const hint = $('#mode-hint');
  if (state.mode === 'solo') {
    hint.textContent = 'La càmera del dispositiu s\'activarà quan triïs un joc. Posa\'t davant la pantalla i mou-te!';
  } else {
    hint.textContent = state.tvStatus === 'live'
      ? `📱 Mòbil connectat! Sala ${state.room}. Tria un joc amb el comandament o el ratolí.`
      : 'Connecta el mòbil com a càmera per començar.';
  }
}

function updatePlayersUI() {
  const two = state.players === 2;
  setTabs('.player-btn', (b) => Number(b.dataset.players) === state.players);
  const layout = $('#duo-layout');
  if (layout) {
    layout.hidden = !two;
    setTabs('.layout-btn', (b) => b.dataset.layout === state.duoLayout);
  }
  const hint = $('#players-hint');
  if (hint) {
    hint.textContent = !two ? ''
      : state.duoLayout === 'turns'
        ? 'Per torns: primer juga J1 amb tota la pantalla i després J2. Canvieu de lloc entre els dos torns. Els jocs de duel sempre van a pantalla partida.'
        : 'Pantalla partida: J1 a l\'esquerra i J2 a la dreta, cada un a la seva meitat.';
  }
}

/* ---------- Puntuacions i vides ---------- */
function updateTimerBar(pct) {
  $('#hud-timer-fill').style.width = pct + '%';
  const bar = $('#hud-timer');
  if (bar) bar.setAttribute('aria-valuenow', String(Math.round(pct)));
}
function updateScores() {
  // Nomes toca el DOM si el numero ha canviat (els jocs poden sumar cada frame).
  const el1 = $('#hud-score');
  const v1 = String(Math.floor(state.scores[0]));
  if (el1 && el1.textContent !== v1) el1.textContent = v1;
  const el2 = $('#hud-score2');
  if (el2) {
    const v2 = String(Math.floor(state.scores[1]));
    if (el2.textContent !== v2) el2.textContent = v2;
  }
}
function renderLives(i) {
  const el = $(i === 1 ? '#hud-lives2' : '#hud-lives');
  if (!el) return;
  const max = state.maxLivesArr[i];
  if (max <= 0) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  let html = '';
  for (let k = 0; k < max; k++) html += `<span class="heart${k < state.livesArr[i] ? '' : ' off'}">♥</span>`;
  el.innerHTML = html;
}
function updateObjectives() {
  const el = $('#hud-objective');
  if (el) el.textContent = state.objectives[0] || '';
}

/* ---------- Camera local (mode sol) ---------- */
async function ensureLocalCamera() {
  if (state.stream) return true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showToast('Aquest navegador no permet la càmera. Posa\'t davant la pantalla amb el ratolí o el dit per jugar.');
    return false;
  }
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    video.srcObject = state.stream;
    video.play().catch(() => {});
    syncPreview();
    return true;
  } catch (err) {
    console.warn('[PopToy] camera', err);
    showToast('No s\'ha pogut obrir la càmera. Pots jugar igualment movent el ratolí o el dit per la pantalla.', 4500);
    return false;
  }
}
function stopLocalCamera() {
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
  video.srcObject = null;
  motion.reset();
}

/* ---------- Mode TV + mobil ---------- */
// La web tambe es pot publicar en un allotjament estatic (Vercel, GitHub Pages).
// Alla no hi ha el servidor de senyals, aixi que el mode TV no pot funcionar.
let localServerOk = null;
async function hasLocalServer() {
  if (localServerOk !== null) return localServerOk;
  try {
    const r = await fetch('/api/info', { cache: 'no-store' });
    localServerOk = r.ok;
  } catch (e) { localServerOk = false; }
  return localServerOk;
}
async function switchToTv() {
  if (state.mode === 'tv') return;
  if (location.hostname === 'appassets.androidplatform.net') {
    showToast('Des de l\'app de la TV: prem la tecla MENU del comandament i escriu l\'adreca del servidor de casa per jugar amb el mòbil.', 6000);
    return;
  }
  if (!(await hasLocalServer())) {
    showToast('En aquesta web el mode TV no pot connectar el mòbil. Per jugar amb la TV, descarrega l\'app o engega el servidor de casa.', 6500);
    return;
  }
  stopLocalCamera();
  state.mode = 'tv';
  updateModeUI();
  const room = genCode();
  state.room = room;
  $('#tv-code').textContent = room;
  $('#tv-status').textContent = 'Esperant el mòbil…';
  $('#tv-status').dataset.state = 'waiting';
  showScreen('tv');
  await setupTvLink(room);
}
function switchToSolo() {
  if (state.mode === 'solo') return;
  closeTv();
  state.mode = 'solo';
  updateModeUI();
  showScreen('menu');
}
function closeTv() {
  if (state.tv) { state.tv.close(); state.tv = null; }
  state.tvStatus = 'idle';
  state.room = null;
  clearTimeout(state.tvAltT);
  showTvAlt(false);
  video.srcObject = null;
  motion.reset();
  $('#tv-overlay').hidden = true;
}
async function setupTvLink(room) {
  let info = { ips: [], port: location.port, proto: location.protocol.replace(':', '') };
  try {
    const r = await fetch('/api/info', { cache: 'no-store' });
    if (r.ok) info = await r.json();
  } catch (e) { /* ignore */ }
  state.tvInfo = info;
  const host = (info.ips && info.ips[0]) || location.hostname;
  const url = `${info.proto}://${host}:${info.port}/camera.html?room=${room}`;
  const codeEl = $('#tv-url');
  codeEl.textContent = url;
  codeEl.dataset.url = url;
  const qrBox = $('#tv-qr');
  qrBox.innerHTML = '';
  try {
    if (typeof qrcode === 'function') {
      const qr = qrcode(0, 'M');
      qr.addData(url); qr.make();
      qrBox.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    }
  } catch (e) { console.warn('[PopToy] QR', e); }

  if (state.tv) state.tv.close();
  state.tvStatus = 'waiting';
  const link = new TvLink({ onStatus: onTvStatus, onStream: onTvStream });
  state.tv = link;
  link.open(room);
  tvAltCountdown();
}
function showTvAlt(on) { const el = $('#tv-alt'); if (el) el.hidden = !on; }
// La TV nomes ensenya l'adreca si passen 3 minuts sense cap mobil connectat.
function tvAltCountdown() {
  clearTimeout(state.tvAltT);
  showTvAlt(false);
  state.tvAltT = setTimeout(() => {
    if (state.mode === 'tv' && state.tvStatus !== 'live') showTvAlt(true);
  }, 180000);
}
function onTvStream(stream) {
  if (stream) {
    video.srcObject = stream;
    // Menys cua de reproduccio al reproductor de la TV.
    try { video.playoutDelayHint = 0; } catch (e) { /* ignore */ }
    try { video.latencyHint = 0; } catch (e) { /* ignore */ }
    video.play().catch(() => {});
    motion.reset();
    syncPreview();
  } else {
    video.srcObject = null;
    syncPreview();
  }
}
function onTvStatus(status) {
  const prev = state.tvStatus;
  state.tvStatus = status;
  const st = $('#tv-status');
  if (st) {
    st.textContent = status === 'live' ? '✅ Mòbil connectat!' : status === 'connecting' ? 'Conectant amb el mòbil…' : 'Esperant el mòbil…';
    st.dataset.state = status;
  }
  $('#tv-overlay').hidden = !(state.mode === 'tv' && status !== 'live' && state.screen === 'game');
  if (status === 'live') {
    clearTimeout(state.tvAltT);
    showTvAlt(false);
  } else if (state.mode === 'tv') {
    tvAltCountdown();
  }
  if (status === 'live' && prev !== 'live') {
    motion.reset();
    updateModeUI();
    if (state.screen === 'tv') {
      showToast('Mòbil connectat! Tria un joc.');
      setTimeout(() => {
        if (state.tvStatus === 'live' && state.mode === 'tv' && state.screen === 'tv') {
          showScreen('menu'); buildMenu(); updateModeUI();
          const first = $('.game-card'); if (first) first.focus();
        }
      }, 700);
    }
  }
  if (status !== 'live' && prev === 'live') {
    updateModeUI();
    if (state.screen === 'menu' || state.screen === 'brief') {
      stopBriefLoop();
      showScreen('tv');
      showToast('S\'ha desconnectat el mòbil. Torna a obrir la càmera al mòbil.');
    }
  }
}

/* ---------- Camera a la cantonada (jocs que tapen la imatge) ---------- */
// Aquests jocs pinten un fons opac: sense aquesta vista petita es juga a cegues.
const CAM_SELF_GAMES = new Set(['scrub', 'fish', 'rhythm', 'sequence', 'soccer', 'statue', 'tug', 'duel-rope', 'duel-ball']);
function drawSelfView(x, y, w, h) {
  if (!video.srcObject || video.readyState < 2 || !video.videoWidth) return;
  const r = Math.min(w, h) * 0.14;
  ctx.save();
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  ctx.clip();
  const va = video.videoWidth / video.videoHeight;
  let dw, dh;
  if (w / h > va) { dw = w; dh = w / va; } else { dh = h; dw = h * va; }
  const dx = (w - dw) / 2, dy = (h - dh) / 2;
  ctx.globalAlpha = 0.92;
  ctx.translate(x + w, y);
  ctx.scale(-1, 1);
  ctx.drawImage(video, dx, dy, dw, dh);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(255,210,31,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  ctx.stroke();
  ctx.restore();
}

/* ---------- Mida del canvas ---------- */
// Si els fotogrames van lents, es baixa la resolució del canvas (qualitat adaptativa).
let renderScale = 1, perfAcc = 0, perfFrames = 0, perfGood = 0;
function resize() {
  const w = innerWidth, h = innerHeight;
  // 1.5 es prou nítid i estalvia molta feina de dibuix al mòbil i a la TV.
  const dpr = Math.max(0.5, Math.min(1.5, window.devicePixelRatio || 1) * renderScale);
  view.w = w; view.h = h; view.dpr = dpr;
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  motion.setViewport(w, h);
}
window.addEventListener('resize', resize);
resize();

/* ---------- API per als jocs (un joc per jugador) ---------- */
function makeLocalMotion(offX, halfW) {
  const left = offX <= 0.5;
  return {
    sample(x, y, r, useNow) { return motion.sample(x + offX, y, r, useNow); },
    centroid() {
      const c = motion.centroid();
      if (!c || c.x < offX || c.x > offX + halfW) return null;
      return { x: c.x - offX, y: c.y, weight: c.weight };
    },
    forEachActiveNow(min, cb) {
      motion.forEachActiveNow(min, (sx, sy, v) => {
        const lx = sx - offX;
        if (lx >= 0 && lx <= halfW) cb(lx, sy, v);
      });
    },
    get energy() { return left ? motion.energyL : motion.energyR; },
    get energyFast() { return left ? motion.energyFastL : motion.energyFastR; },
    get energySmooth() { return left ? motion.energySmoothL : motion.energySmoothR; }
  };
}
function makeApi(index, offX, halfW) {
  const two = state.split;
  const motionProxy = two ? makeLocalMotion(offX, halfW) : motion;
  return {
    player: index,
    duo: state.duo || {},
    motion: motionProxy,
    particles: pParticles[index],
    sfx,
    get W() { return two ? halfW : view.w; },
    get H() { return view.h; },
    say(text, mood = 'happy', ms = 2400) { coachSay(state.turns ? 0 : index, text, mood, ms); },
    addScore(n) { state.scores[index] += n; updateScores(); },
    addScoreTo(i, n) { if (i === 0 || i === 1) { state.scores[i] += n; updateScores(); } },
    setLives(n) {
      state.livesArr[index] = n;
      if (n > state.maxLivesArr[index]) state.maxLivesArr[index] = n;
      renderLives(index);
    },
    setObjective(text) { state.objectives[index] = text; updateObjectives(); },
    finish() { playerFinished(index); }
  };
}

/* ---------- Bucle de joc ---------- */
function setCountdown(text, cls) {
  const el = $('#countdown');
  el.textContent = text;
  el.className = 'countdown ' + (cls || '');
  void el.offsetWidth;
}
function playerFinished(index) {
  state.over[index] = true;
  if (state.turns && state.phase === 'playing') {
    if (state.turnIndex === 0) endTurn(); else finishGame();
    return;
  }
  if (state.over.slice(0, state.games.length).every(Boolean)) finishGame();
}

// En mode per torns, l'index del joc i el del jugador no sempre coincideixen.
function slotOf(i) { return state.slot[i] == null ? i : state.slot[i]; }

function frame(ts) {
  requestAnimationFrame(frame);
  // Amb la pestanya o l'app en segon pla no es calcula res.
  if (document.hidden) { state.last = ts; return; }
  if (state.paused) { state.last = ts; return; }
  if (state.screen !== 'game' || state.games.length === 0) { state.last = ts; return; }
  const dt = clamp((ts - state.last) / 1000, 0, 0.05);
  state.last = ts;
  const paused = state.mode === 'tv' && state.tvStatus !== 'live';
  if (!paused) {
    motion.update(dt);
    if (state.phase === 'countdown') {
      state.cdT -= dt;
      const n = Math.ceil(state.cdT);
      if (n !== state.cdLast && n >= 1 && n <= 3) { state.cdLast = n; setCountdown(String(n), 'num'); sfx.beep(); }
      if (state.cdT <= 0) {
        state.phase = 'playing';
        setCountdown('Ja!', 'go');
        sfx.go();
        motion.reset();
        setTimeout(() => {
          if (state.phase === 'playing') { const c = $('#countdown'); c.className = 'countdown hidden'; c.textContent = ''; }
        }, 600);
      }
    } else if (state.phase === 'playing') {
      state.elapsed += dt;
      state.timer -= dt;
      for (let i = 0; i < state.games.length; i++) {
        if (state.phase !== 'playing') break;
        const s = slotOf(i);
        if (state.over[s]) continue;
        try { state.games[i].update(dt); } catch (e) { console.error(e); state.over[s] = true; }
        pParticles[s].update(dt);
      }
      if (state.phase === 'playing') {
        if (state.slot.every((s) => state.over[s])) runEnded();
        else if (state.timer <= 0) runEnded();
        else updateTimerBar(clamp(state.timer / (state.total || state.gameDef.duration), 0, 1) * 100);
      }
    }
  }

  // Qualitat adaptativa: mirem els fotogrames per segon durant el joc.
  if (state.phase === 'playing') {
    perfAcc += dt; perfFrames++;
    if (perfAcc >= 1.5) {
      const fps = perfFrames / perfAcc;
      perfAcc = 0; perfFrames = 0;
      if (fps < 38 && renderScale > 0.66) { renderScale = 0.65; perfGood = 0; resize(); }
      else if (fps < 48 && renderScale > 0.8) { renderScale = 0.8; perfGood = 0; resize(); }
      else if (fps > 55 && renderScale < 1) {
        perfGood++;
        if (perfGood >= 4) { renderScale = 1; perfGood = 0; resize(); }
      } else perfGood = 0;
    }
  } else { perfAcc = 0; perfFrames = 0; perfGood = 0; }

  // Dibuix
  ctx.clearRect(0, 0, view.w, view.h);
  const n = state.games.length;
  const two = n === 2;
  const halfW = view.w / 2;
  const selfW = two ? Math.min(halfW * 0.2, 132) : Math.min(view.w * 0.16, 150);
  const selfH = selfW * 0.62;
  for (let i = 0; i < n; i++) {
    const offX = two ? i * halfW : 0;
    const gw = two ? halfW : view.w;
    ctx.save();
    if (two) {
      ctx.beginPath(); ctx.rect(offX, 0, halfW, view.h); ctx.clip();
      ctx.translate(offX, 0);
    }
    try { state.games[i].draw(ctx, gw, view.h); } catch (e) { /* ignore */ }
    pParticles[slotOf(i)].draw(ctx);
    if (CAM_SELF_GAMES.has(state.gameDef && state.gameDef.id)) {
      drawSelfView(gw / 2 - selfW / 2, view.h - selfH - 12, selfW, selfH);
    }
    ctx.restore();
  }
  if (two) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 12]);
    ctx.beginPath(); ctx.moveTo(halfW, 0); ctx.lineTo(halfW, view.h); ctx.stroke();
    ctx.restore();
  }
}
requestAnimationFrame(frame);

/* ---------- Inici i fi de joc ---------- */
const LOADING_LINES = {
  scrub: 'Preparant el drap i el vidre…',
  bubbles: 'Inflant les bombolles…',
  ball: 'Donant corda a la pilota…',
  defend: 'Vigilant la perla màgica…',
  statue: 'Congelant el gel…',
  mirror: 'Girant el mirall màgic…',
  soccer: 'Pintant les línies del camp…',
  fish: 'Omplint l\'aigua de bombolles…',
  rhythm: 'Afinant el ritme d\'en Pop…',
  sequence: 'Preparant les bombolles de memòria…',
  tug: 'Tibant la corda…',
  'duel-bubbles': 'Inflant les bombolles del duel…'
};

/* ---------- Per torns: un jugador darrere l'altre a pantalla completa ---------- */
function updateTurnHud() {
  const hud = $('#hud');
  if (hud) hud.classList.toggle('turns', state.turns);
  $$('.hud-side').forEach((el) => el.classList.remove('is-turn'));
  if (!state.turns) return;
  const side = $(state.turnIndex === 0 ? '.hud-p1' : '.hud-p2');
  if (side) side.classList.add('is-turn');
}
function hideTurnCard() { const c = $('#turn-card'); if (c) c.hidden = true; }
/* ---------- Pausa ---------- */
function pauseCardOpen() { const c = $('#pause-card'); return !!(c && !c.hidden); }
function hidePauseCard() { const c = $('#pause-card'); if (c) c.hidden = true; state.paused = false; }
function pauseGame() {
  if (state.screen !== 'game' || state.paused) return;
  if (state.phase !== 'playing' && state.phase !== 'countdown') return;
  state.paused = true;
  const card = $('#pause-card'); if (card) card.hidden = false;
  const info = $('#pause-info');
  if (info) info.textContent = state.phase === 'countdown' ? 'El compte enrere està aturat.' : 'El temps està aturat. Quan vulguis, continua.';
  sfx.click();
  setTimeout(() => { const b = $('#btn-pause-go'); if (b && state.paused) b.focus({ preventScroll: true }); }, 40);
}
function resumeGame() {
  if (!state.paused) return;
  state.paused = false;
  const card = $('#pause-card'); if (card) card.hidden = true;
  state.last = performance.now();
  motion.reset();
  if (state.phase === 'countdown') state.cdLast = 99;
}
function showTurnCard(pts) {
  const card = $('#turn-card');
  if (!card) { beginTurn(state.gameDef, 1); return; }
  const name = duoLabel(1);
  $('#turn-title').textContent = '✅ Torn 1 acabat!';
  $('#turn-score').innerHTML = '<strong>' + escHTML(duoLabel(0)) + '</strong>: ' + pts + ' punts';
  $('#turn-next').textContent = 'Ara juga ' + name + '. Canvieu de lloc i prem el botó quan estigui a punt.';
  $('#btn-turn-go').textContent = '▶ Comença el torn de ' + name;
  card.hidden = false;
  sfx.good();
  setTimeout(() => { const b = $('#btn-turn-go'); if (b && !card.hidden) b.focus({ preventScroll: true }); }, 60);
}

function beginTurn(def, idx) {
  const name = duoLabel(idx);
  hideTurnCard();
  hidePauseCard();
  state.turnIndex = idx;
  state.games = [];
  state.slot = [idx];
  state.over = [false, false];
  state.livesArr = [Infinity, Infinity]; state.maxLivesArr = [0, 0];
  state.objectives = ['', ''];
  state.total = durSecs();
  state.timer = state.total; state.elapsed = 0;
  state.phase = 'countdown'; state.cdT = 3.2; state.cdLast = 99;
  $('#hud-score').textContent = String(Math.floor(state.scores[0]));
  $('#hud-score2').textContent = String(Math.floor(state.scores[1]));
  $('#hud-lives').hidden = true; $('#hud-lives').innerHTML = '';
  $('#hud-lives2').hidden = true; $('#hud-lives2').innerHTML = '';
  $('#hud-objective').textContent = '';
  $('#hud-timer-fill').style.width = '100%';
  $('#countdown').className = 'countdown hidden';
  pParticles.forEach((p) => p.clear());
  updateTurnHud();
  try {
    state.games.push(def.create(makeApi(idx, 0, view.w)));
  } catch (e) {
    console.error(e);
    state.games = [];
    state.turns = false;
    state.split = state.players === 2;
    showToast('No s\'ha pogut iniciar el joc.');
    showScreen('menu');
    return;
  }
  motion.reset();
  coachSay(0, idx === 0
    ? 'Torn de ' + name + '! ' + def.howto
    : 'Ara el torn de ' + name + '! Endavant! ' + def.howto, 'happy', 5200);
  state.last = performance.now();
}

function endTurn() {
  if (state.phase !== 'playing') return;
  state.phase = 'turn';
  state.games = [];
  $('#countdown').className = 'countdown hidden';
  pParticles.forEach((p) => p.clear());
  if (state.turnIndex === 0) showTurnCard(Math.max(0, Math.floor(state.scores[0])));
  else finishGame();
}

// Fi de la ronda: al primer torn es passa el relleu, al segon es comparen els punts.
function runEnded() {
  if (state.turns && state.phase === 'playing' && state.turnIndex === 0) endTurn();
  else finishGame();
}

async function startGame(def) {
  if (state.mode === 'tv' && state.tvStatus !== 'live') {
    showScreen('tv'); updateModeUI();
    return;
  }
  if (def.duoOnly && state.players !== 2) { showToast('Aquest joc és només per a dos jugadors.'); return; }
  stopBriefLoop();
  wakeAudio();
  sfx.ready();
  const two = state.players === 2;
  // Els jocs de duel necessiten els dos jugadors alhora: sempre a pantalla partida.
  const turns = two && state.duoLayout === 'turns' && !def.duoOnly;
  await withLoading(LOADING_LINES[def.id] || 'Preparant el joc…', 650, async () => {
    if (state.mode === 'solo') await ensureLocalCamera();
  });
  pParticles.forEach((p) => p.clear());
  state.gameDef = def; state.games = [];
  state.turns = turns;
  state.split = two && !turns;
  state.turnIndex = 0;
  state.slot = two && !turns ? [0, 1] : [0];
  state.duo = two ? { pull: [0, 0] } : null;
  state.total = durSecs();
  state.scores = [0, 0]; state.timer = state.total; state.elapsed = 0;
  state.over = [false, false];
  state.livesArr = [Infinity, Infinity]; state.maxLivesArr = [0, 0];
  state.objectives = ['', ''];

  loadDuoPicks();
  $('#hud-score-label').textContent = two ? duoLabel(0) : 'Punts';
  const label2 = $('#hud-score-label2');
  if (label2) label2.textContent = duoLabel(1);
  $('#hud-p2').hidden = !two;
  $('#hud-lives').hidden = true; $('#hud-lives').innerHTML = '';
  $('#hud-lives2').hidden = true; $('#hud-lives2').innerHTML = '';
  $('#hud-objective').textContent = '';
  $('#hud-timer-fill').style.width = '100%';
  $('#countdown').className = 'countdown hidden';
  $('#tv-overlay').hidden = !(state.mode === 'tv' && state.tvStatus !== 'live');
  $('#coach2').hidden = !(two && !turns);
  setMascot($('#coach'), 'happy', '');
  setMascot($('#coach2'), 'happy', '');
  hideTurnCard();
  hidePauseCard();
  showScreen('game');
  motion.attach(video);
  motion.reset();
  motion.setSensitivity(settings.sens);

  if (turns) {
    beginTurn(def, 0);
    return;
  }
  $('#hud-score').textContent = '0';
  $('#hud-score2').textContent = '0';
  updateTurnHud();
  try {
    if (two) {
      const halfW = view.w / 2;
      state.games.push(def.create(makeApi(0, 0, halfW)));
      state.games.push(def.create(makeApi(1, halfW, halfW)));
    } else {
      state.games.push(def.create(makeApi(0, 0, view.w)));
    }
  } catch (e) {
    console.error(e);
    state.games = [];
    showToast('No s\'ha pogut iniciar el joc.');
    showScreen('menu');
    return;
  }
  state.phase = 'countdown';
  state.cdT = 3.2; state.cdLast = 99;
  coachSay(0, def.howto, 'happy', 5200);
  if (two) coachSay(1, 'Jugador 2, preparat! Es juga a la meitat dreta de la pantalla.', 'cheer', 3600);
  state.last = performance.now();
}

function finishGame() {
  if (state.phase === 'over') return;
  state.phase = 'over';
  $('#countdown').className = 'countdown hidden';
  const def = state.gameDef;
  const turns = state.turns;
  const two = state.players === 2;
  const scores = [Math.floor(state.scores[0]), Math.floor(state.scores[1])].map((s) => Math.max(0, s));
  const starsOf = (sc) => def.stars.reduce((n, th) => n + (sc >= th ? 1 : 0), 0);
  const starsEl = $('#results-stars');
  const scoreBig = $('.score-big');
  const bestEl = $('#results-best');
  const duoEl = $('#results-duo');
  const secs = Math.round(state.total) || durSecs();
  let dailyNow = false;

  if (two) {
    const s1 = scores[0], s2 = scores[1];
    const st = (k) => '★'.repeat(k) + '<span class="dim">' + '★'.repeat(3 - k) + '</span>';
    const p1 = profileById(duoPick[0]);
    const p2 = profileById(duoPick[1]);
    const rec1 = p1 ? profiles.addScore(p1.id, def.id, s1, secs) : false;
    const rec2 = p2 ? profiles.addScore(p2.id, def.id, s2, secs) : false;
    starsEl.hidden = true; scoreBig.hidden = true; bestEl.hidden = true;
    const recElDuo = $('#results-records'); if (recElDuo) recElDuo.hidden = true;
    duoEl.hidden = false;
    const profEl2 = $('#results-profile');
    if (profEl2) { profEl2.hidden = true; profEl2.innerHTML = ''; }
    const card = (i, s, rec) => {
      const p = i === 0 ? p1 : p2;
      const name = p ? p.name : 'Jugador ' + (i + 1);
      const side = turns ? 'torn ' + (i + 1) : (i === 0 ? 'ESQUERRA' : 'DRETA');
      return `<div class="duo-card p${i + 1}">` +
        (p ? `<div class="duo-avatar">${avatarHTML(p.photo)}</div>` : '') +
        `<div class="duo-name">${escHTML(name)} · ${side}</div>` +
        `<div class="duo-score">${s}</div><div class="duo-stars">${st(starsOf(s))}</div>` +
        (rec ? '<div class="duo-record">🎉 Nou rècord personal!</div>' : '') +
        '</div>';
    };
    duoEl.innerHTML = card(0, s1, rec1) + card(1, s2, rec2);
    const winner = s1 === s2 ? 0 : (s1 > s2 ? 1 : 2);
    const wname = winner === 1 ? (p1 ? p1.name : 'el Jugador 1') : (p2 ? p2.name : 'el Jugador 2');
    $('#results-title').textContent = winner === 0 ? '🤝 Empat!' : '🏆 Guanya ' + wname + '!';
    setMascot($('#results-mascot'), 'cheer', winner === 0
      ? pick(['Quin duel! Heu empatat!', 'Igualats! Això sí que és un partit!'])
      : pick(['Quin partidàs! Enhorabona al guanyador!', 'Mare meva, quin nivell! Bona feina als dos!', 'Això ha estat una final de campionat!']));
    sayText($('#results-title').textContent + '. ' + s1 + ' a ' + s2 + '.');
    sfx.cheer();
    launchConfetti(56);
  } else {
    const score = scores[0];
    const stars = starsOf(score);
    const prevBest = bestOf(def.id, secs);
    const isBest = score > prevBest;
    if (isBest) setBest(def.id, score, secs);
    // Tots els rècords del joc, amb la durada d'aquesta partida destacada.
    const recEl = $('#results-records');
    if (recEl) {
      recEl.hidden = false;
      recEl.innerHTML = 'Rècords per durada: ' + DURATIONS.map((d) => {
        const b = bestOf(def.id, d);
        return `<span${d === secs ? ' class="on"' : ''}>${d} s: ${b > 0 ? b : '—'}</span>`;
      }).join(' · ');
    }
    const prof = profiles.active();
    const rec = prof ? profiles.addScore(prof.id, def.id, score, secs) : false;
    const profEl = $('#results-profile');
    if (profEl) {
      profEl.hidden = !prof;
      profEl.innerHTML = prof
        ? avatarHTML(prof.photo) + '<span>' + escHTML(prof.name) + (rec ? ' · 🎉 nou rècord personal!' : '') + '</span>'
        : '';
    }
    refreshProfileUI();
    starsEl.hidden = false; scoreBig.hidden = false; bestEl.hidden = false;
    duoEl.hidden = true; duoEl.innerHTML = '';
    $('#results-title').textContent = ['Ho has intentat!', 'Bona feina!', 'Molt bé!', 'Espectacular!'][stars];
    $('#results-score').textContent = String(score);
    starsEl.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const s = document.createElement('span');
      s.className = 'star' + (i < stars ? ' on' : '');
      s.textContent = '★';
      s.style.animationDelay = (0.15 + i * 0.2) + 's';
      starsEl.appendChild(s);
    }
    const bestNow = Math.max(prevBest, score);
    bestEl.textContent = (isBest && score > 0)
      ? `🎉 Nou rècord amb ${secs} s! Abans eren ${prevBest} punts.`
      : bestNow > 0
        ? `🏆 Rècord amb ${secs} s: ${bestNow} punts`
        : `Encara no hi ha rècord amb ${secs} s. Torna-ho a provar!`;
    const mood = stars >= 1 ? 'cheer' : 'sad';
    const ch = dailyChallenge();
    if (def.id === ch.def.id && secs === ch.secs && score >= (def.stars[0] || 1)) {
      dailyNow = true;
      try { localStorage.setItem('poptoy.daily', JSON.stringify({ date: todayKey(), done: true, score })); } catch (e) { /* ignore */ }
    }
    const line = stars === 3 ? 'Uau! Ets una màquina! Tres estrelles!'
      : stars === 2 ? pick(['Molt bé! Quasi ho tens perfecte!', 'Quin ritme! M\'encanta!'])
      : stars === 1 ? pick(['Bona feina! Segueix així!', 'Ho has fet genial!'])
      : pick(['Ho has intentat! La propera anirà millor.', 'No et rendeixis! Torna-ho a provar!']);
    setMascot($('#results-mascot'), mood, line);
    sayText($('#results-title').textContent + '. ' + score + ' punts. ' + (stars === 3 ? 'Tres estrelles!' : stars === 2 ? 'Dues estrelles.' : stars === 1 ? 'Una estrella.' : 'Cap estrella.'));
    if (stars >= 2) { sfx.cheer(); launchConfetti(); }
    else { sfx.good(); if (isBest && score > 0) launchConfetti(28); }
    // Si el jugador ha entrat a una sessio online, s'hi envia la puntuacio.
    online.reportScore(def.id, secs, score);
  }
  const sess = addSession(scores[0] + (two ? scores[1] : 0));
  const sessEl = $('#results-session');
  if (sessEl) {
    const txt = sess.games
      ? `📅 Avui: ${sess.games} ${sess.games === 1 ? 'partida' : 'partides'} · ${sess.points} punts`
      : '';
    sessEl.textContent = txt + (dailyNow ? (txt ? ' · ' : '') + '🎯 Repte d\'avui fet!' : '');
    sessEl.hidden = !sessEl.textContent;
  }
  updateDailyBtn();
  if (dailyNow) showToast('🎯 Repte d\'avui completat! Torna demà per un altre.');
  state.turns = false;
  state.split = state.players === 2;
  hideTurnCard();
  hidePauseCard();
  updateTurnHud();
  buildMenu();
  showScreen('results');
}

function quitGame() {
  state.games = []; state.phase = 'idle';
  state.turns = false; state.split = state.players === 2;
  hideTurnCard();
  hidePauseCard();
  pParticles.forEach((p) => p.clear());
  $('#countdown').className = 'countdown hidden';
  $('#tv-overlay').hidden = true;
  if (state.mode === 'tv' && state.tvStatus !== 'live') showScreen('tv'); else showScreen('menu');
  updateModeUI();
}
function backToMenu() {
  state.games = []; state.phase = 'idle';
  state.turns = false; state.split = state.players === 2;
  hideTurnCard();
  hidePauseCard();
  pParticles.forEach((p) => p.clear());
  if (state.mode === 'tv' && state.tvStatus !== 'live') showScreen('tv'); else showScreen('menu');
  updateModeUI();
}

/* ---------- Foto ---------- */
function takePhoto() {
  const W = 1280, H = Math.max(1, Math.round(W * view.h / view.w));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#062a4a'; x.fillRect(0, 0, W, H);
  drawVideoCover(x, video, W, H);
  try { x.drawImage(canvas, 0, 0, W, H); } catch (e) { /* ignore */ }
  x.save();
  x.font = `900 ${Math.round(H * 0.07)}px "Baloo 2", "Nunito", "Segoe UI", system-ui, sans-serif`;
  x.fillStyle = 'rgba(255,210,31,0.95)';
  x.strokeStyle = 'rgba(6,35,61,0.9)'; x.lineWidth = Math.max(4, H * 0.012);
  x.lineJoin = 'round'; x.textAlign = 'right'; x.textBaseline = 'bottom';
  x.strokeText('PopToy', W - W * 0.025, H - H * 0.03);
  x.fillText('PopToy', W - W * 0.025, H - H * 0.03);
  x.restore();
  c.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'poptoy-foto.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    showToast('Foto desada!');
  }, 'image/png');
}
function drawVideoCover(x, v, W, H) {
  if (!v || v.readyState < 2 || !v.videoWidth) return;
  const va = v.videoWidth / v.videoHeight;
  let dw, dh, dx, dy;
  if (W / H > va) { dw = W; dh = W / va; dx = 0; dy = (H - dh) / 2; }
  else { dh = H; dw = H * va; dx = (W - dw) / 2; dy = 0; }
  x.save();
  x.translate(dx + dw, dy); x.scale(-1, 1); // mirall, com a la pantalla
  x.drawImage(v, 0, 0, dw, dh);
  x.restore();
}

/* ---------- Perfil i rànquing ---------- */
let profEditId = null;
let profPhoto = '';
let rankGame = '';
let rankDur = 45;

function refreshProfileUI() {
  const p = profiles.active();
  const av = $('#chip-avatar'), nm = $('#chip-name');
  if (av) av.innerHTML = avatarHTML(p && p.photo);
  if (nm) nm.textContent = p ? p.name : 'Sense perfil';
}

/* Insignies: es calculen a partir dels millors punts desats al perfil. */
const BADGES = [
  { id: 'first', icon: '🌱', name: 'Primera partida', desc: 'Aconsegueix punts en un joc.' },
  { id: 'g5', icon: '🎮', name: '5 jocs diferents', desc: 'Aconsegueix punts en 5 jocs diferents.' },
  { id: 'g10', icon: '🏅', name: '10 jocs diferents', desc: 'Aconsegueix punts en 10 jocs diferents.' },
  { id: 'k1000', icon: '💥', name: '1.000 punts', desc: 'Fes 1.000 punts o més en un sol joc.' },
  { id: 'k2500', icon: '🔥', name: '2.500 punts', desc: 'Fes 2.500 punts o més en un sol joc.' },
  { id: 'total', icon: '🏆', name: '5.000 punts', desc: 'Suma 5.000 punts entre tots els jocs.' },
  { id: 'star', icon: '⭐', name: '3 estrelles', desc: 'Aconsegueix les 3 estrelles en un joc.' },
  { id: 'duel', icon: '🤝', name: 'Duelista', desc: 'Aconsegueix punts en un joc de duel de dos jugadors.' }
];
function badgesOf(p) {
  const out = {};
  if (!p || !p.scores) return out;
  const best = {};
  let total = 0;
  for (const [k, v] of Object.entries(p.scores)) {
    const score = Number(v) || 0;
    if (score <= 0) continue;
    const at = k.lastIndexOf('@');
    const gid = at >= 0 ? k.slice(0, at) : k;
    // Claus antigues (sense @): eren de 45 s. S'ignoren si ja hi ha la clau nova.
    if (at < 0 && (gid + '@45') in p.scores) continue;
    total += score;
    if (!(gid in best) || score > best[gid]) best[gid] = score;
  }
  const ids = Object.keys(best);
  const max = ids.reduce((m, g) => Math.max(m, best[g]), 0);
  out.first = ids.length >= 1;
  out.g5 = ids.length >= 5;
  out.g10 = ids.length >= 10;
  out.k1000 = max >= 1000;
  out.k2500 = max >= 2500;
  out.total = total >= 5000;
  out.star = GAMES.some((g) => ids.includes(g.id) && g.stars && best[g.id] >= g.stars[2]);
  out.duel = GAMES.some((g) => g.duoOnly && ids.includes(g.id));
  return out;
}
function renderBadges() {
  const box = $('#profile-badges');
  if (!box) return;
  const p = profiles.list().find((x) => x.id === profEditId) || profiles.active();
  const got = badgesOf(p);
  const c = $('#badge-count');
  if (c) c.textContent = p ? '(' + BADGES.filter((b) => got[b.id]).length + '/' + BADGES.length + ')' : '';
  box.innerHTML = p
    ? BADGES.map((b) => '<span class="badge' + (got[b.id] ? ' got' : '') + '" title="' + escHTML(b.desc) + '">' + b.icon + ' ' + escHTML(b.name) + (got[b.id] ? '' : ' 🔒') + '</span>').join('')
    : '<span class="panel-note">Crea un perfil per començar a guanyar insígnies.</span>';
}

function renderProfile() {
  const av = $('#profile-avatar');
  if (av) av.innerHTML = avatarHTML(profPhoto);
  renderBadges();
  const list = $('#profile-list');
  if (!list) return;
  list.innerHTML = '';
  const all = profiles.list();
  if (!all.length) {
    const p = document.createElement('p');
    p.className = 'panel-note';
    p.textContent = 'Encara no hi ha cap perfil. Escriu un nom i prem «Desa el perfil».';
    list.appendChild(p);
    return;
  }
  for (const prof of all) {
    const row = document.createElement('div');
    row.className = 'profile-mini' + (prof.id === profEditId ? ' active' : '');
    const pick = document.createElement('button');
    pick.type = 'button'; pick.className = 'pick';
    pick.innerHTML = avatarHTML(prof.photo) + '<span>' + escHTML(prof.name) + '</span>';
    pick.addEventListener('click', () => {
      profEditId = prof.id;
      profPhoto = prof.photo;
      $('#profile-name').value = prof.name;
      renderProfile();
    });
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'del'; del.textContent = '✕';
    del.title = 'Esborra aquest perfil';
    del.addEventListener('click', () => {
      profiles.remove(prof.id);
      if (profEditId === prof.id) { profEditId = null; profPhoto = ''; $('#profile-name').value = ''; }
      refreshProfileUI(); renderProfile();
      showToast('Perfil esborrat.');
    });
    row.append(pick, del);
    list.appendChild(row);
  }
}

function attachProfileVideo() {
  const v = $('#profile-video');
  if (!v) return;
  const src = state.stream || null;
  if (v.srcObject !== src) {
    v.srcObject = src;
    if (src) v.play().catch(() => {});
  }
}

async function openProfile() {
  wakeAudio(); sfx.click();
  const active = profiles.active();
  profEditId = active ? active.id : null;
  profPhoto = active ? active.photo : '';
  $('#profile-name').value = active ? active.name : '';
  const note = $('#profile-note');
  const hasCam = state.mode === 'solo';
  if (note) note.textContent = hasCam
    ? 'Posa\'t davant la càmera i prem «Fer la foto». Si no surt bé, torna-ho a provar.'
    : 'En aquest mode no hi ha càmera aquí. Es desarà l\'avatar d\'en Pop; per fer la foto, juga en mode «Juga aquí».';
  renderProfile();
  showScreen('profile');
  if (hasCam) {
    await withLoading('Preparant la càmera…', 400, async () => { await ensureLocalCamera(); });
    attachProfileVideo();
  }
}

function captureSquare(v, size = 256) {
  if (!v || v.readyState < 2 || !v.videoWidth) return '';
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d');
  const s = Math.min(v.videoWidth, v.videoHeight);
  const sx = (v.videoWidth - s) / 2, sy = (v.videoHeight - s) * 0.35;
  x.save(); x.translate(size, 0); x.scale(-1, 1);
  x.drawImage(v, sx, sy, s, s, 0, 0, size, size);
  x.restore();
  try { return c.toDataURL('image/jpeg', 0.82); } catch (e) { return ''; }
}

function openRanking() {
  wakeAudio(); sfx.click();
  rankDur = durSecs();
  renderRanking();
  showScreen('ranking');
}

function renderRanking() {
  const box = $('#rank-games'), list = $('#rank-list');
  if (!box || !list) return;
  const secs = DURATIONS.includes(rankDur) ? rankDur : durSecs();
  rankDur = secs;
  setTabs('.rank-dur-btn', (b) => Number(b.dataset.rankSec) === secs);
  const lead = $('#rank-lead');
  if (lead) lead.textContent = `Els millors punts d'aquest aparell amb ${secs} s. Tria un joc o mira el total.`;
  box.innerHTML = '';
  const opts = [{ id: '', label: '🌟 Total' }].concat(GAMES.map((g) => ({ id: g.id, label: g.emoji + ' ' + g.title })));
  for (const o of opts) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'rank-game' + (o.id === rankGame ? ' active' : '');
    b.textContent = o.label;
    b.addEventListener('click', () => { rankGame = o.id; renderRanking(); });
    box.appendChild(b);
  }
  const rows = profiles.top(rankGame, secs);
  if (!rows.length) {
    list.innerHTML = '<li class="rank-empty">Encara no hi ha punts desats.<br>Crea un perfil i juga un joc per començar el rànquing!</li>';
    return;
  }
  const medals = ['🥇', '🥈', '🥉'];
  list.innerHTML = rows.map((r, i) =>
    '<li class="rank-row' + (i === 0 ? ' top' : '') + '">' +
    '<span class="rank-pos">' + (medals[i] || (i + 1)) + '</span>' +
    '<span class="rank-avatar">' + avatarHTML(r.profile.photo) + '</span>' +
    '<span class="rank-name">' + escHTML(r.profile.name) + '</span>' +
    '<span class="rank-pts">' + Math.round(r.points) + '</span></li>'
  ).join('');
}

function closeProfileOrRanking() {
  sfx.click();
  showScreen('menu');
  refreshProfileUI();
  buildMenu();
  updateModeUI();
}

/* ---------- Perfils dels dos jugadors ---------- */
const duoPick = [null, null];
const profileById = (id) => (id ? profiles.list().find((p) => p.id === id) || null : null);

function loadDuoPicks() {
  const list = profiles.list();
  for (let i = 0; i < 2; i++) {
    let raw = null;
    try { raw = localStorage.getItem('poptoy.duo.' + i); } catch (e) { /* ignore */ }
    if (raw == null) {
      const active = profiles.active();
      if (i === 0) duoPick[0] = active ? active.id : (list[0] ? list[0].id : null);
      else duoPick[1] = (list.find((p) => p.id !== duoPick[0]) || {}).id || null;
    } else {
      duoPick[i] = list.some((p) => p.id === raw) ? raw : null;
    }
  }
}
function saveDuoPick(i, id) {
  duoPick[i] = id;
  try { localStorage.setItem('poptoy.duo.' + i, id || ''); } catch (e) { /* ignore */ }
}
function duoLabel(i) {
  const p = profileById(duoPick[i]);
  return p ? p.name : 'J' + (i + 1);
}
function showDuoProfiles() {
  const box = $('#brief-profiles');
  if (!box) return;
  const two = state.players === 2;
  box.hidden = !two;
  if (!two) return;
  loadDuoPicks();
  const all = profiles.list();
  box.innerHTML = '';
  for (let i = 0; i < 2; i++) {
    const group = document.createElement('div');
    group.className = 'duo-pick';
    const title = document.createElement('h4');
    const turns = state.duoLayout === 'turns';
    title.textContent = (i === 0 ? '👤 J1' : '👤 J2') + (turns ? '' : (i === 0 ? ' · esquerra' : ' · dreta')) + ' · qui juga?';
    const picks = document.createElement('div');
    picks.className = 'picks';
    const none = document.createElement('button');
    none.type = 'button';
    none.className = 'pick-chip' + (!duoPick[i] ? ' active' : '');
    none.innerHTML = '<span>👤</span><span>Sense perfil</span>';
    none.addEventListener('click', () => { saveDuoPick(i, ''); showDuoProfiles(); });
    picks.appendChild(none);
    for (const p of all) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick-chip' + (duoPick[i] === p.id ? ' active' : '');
      b.innerHTML = avatarHTML(p.photo) + '<span>' + escHTML(p.name) + '</span>';
      b.addEventListener('click', () => { saveDuoPick(i, p.id); showDuoProfiles(); });
      picks.appendChild(b);
    }
    group.append(title, picks);
    box.appendChild(group);
  }
  if (!all.length) {
    const note = document.createElement('p');
    note.className = 'panel-note';
    note.textContent = 'Encara no hi ha perfils. Crea\'ls al menú amb el botó «Perfil» i aquí podràs triar qui juga.';
    box.appendChild(note);
  }
}

/* ---------- Mà virtual: prémer botons amb la càmera ---------- */
const AIR_SCREENS = ['menu', 'brief', 'results', 'profile', 'ranking', 'tv', 'online'];
const turnCardOpen = () => { const c = $('#turn-card'); return !!(c && !c.hidden); };
const airAllowed = (s) => AIR_SCREENS.includes(s) || (s === 'game' && (turnCardOpen() || pauseCardOpen()));
const AIR_NEED = 0.9;      // segons amb la mà quieta sobre un botó per prémer
const AIR_CATCH = 0.45;    // segons amb la mà sobre el cursor per atrapar-lo
const AIR_LOST = 2.6;      // segons sense veure la mà abans de reiniciar el cursor
const air = {
  on: false, t: 0, cool: 0, target: null, lock: null, screen: '', last: 0,
  held: false, catchT: 0, lostT: 0, x: 0, y: 0
};
try { air.on = localStorage.getItem('poptoy.air') === '1'; } catch (e) { /* ignore */ }
const hasVision = () => (state.mode === 'tv' ? state.tvStatus === 'live' : !!video.srcObject);

function updateAirBtn() {
  const b = $('#btn-air');
  if (!b) return;
  b.textContent = air.on ? '🖐️ Mà virtual activada' : '🖐️ Mà virtual apagada';
  b.setAttribute('aria-pressed', air.on ? 'true' : 'false');
}
function clearAirTarget() {
  if (air.target) air.target.classList.remove('air-target');
  air.target = null;
  air.t = 0;
  paintAir(0);
}
function paintAir(p) {
  const el = $('#air-cursor');
  if (!el) return;
  const fill = el.querySelector('.air-fill');
  if (fill) fill.style.strokeDashoffset = String(264 * (1 - p));
  el.classList.toggle('hot', p > 0.03);
}
function parkSpot() {
  return { x: view.w * 0.5, y: view.h * 0.64 };
}
function placeCursor(x, y, parked) {
  const el = $('#air-cursor');
  if (!el) return;
  el.hidden = false;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  if (el.dataset.parked !== (parked ? '1' : '0')) {
    el.dataset.parked = parked ? '1' : '0';
    el.classList.toggle('parked', parked);
    const lab = el.querySelector('.air-label');
    if (lab) lab.textContent = parked ? 'Posa la mà aquí' : '';
  }
}
// La mà torna al seu lloc fix i espera que l'usuari la torni a atrapar.
function parkCursor() {
  air.held = false; air.catchT = 0; air.lostT = 0; air.lock = null;
  const p = parkSpot();
  air.x = p.x; air.y = p.y;
  clearAirTarget();
  placeCursor(p.x, p.y, true);
}
function airTick(dt) {
  air.cool = Math.max(0, air.cool - dt);
  const el = $('#air-cursor');
  if (!el) return;
  if (!air.on || !airAllowed(state.screen) || !hasVision()) {
    clearAirTarget();
    el.hidden = true;
    air.held = false;
    return;
  }
  const c = motion.centroid();
  if (!air.held) {
    // El cursor esta quiet en un lloc fix fins que la mà hi passa a sobre.
    if (el.hidden) parkCursor();
    placeCursor(air.x, air.y, true);
    const r = clamp(Math.min(view.w, view.h) * 0.22, 90, 240);
    if (c && Math.hypot(c.x - air.x, c.y - air.y) < r) {
      air.catchT += dt;
      paintAir(Math.min(1, air.catchT / AIR_CATCH));
      if (air.catchT >= AIR_CATCH) {
        air.held = true; air.lostT = 0; air.cool = 0.4; air.t = 0; air.catchT = 0;
        air.x = c.x; air.y = c.y;
        sfx.pop(30);
        placeCursor(air.x, air.y, false);
      }
    } else {
      air.catchT = 0;
      paintAir(0);
    }
    return;
  }
  // Atrapada: el cursor segueix la mà i es queda a l'últim lloc si la perd un moment.
  if (c) {
    air.lostT = 0;
    const k = Math.min(1, dt * 12);
    air.x += (c.x - air.x) * k;
    air.y += (c.y - air.y) * k;
  } else {
    air.lostT += dt;
    if (air.lostT > AIR_LOST) { parkCursor(); return; }
  }
  placeCursor(air.x, air.y, false);
  const under = document.elementFromPoint(air.x, air.y);
  const btn = under && under.closest ? under.closest('button') : null;
  if (air.lock && (!document.contains(air.lock) || !air.lock.offsetParent || btn !== air.lock)) air.lock = null;
  const usable = btn && !btn.disabled && !btn.classList.contains('hud-quit') && btn !== air.lock ? btn : null;
  if (usable !== air.target) {
    if (air.target) air.target.classList.remove('air-target');
    air.target = usable;
    air.t = 0;
    if (usable) usable.classList.add('air-target');
  }
  if (air.target) air.t += dt;
  paintAir(air.target ? Math.min(1, air.t / AIR_NEED) : 0);
  if (air.target && air.t >= AIR_NEED && air.cool <= 0) {
    const b = air.target;
    air.cool = 1.4; air.t = 0;
    air.lock = b;
    b.classList.remove('air-target');
    air.target = null;
    sfx.click();
    b.click();
  }
}
function airLoop(ts) {
  requestAnimationFrame(airLoop);
  if (!air.on || document.hidden) return;
  const s = state.screen;
  if (!airAllowed(s)) { air.last = ts; airTick(0); return; }
  const dt = clamp((ts - (air.last || ts)) / 1000, 0, 0.05);
  air.last = ts;
  const key = s + (turnCardOpen() ? ':turn' : '') + (pauseCardOpen() ? ':pause' : '');
  if (air.screen !== key) { air.screen = key; air.cool = 1.6; parkCursor(); }
  if (s !== 'brief') motion.update(dt);
  airTick(dt);
}
requestAnimationFrame(airLoop);

/* ---------- QR TV: el mobil llegeix el codi de la TV ---------- */
let qrStream = null, qrRaf = 0, qrDone = false, qrCanvas = null, qrCtx = null, qrLast = 0;

function qrStop() {
  if (qrRaf) { cancelAnimationFrame(qrRaf); qrRaf = 0; }
  if (qrStream) { qrStream.getTracks().forEach((t) => t.stop()); qrStream = null; }
  const v = $('#qr-video');
  if (v) v.srcObject = null;
}
function closeQrScanner() {
  qrDone = true;
  qrStop();
  const m = $('#modal-qr');
  if (m) m.hidden = true;
}
async function openQrScanner() {
  wakeAudio(); sfx.click();
  qrDone = false;
  const modal = $('#modal-qr'), v = $('#qr-video'), msg = $('#qr-scan-msg');
  if (!modal || !v) return;
  modal.hidden = false;
  msg.textContent = 'Buscant el codi…';
  qrStop();
  qrDone = false;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    msg.textContent = 'Aquest navegador no permet obrir la càmera. Obre el QR amb la càmera del telèfon.';
    return;
  }
  try {
    qrStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    v.srcObject = qrStream;
    await v.play().catch(() => {});
    qrScanLoop();
  } catch (e) {
    console.warn('[PopToy] QR', e);
    msg.textContent = 'No s\'ha pogut obrir la càmera. Dona permís a la càmera i torna-ho a provar.';
  }
}
function qrScanLoop() {
  if (qrDone) return;
  const v = $('#qr-video');
  if (!v || !v.srcObject || v.readyState < 2 || !v.videoWidth) { qrRaf = requestAnimationFrame(qrScanLoop); return; }
  const now = (window.performance && performance.now) ? performance.now() : Date.now();
  if (now - qrLast > 180) {
    qrLast = now;
    const W = 320, H = Math.max(1, Math.round(W * v.videoHeight / v.videoWidth));
    if (!qrCanvas) { qrCanvas = document.createElement('canvas'); qrCtx = qrCanvas.getContext('2d', { willReadFrequently: true }); }
    if (qrCanvas.width !== W) { qrCanvas.width = W; qrCanvas.height = H; }
    qrCtx.drawImage(v, 0, 0, W, H);
    let text = '';
    try {
      const img = qrCtx.getImageData(0, 0, W, H);
      if (typeof jsQR === 'function') {
        const res = jsQR(img.data, W, H, { inversionAttempts: 'dontInvert' });
        if (res && res.data) text = res.data;
      }
    } catch (e) { /* ignore */ }
    if (text) { onQrText(text); return; }
  }
  qrRaf = requestAnimationFrame(qrScanLoop);
}
function onQrText(text) {
  const msg = $('#qr-scan-msg');
  let url = String(text || '').trim();
  const m = /room=([A-Za-z0-9]{4})/.exec(url);
  let code = m ? m[1].toUpperCase() : '';
  if (!code && /^[A-Za-z0-9]{4}$/.test(url)) code = url.toUpperCase();
  if (!code) {
    if (msg) msg.textContent = 'Aquest QR no sembla de PopToy. Prova un altre cop.';
    qrLast = 0;
    qrRaf = requestAnimationFrame(qrScanLoop);
    return;
  }
  if (!/^https?:\/\//i.test(url)) url = `${location.origin}/camera.html?room=${encodeURIComponent(code)}`;
  qrDone = true;
  if (msg) msg.textContent = 'QR llegit! Connectant amb la TV…';
  sfx.good();
  setTimeout(() => {
    qrStop();
    const sep = url.includes('?') ? '&' : '?';
    location.href = url + sep + 'go=1';
  }, 500);
}

/* ---------- Pantalla de carrega ---------- */
let loadingHideT = null;
function showLoading(text) {
  const el = $('#loading');
  clearTimeout(loadingHideT);
  const t = $('#loading-text');
  if (t) t.textContent = text || 'Preparant…';
  el.hidden = false;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}
function hideLoading() {
  const el = $('#loading');
  el.classList.remove('show');
  clearTimeout(loadingHideT);
  loadingHideT = setTimeout(() => { if (!el.classList.contains('show')) el.hidden = true; }, 280);
}
async function withLoading(text, minMs, task) {
  showLoading(text);
  const t0 = performance.now();
  let res;
  try { res = await task(); }
  finally {
    const left = minMs - (performance.now() - t0);
    if (left > 0) await new Promise((r) => setTimeout(r, left));
    hideLoading();
  }
  return res;
}

/* ---------- Caixes de text amb botons amunt i avall (per ma virtual o comandament) ---------- */
function updateScrollButtons() {
  $$('.scroll-btn').forEach((b) => {
    const box = $('#' + b.dataset.scroll);
    if (!box) return;
    const max = Math.max(0, box.scrollHeight - box.clientHeight);
    const y = box.scrollTop;
    b.disabled = max < 6 || (Number(b.dataset.dir) < 0 ? y <= 1 : y >= max - 1);
  });
}
$$('.scroll-btn').forEach((b) => b.addEventListener('click', () => {
  const box = $('#' + b.dataset.scroll);
  if (!box) return;
  sfx.click();
  const dir = Number(b.dataset.dir) < 0 ? -1 : 1;
  const max = Math.max(0, box.scrollHeight - box.clientHeight);
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.scrollTo({ top: clamp(box.scrollTop + dir * Math.max(56, box.clientHeight * 0.65), 0, max), behavior: reduce ? 'auto' : 'smooth' });
}));
const stepsScroll = $('#brief-steps-scroll');
if (stepsScroll) stepsScroll.addEventListener('scroll', updateScrollButtons, { passive: true });
window.addEventListener('resize', updateScrollButtons);

/* ---------- Guia previa (pantalla abans de jugar) ---------- */
const briefSeen = [false, false];
let briefRaf = 0, briefLiveT = 0, briefPeak = 0, briefAutoDone = false, briefOkT = 0;

function syncPreview() {
  const p = $('#preview');
  if (!p) return;
  const src = video.srcObject || null;
  if (p.srcObject !== src) {
    p.srcObject = src;
    if (src) p.play().catch(() => {});
  }
  const box = $('#brief-guide-box');
  if (box) box.classList.toggle('no-cam', !src);
}

const HOLD_GAMES = ['bubbles', 'ball', 'defend', 'mirror', 'soccer', 'fish', 'rhythm', 'sequence'];

function briefSteps(def, two) {
  const steps = [def.howto];
  if (HOLD_GAMES.includes(def.id)) {
    steps.push('Mantén la mà (o el cap) sobre l\'objecte un instant: veuràs un anell que es va omplint fins que es toca. Si et mous massa aviat, l\'anell es buida.');
  }
  if (two) {
    const turns = state.duoLayout === 'turns' && !def.duoOnly;
    steps.push(turns
      ? 'Per torns: primer juga ' + duoLabel(0) + ' amb tota la pantalla i després ' + duoLabel(1) + '. Canvieu de lloc quan acabi el primer torn.'
      : 'Mode 2 jugadors: el J1 juga a la meitat esquerra i el J2 a la dreta. Cada un es mou a la seva meitat.');
    steps.push(turns
      ? 'Cada torn dura ' + durSecs() + ' segons. Guanya qui faci més punts!' +
        (def.duoOnly ? ' Aquest joc de duel va sempre a pantalla partida, amb els dos alhora.' : '')
      : 'Teniu ' + durSecs() + ' segons. Guanya qui faci més punts!');
  } else {
    steps.push('Tens ' + durSecs() + ' segons. Mou el cos, les mans o el cap per tocar les coses de la pantalla.');
    steps.push('Quan surti el 3, 2, 1… ja pots començar a moure\'t!');
  }
  steps.push('Prem el botó groc «Comença el joc!» quan estiguis a punt.');
  return steps;
}

function fillBrief(def) {
  const two = state.players === 2;
  const card = $('#brief-card');
  card.style.setProperty('--accent', def.color);
  $('#brief-icon').textContent = def.emoji;
  $('#brief-title').textContent = def.title;
  $('#brief-tagline').textContent = def.tagline;
  const turns = two && state.duoLayout === 'turns' && !def.duoOnly;
  $('#brief-time').textContent = '⏱ ' + (turns ? durSecs() + ' s cadascú' : durSecs() + ' s');
  $('#brief-mode').textContent = two
    ? (turns ? '👥 2 jugadors · per torns' : '👥 2 jugadors · pantalla partida')
    : '👤 1 jugador';
  $('#brief-demo').innerHTML = gameDemoSVG(def.id);
  $('#brief-steps').innerHTML = briefSteps(def, two).map((s) => `<li>${s}</li>`).join('');
  // Cada joc diu si n'hi ha prou amb mig cos o cal veure tot el cos.
  const fullBody = def.frame === 'full';
  $('#brief-guide').innerHTML = positionGuideSVG(two && !turns, fullBody ? 'full' : 'upper');
  $('#brief-guide-tag').textContent = two
    ? (turns ? 'Primer J1 · després J2' : 'J1 a l\'esquerra · J2 a la dreta')
    : (fullBody ? 'Que es vegi tot el cos' : 'Posa\'t dins del marc');
  $('#brief-tip').textContent = two && turns
    ? (fullBody
      ? 'Posa\'t a dos metres de la càmera amb tot el cos dins del marc. Quan s\'acabi el torn, canvia de lloc amb l\'altre jugador.'
      : 'Posa\'t a un metre i mig de la càmera amb el cap i les mans dins del marc. Quan s\'acabi el torn, canvia de lloc amb l\'altre jugador.')
    : two
    ? (fullBody
      ? 'Poseu-vos un a cada meitat, a dos metres de la càmera. Que es vegi tot el cos de tots dos, del cap fins als peus.'
      : 'Poseu-vos un a cada meitat, a un metre i mig de la càmera. Que es vegin el cap i les mans de tots dos.')
    : (fullBody
      ? 'Posa\'t a dos metres de la càmera. Que es vegi tot el cos, del cap fins als peus.'
      : 'Posa\'t a un metre i mig de la càmera. Que es vegin el cap, les espatlles i les mans dins del marc.');
  const checks = $('#brief-checks');
  checks.innerHTML = two
    ? '<span class="brief-check" id="brief-check-0">J1 · esperant…</span><span class="brief-check" id="brief-check-1">J2 · esperant…</span>'
    : '<span class="brief-check" id="brief-check-0">Càmera: esperant moviment…</span>';
  showDuoProfiles();
  const sb = $('#brief-steps-scroll');
  if (sb) sb.scrollTop = 0;
  updateDurUI();
  requestAnimationFrame(updateScrollButtons);
  briefSeen[0] = false; briefSeen[1] = false;
  briefPeak = 0; briefAutoDone = false; briefOkT = 0;
  const dot = $('#brief-live-dot'); if (dot) dot.classList.remove('ok');
  const txt = $('#brief-live-text'); if (txt) txt.textContent = 'Comprovant la càmera…';
}

function updateBriefLive() {
  const two = state.players === 2;
  const hasCam = !!video.srcObject && (state.mode !== 'tv' || state.tvStatus === 'live');
  const dot = $('#brief-live-dot'), txt = $('#brief-live-text');
  if (!hasCam) {
    if (dot) dot.classList.remove('ok');
    if (txt) txt.textContent = 'Sense càmera: pots jugar igualment movent el ratolí o el dit per la pantalla.';
    return;
  }
  const eL = motion.energyFastL, eR = motion.energyFastR, e = motion.energySmooth;
  let ok;
  if (two) {
    if (eL > 0.0035) briefSeen[0] = true;
    if (eR > 0.0035) briefSeen[1] = true;
    const c0 = $('#brief-check-0'), c1 = $('#brief-check-1');
    if (c0) { c0.textContent = 'J1 · ' + (briefSeen[0] ? 'et veiem! ✓' : 'mou-te una mica…'); c0.classList.toggle('ok', briefSeen[0]); }
    if (c1) { c1.textContent = 'J2 · ' + (briefSeen[1] ? 'et veiem! ✓' : 'mou-te una mica…'); c1.classList.toggle('ok', briefSeen[1]); }
    ok = briefSeen[0] && briefSeen[1];
    if (txt) txt.textContent = ok
      ? 'Perfecte! Esteu els dos dins del joc. Ja podeu començar!'
      : (briefSeen[0] || briefSeen[1]
        ? 'Molt bé! Ara falta que l\'altre jugador es mogui a la seva meitat.'
        : 'Moveu les mans a la vostra meitat per comprovar que la càmera us veu.');
  } else {
    if (e > briefPeak) briefPeak = e;
    if (e > 0.0035) briefSeen[0] = true;
    const c0 = $('#brief-check-0');
    if (c0) { c0.textContent = 'Càmera: ' + (briefSeen[0] ? 'et detecta! ✓' : 'esperant moviment…'); c0.classList.toggle('ok', briefSeen[0]); }
    ok = briefSeen[0];
    // Sensibilitat automàtica: si després d'un moment ens detecta amb molt poc moviment,
    // pugem la sensibilitat una mica. Es recorda a l'aparell.
    briefOkT = ok ? briefOkT + 1 : 0;
    if (ok && !briefAutoDone && briefOkT >= 6 && briefPeak < 0.007 && settings.sens < 1.55) {
      briefAutoDone = true;
      settings.sens = Math.min(1.6, Math.round((settings.sens + 0.15) * 100) / 100);
      motion.setSensitivity(settings.sens);
      const sl = $('#sens'); if (sl) sl.value = String(settings.sens);
      updSensLabel();
      try { localStorage.setItem('poptoy.sens', String(settings.sens)); } catch (e2) { /* ignore */ }
      const tip = $('#brief-tip');
      if (tip) tip.textContent = '👀 Et veiem amb poc moviment: he apujat la sensibilitat sola. La pots canviar al menú.';
    }
    if (txt) txt.textContent = ok
      ? 'Perfecte! La càmera et detecta. Ja pots començar!'
      : 'Posa\'t davant la càmera i mou una mica els braços per comprovar-ho.';
  }
  if (dot) dot.classList.toggle('ok', !!ok);
}

function startBriefLoop() {
  stopBriefLoop();
  let last = performance.now();
  briefLiveT = 0;
  const tick = (ts) => {
    if (state.screen !== 'brief') { briefRaf = 0; return; }
    const dt = clamp((ts - last) / 1000, 0, 0.05);
    last = ts;
    const paused = state.mode === 'tv' && state.tvStatus !== 'live';
    if (!paused) {
      motion.update(dt);
      briefLiveT -= dt;
      if (briefLiveT <= 0) { briefLiveT = 0.2; updateBriefLive(); }
    }
    briefRaf = requestAnimationFrame(tick);
  };
  briefRaf = requestAnimationFrame(tick);
  updateBriefLive();
}
function stopBriefLoop() {
  if (briefRaf) { cancelAnimationFrame(briefRaf); briefRaf = 0; }
}

async function openBrief(def) {
  if (state.mode === 'tv' && state.tvStatus !== 'live') { showScreen('tv'); updateModeUI(); return; }
  if (def.duoOnly && state.players !== 2) {
    showToast('Aquest joc és només per a dos jugadors. Tria «2 jugadors» al menú.', 3600);
    return;
  }
  wakeAudio();
  sfx.click();
  if (state.screen !== 'brief') sfx.swoosh();
  await withLoading('Preparant el lloc de joc…', 600, async () => {
    if (state.mode === 'solo') await ensureLocalCamera();
  });
  state.gameDef = def;
  motion.reset();
  fillBrief(def);
  syncPreview();
  showScreen('brief');
  sayText('Com es juga: ' + def.title + '. ' + def.howto);
  motion.attach($('#preview'));
  startBriefLoop();
  setTimeout(() => {
    const b = $('#btn-brief-start');
    if (b && state.screen === 'brief') b.focus({ preventScroll: true });
  }, 80);
}

function closeBrief() {
  stopBriefLoop();
  motion.attach(video);
  sfx.click();
  showScreen('menu');
  buildMenu();
  updateModeUI();
}

/* ---------- Entrades ---------- */
$$('.mode-btn').forEach((b) => b.addEventListener('click', () => {
  wakeAudio();
  if (b.dataset.mode !== 'tv') switchToSolo();
  else if (isTvDevice()) switchToTv();
  else openQrScanner();
}));

$$('.player-btn').forEach((b) => b.addEventListener('click', () => {
  wakeAudio();
  state.players = b.dataset.players === '2' ? 2 : 1;
  try { localStorage.setItem('poptoy.players', String(state.players)); } catch (e) { /* ignore */ }
  updatePlayersUI();
  buildMenu();
  const m = $('#menu-mascot');
  if (m) {
    setMascot(m, state.players === 2 ? 'cheer' : 'happy', state.players === 2
      ? 'Dos jugadors! A veure qui guanya… El J1 a l\'esquerra i el J2 a la dreta!'
      : 'Un jugador! Doncs endavant, a fer punts!');
  }
}));
try { state.players = localStorage.getItem('poptoy.players') === '2' ? 2 : 1; } catch (e) { /* ignore */ }
try { state.duoLayout = localStorage.getItem('poptoy.duolayout') === 'turns' ? 'turns' : 'split'; } catch (e) { /* ignore */ }
updatePlayersUI();

/* Manera de jugar de dos: pantalla partida o per torns. */
$$('.layout-btn').forEach((b) => b.addEventListener('click', () => {
  wakeAudio(); sfx.click();
  state.duoLayout = b.dataset.layout === 'turns' ? 'turns' : 'split';
  try { localStorage.setItem('poptoy.duolayout', state.duoLayout); } catch (e) { /* ignore */ }
  updatePlayersUI();
  buildMenu();
  const m = $('#menu-mascot');
  if (m) setMascot(m, 'happy', state.duoLayout === 'turns'
    ? 'Per torns! Primer un jugador amb tota la pantalla, després l\'altre.'
    : 'Pantalla partida! Cadascú a la seva meitat, alhora.');
}));
$('#btn-turn-go').addEventListener('click', () => {
  sfx.click();
  if (state.gameDef) beginTurn(state.gameDef, 1);
});
$('#btn-turn-exit').addEventListener('click', () => {
  sfx.click();
  quitGame();
});

/* Durada del joc: 30, 45 o 60 segons. Es recorda en aquest aparell. */
function durSecs() {
  return DURATIONS.includes(settings.duration) ? settings.duration : 45;
}
function updateDurUI() {
  setTabs('.dur-btn', (b) => Number(b.dataset.sec) === durSecs());
  if (state.gameDef) updateBriefDurationUI();
}
// La guia prèvia ensenya el temps, el rècord i els passos de la durada triada.
function updateBriefDurationUI() {
  const def = state.gameDef;
  if (!def) return;
  const secs = durSecs();
  const two = state.players === 2;
  const turns = two && state.duoLayout === 'turns' && !def.duoOnly;
  const tEl = $('#brief-time');
  if (tEl) tEl.textContent = '⏱ ' + (turns ? secs + ' s cadascú' : secs + ' s');
  const bEl = $('#brief-best');
  if (bEl) {
    const best = bestOf(def.id, secs);
    bEl.textContent = best > 0 ? '🏆 Rècord: ' + best + ' punts' : '🆕 Sense rècord';
    bEl.classList.toggle('has', best > 0);
    bEl.title = 'Rècord amb ' + secs + ' s';
  }
  const sEl = $('#brief-steps');
  if (sEl) sEl.innerHTML = briefSteps(def, two).map((s) => `<li>${s}</li>`).join('');
  const sb = $('#brief-steps-scroll');
  if (sb) sb.scrollTop = 0;
  updateScrollButtons();
}
$$('.dur-btn').forEach((b) => b.addEventListener('click', () => {
  const secs = Number(b.dataset.sec);
  if (!DURATIONS.includes(secs)) return;
  wakeAudio(); sfx.click();
  settings.duration = secs;
  try { localStorage.setItem('poptoy.duration', String(secs)); } catch (e) { /* ignore */ }
  updateDurUI();
  buildMenu();
}));

/* Repte d'avui: un joc i una durada triats pel dia. Es desa si ja s'ha fet. */
function dayNumber() {
  const d = new Date();
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}
function dailyChallenge() {
  const pool = GAMES.filter((g) => !g.duoOnly);
  const n = dayNumber();
  return { def: pool[n % pool.length], secs: DURATIONS[n % DURATIONS.length], key: todayKey() };
}
function dailyDone() {
  try {
    const d = JSON.parse(localStorage.getItem('poptoy.daily') || 'null');
    return !!(d && d.date === todayKey() && d.done);
  } catch (e) { return false; }
}
function updateDailyBtn() {
  const b = $('#btn-daily');
  if (!b) return;
  const ch = dailyChallenge();
  const done = dailyDone();
  b.textContent = done ? '✅ Repte d\'avui fet' : '🎯 Repte d\'avui';
  b.title = done ? 'Ja has completat el repte d\'avui! Torna demà.' : `Repte d'avui: ${ch.def.title} · ${ch.secs} s`;
  b.setAttribute('aria-label', b.title);
}
$('#btn-online').addEventListener('click', () => {
  wakeAudio(); sfx.click();
  if (state.mode === 'tv' && state.tvStatus !== 'live') { showScreen('tv'); updateModeUI(); return; }
  showScreen('online');
  online.open().catch(() => {});
});
$('#btn-online-back').addEventListener('click', () => {
  sfx.click();
  online.stopPolling();
  showScreen('menu');
  buildMenu();
  updateModeUI();
});
$('#btn-daily').addEventListener('click', () => {
  wakeAudio(); sfx.click();
  if (state.mode === 'tv' && state.tvStatus !== 'live') { showScreen('tv'); updateModeUI(); return; }
  const ch = dailyChallenge();
  settings.duration = ch.secs;
  try { localStorage.setItem('poptoy.duration', String(ch.secs)); } catch (e) { /* ignore */ }
  updateDurUI(); buildMenu();
  showToast(`🎯 Repte d'avui: ${ch.def.title} · ${ch.secs} s`, 3200);
  openBrief(ch.def);
});

/* Sensibilitat */
const settings = { sens: 1, duration: 45 };
try { settings.sens = clamp(parseFloat(localStorage.getItem('poptoy.sens') || '1') || 1, 0.6, 1.6); } catch (e) { /* ignore */ }
try {
  const d = Number(localStorage.getItem('poptoy.duration'));
  if (DURATIONS.includes(d)) settings.duration = d;
} catch (e) { /* ignore */ }
updateDurUI();
const sensEl = $('#sens');
sensEl.value = String(settings.sens);
function updSensLabel() { $('#sens-label').textContent = settings.sens < 0.85 ? 'Baixa' : settings.sens > 1.2 ? 'Alta' : 'Normal'; }
updSensLabel();
sensEl.addEventListener('input', () => {
  settings.sens = parseFloat(sensEl.value);
  motion.setSensitivity(settings.sens);
  updSensLabel();
  try { localStorage.setItem('poptoy.sens', String(settings.sens)); } catch (e) { /* ignore */ }
});

/* Efectes de so */
function updateSoundBtn() {
  const b = $('#btn-sound');
  b.textContent = sfx.muted ? '🔇 Efectes apagats' : '🔊 Efectes activats';
  b.setAttribute('aria-pressed', sfx.muted ? 'false' : 'true');
}
updateSoundBtn();
$('#btn-sound').addEventListener('click', () => {
  wakeAudio();
  sfx.setMuted(!sfx.muted);
  try { localStorage.setItem('poptoy.muted', sfx.muted ? '1' : '0'); } catch (e) { /* ignore */ }
  updateSoundBtn();
  if (!sfx.muted) sfx.pop(40);
});

/* Música ambiental */
function updateMusicBtn() {
  const b = $('#btn-music');
  if (b) {
    b.textContent = music.enabled ? '🎵 Música activada' : '🔇 Música apagada';
    b.setAttribute('aria-pressed', music.enabled ? 'true' : 'false');
  }
}
updateMusicBtn();
const mvol = $('#music-vol');
if (mvol) {
  mvol.value = String(music.volume);
  mvol.addEventListener('input', () => { wakeAudio(); music.setVolume(parseFloat(mvol.value)); });
}
$('#btn-music').addEventListener('click', () => {
  wakeAudio();
  music.setEnabled(!music.enabled);
  updateMusicBtn();
});

/* Veu en catala (opcional): llegeix la guia i els resultats en veu alta. */
const voice = { on: false };
try { voice.on = localStorage.getItem('poptoy.voice') === '1'; } catch (e) { /* ignore */ }
const hasSpeech = () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
function updateVoiceBtn() {
  const b = $('#btn-voice');
  if (!b) return;
  if (!hasSpeech()) { b.hidden = true; voice.on = false; return; }
  b.textContent = voice.on ? '🗣️ Veu activada' : '🗣️ Veu apagada';
  b.setAttribute('aria-pressed', voice.on ? 'true' : 'false');
}
function hushVoice() {
  try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) { /* ignore */ }
}
function sayText(text) {
  if (!voice.on || !hasSpeech()) return;
  try {
    const clean = String(text || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = 'ca-ES';
    const list = speechSynthesis.getVoices ? (speechSynthesis.getVoices() || []) : [];
    const v = list.find((x) => /^ca/i.test(x.lang)) || list.find((x) => /^es/i.test(x.lang));
    if (v) u.voice = v;
    u.rate = 0.95;
    u.pitch = 1.1;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch (e) { /* ignore */ }
}
updateVoiceBtn();
const voiceBtn = $('#btn-voice');
if (voiceBtn) voiceBtn.addEventListener('click', () => {
  wakeAudio(); sfx.click();
  voice.on = !voice.on;
  try { localStorage.setItem('poptoy.voice', voice.on ? '1' : '0'); } catch (e) { /* ignore */ }
  updateVoiceBtn();
  if (voice.on) sayText('Veu activada. Llegiré la guia dels jocs i els resultats.');
  else hushVoice();
});

/* Lletra gran i més contrast (persistit a l'aparell). */
function applyA11y() {
  document.body.classList.toggle('a11y', !!settings.a11y);
  const b = $('#btn-a11y');
  if (b) {
    b.textContent = settings.a11y ? '👓 Lletra gran activada' : '👓 Lletra gran apagada';
    b.setAttribute('aria-pressed', settings.a11y ? 'true' : 'false');
  }
}
try { settings.a11y = localStorage.getItem('poptoy.a11y') === '1'; } catch (e) { settings.a11y = false; }
applyA11y();
const a11yBtn = $('#btn-a11y');
if (a11yBtn) a11yBtn.addEventListener('click', () => {
  wakeAudio(); sfx.click();
  settings.a11y = !settings.a11y;
  try { localStorage.setItem('poptoy.a11y', settings.a11y ? '1' : '0'); } catch (e) { /* ignore */ }
  applyA11y();
  showToast(settings.a11y ? '👓 Lletra gran i contrast activats.' : 'Lletra gran desactivada.');
});

/* Ajuda */
$('#btn-help').addEventListener('click', () => {
  $('#modal-help').hidden = false;
  const b = $('#btn-help-close');
  if (b) setTimeout(() => b.focus({ preventScroll: true }), 40);
});
$('#btn-help-close').addEventListener('click', () => { $('#modal-help').hidden = true; });
$('#modal-help').addEventListener('click', (e) => { if (e.target.id === 'modal-help') $('#modal-help').hidden = true; });

$('#btn-copy').addEventListener('click', async () => {
  const url = $('#tv-url').dataset.url || $('#tv-url').textContent;
  try { await navigator.clipboard.writeText(url); showToast('Adreça copiada!'); }
  catch (e) { showToast('Copia l\'adreça manualment: ' + url, 5000); }
});
$('#btn-tv-back').addEventListener('click', switchToSolo);
$('#btn-tv-exit').addEventListener('click', () => { $('#tv-overlay').hidden = true; quitGame(); });
$('#btn-quit').addEventListener('click', quitGame);
$('#btn-pause').addEventListener('click', pauseGame);
$('#btn-pause-go').addEventListener('click', () => { wakeAudio(); sfx.click(); resumeGame(); });
$('#btn-pause-exit').addEventListener('click', () => { wakeAudio(); sfx.click(); quitGame(); });
// Si la pestanya o l'app passa a segon pla, el joc es posa en pausa sol.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hushVoice();
  if (document.hidden && state.screen === 'game' && !state.paused) pauseGame();
});
$('#btn-again').addEventListener('click', () => { if (state.gameDef) openBrief(state.gameDef); });
$('#btn-brief-back').addEventListener('click', closeBrief);
// Al mobil, el joc demana la pantalla completa (amaga les barres del navegador).
function goFullscreen() {
  try {
    if (document.fullscreenElement || !navigator.maxTouchPoints) return;
    if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return;
    if (document.documentElement.requestFullscreen) {
      const p = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (p && p.catch) p.catch(() => {});
    }
  } catch (e) { /* ignore */ }
}
$('#btn-brief-start').addEventListener('click', () => { goFullscreen(); if (state.gameDef) startGame(state.gameDef); });
$('#btn-photo').addEventListener('click', takePhoto);
$('#btn-menu').addEventListener('click', backToMenu);

/* Perfil i rànquing */
$('#btn-air').addEventListener('click', async () => {
  wakeAudio(); sfx.click();
  air.on = !air.on;
  try { localStorage.setItem('poptoy.air', air.on ? '1' : '0'); } catch (e) { /* ignore */ }
  updateAirBtn();
  clearAirTarget();
  if (air.on) {
    parkCursor();
    showToast('Mà virtual activada: posa la mà sobre el cursor per atrapar-lo i porta\'l fins a un botó.', 4800);
    if (state.mode === 'solo' && !state.stream) await withLoading('Encenent la càmera…', 400, () => ensureLocalCamera());
  } else {
    const cursor = $('#air-cursor'); if (cursor) cursor.hidden = true;
    showToast('Mà virtual apagada.');
  }
});
updateAirBtn();

$('#btn-qr-close').addEventListener('click', closeQrScanner);
$('#modal-qr').addEventListener('click', (e) => { if (e.target.id === 'modal-qr') closeQrScanner(); });

$('#btn-random').addEventListener('click', () => {
  wakeAudio(); sfx.click();
  if (state.mode === 'tv' && state.tvStatus !== 'live') { showScreen('tv'); updateModeUI(); return; }
  const pool = GAMES.filter((g) => !g.duoOnly || state.players === 2);
  if (pool.length) openBrief(pick(pool));
});
$$('.rank-dur-btn').forEach((b) => b.addEventListener('click', () => {
  wakeAudio(); sfx.click();
  rankDur = Number(b.dataset.rankSec);
  renderRanking();
}));
$('#btn-profile-chip').addEventListener('click', openProfile);
$('#btn-ranking').addEventListener('click', openRanking);
$('#btn-results-rank').addEventListener('click', openRanking);
$('#btn-profile-back').addEventListener('click', closeProfileOrRanking);
$('#btn-ranking-back').addEventListener('click', closeProfileOrRanking);
$('#btn-profile-new').addEventListener('click', () => {
  profEditId = null; profPhoto = '';
  $('#profile-name').value = '';
  renderProfile();
  $('#profile-name').focus();
});
$('#btn-profile-shot').addEventListener('click', () => {
  const photo = captureSquare($('#profile-video'), 256);
  if (!photo) { showToast('Encara no hi ha imatge de la càmera. Espera un moment i torna-ho a provar.'); return; }
  profPhoto = photo;
  renderProfile();
  sfx.pop(40);
  showToast('Foto feta! Prem «Desa el perfil» per guardar-la.');
});
$('#btn-profile-clear').addEventListener('click', () => { profPhoto = ''; renderProfile(); });
$('#btn-profile-save').addEventListener('click', () => {
  const name = $('#profile-name').value.trim();
  if (!name) { showToast('Escriu un nom per al perfil.'); $('#profile-name').focus(); return; }
  const p = profEditId ? profiles.update(profEditId, { name, photo: profPhoto }) : profiles.create(name, profPhoto);
  if (!p) { showToast('No s\'ha pogut desar. Esborra un perfil o prova una foto més petita.', 4200); return; }
  profEditId = p.id;
  profiles.setActive(p.id);
  refreshProfileUI(); renderProfile();
  sfx.good();
  showToast('Perfil desat!');
});
refreshProfileUI();

// El punter tambe fa de "moviment" (per jugar sense camera o provar).
window.addEventListener('pointermove', (e) => {
  if ((state.screen !== 'game' || state.phase !== 'playing') && state.screen !== 'brief') return;
  if (e.target && e.target.closest && e.target.closest('button')) return;
  motion.pulse(e.clientX, e.clientY, 0.95, e.pointerType === 'mouse' ? 46 : 58);
}, { passive: true });
window.addEventListener('pointerdown', (e) => {
  wakeAudio();
  if (state.screen !== 'game' || state.phase !== 'playing') return;
  if (e.target && e.target.closest && e.target.closest('button')) return;
  motion.pulse(e.clientX, e.clientY, 1, e.pointerType === 'mouse' ? 56 : 64);
}, { passive: true });

/* ---------- Fletxes del comandament: moure el focus sense haver de fer scroll ---------- */
const FOCUS_SEL = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
function focusScope() {
  const mh = $('#modal-help'), mq = $('#modal-qr');
  if (mh && !mh.hidden) return mh;
  if (mq && !mq.hidden) return mq;
  return $('.screen.active');
}
function focusables() {
  const scope = focusScope();
  if (!scope) return [];
  return $$(FOCUS_SEL, scope).filter((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  });
}
function moveFocus(dx, dy) {
  const list = focusables();
  if (!list.length) return false;
  const cur = list.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) { list[0].focus({ preventScroll: true }); return true; }
  const r0 = cur.getBoundingClientRect();
  const cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
  let best = null, bestScore = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const ox = x - cx, oy = y - cy;
    const primary = dx ? ox * dx : oy * dy;
    const perp = dx ? Math.abs(oy) : Math.abs(ox);
    if (primary < 4 || perp > primary * 2.2 + 220) continue;
    const score = primary + perp * 2.2;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (!best) return false;
  best.focus({ preventScroll: true });
  best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  return true;
}
window.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (!d) return;
  const a = document.activeElement;
  if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
  if (state.screen === 'game' && state.phase === 'playing') return;
  if (moveFocus(d[0], d[1])) e.preventDefault();
});
// Dins d'una finestra emergent (ajuda, QR), el Tabulador no en surt mai.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const mh = $('#modal-help'), mq = $('#modal-qr');
  const open = (mh && !mh.hidden) ? mh : (mq && !mq.hidden) ? mq : null;
  if (!open) return;
  const list = focusables();
  if (!list.length) return;
  const first = list[0], last = list[list.length - 1];
  const inside = open.contains(document.activeElement);
  if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
});

// Si el focus canvia (ratoli, ma virtual, Tabulador), l'element queda sempre a la vista.
document.addEventListener('focusin', (e) => {
  const el = e.target;
  if (!el || !el.matches || !el.matches(FOCUS_SEL)) return;
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
});

window.addEventListener('keydown', (e) => {
  wakeAudio();
  if ((e.key === 'p' || e.key === 'P') && state.screen === 'game') {
    if (state.paused) resumeGame(); else pauseGame();
    return;
  }
  if (e.key === 'Escape') {
    if (!$('#modal-qr').hidden) { closeQrScanner(); return; }
    if (!$('#modal-help').hidden) { $('#modal-help').hidden = true; return; }
    if (state.screen === 'game' && state.paused) { resumeGame(); return; }
    if (state.screen === 'game') quitGame();
    else if (state.screen === 'brief') closeBrief();
    else if (state.screen === 'tv') switchToSolo();
    else if (state.screen === 'results') backToMenu();
    else if (state.screen === 'profile' || state.screen === 'ranking') closeProfileOrRanking();
    return;
  }
  if (state.screen === 'menu' && /^[1-9]$/.test(e.key)) {
    const g = menuOrder[Number(e.key) - 1];
    if (g) { if (state.mode === 'tv' && state.tvStatus !== 'live') return; openBrief(g); }
  }
});

motion.attach(video);
motion.setSensitivity(settings.sens);

// Mode online supervisat: qui obre una partida des d'una sessio, hi envia la puntuacio.
online.init({
  games: GAMES,
  isBlocked: () => state.mode === 'tv' && state.tvStatus !== 'live',
  toast: showToast,
  openGame: (gameId, secs) => {
    const def = GAMES.find((g) => g.id === gameId);
    if (!def) { showToast('Aquest joc no existeix.'); return; }
    settings.duration = DURATIONS.includes(Number(secs)) ? Number(secs) : 45;
    try { localStorage.setItem('poptoy.duration', String(settings.duration)); } catch (e) { /* ignore */ }
    updateDurUI(); buildMenu();
    openBrief(def);
  }
});

// A la web (no dins l'app), el service worker permet instal·lar-la i jugar sense internet.
if (!IS_APP && 'serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

buildMenu();
updateModeUI();
updateDailyBtn();

// A Google TV l'app comença directament en mode TV: només el QR per vincular el mòbil.
if (isTvDevice()) switchToTv();
