/* PopToy - aplicacio principal: menu, camera, modes (aqui / TV + mobil), bucle de joc, resultats. */
import { sfx } from './audio.js';
import { octopusSVG } from './octopus.js';
import { Motion } from './motion.js';
import { Particles, clamp, rand, pick } from './util.js';
import { GAMES } from './games/index.js';
import { TvLink, genCode } from './net.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const video = $('#video');
const canvas = $('#overlay');
const ctx = canvas.getContext('2d');
const motion = new Motion(video);
const particles = new Particles();
const view = { w: 1, h: 1, dpr: 1 };

const state = {
  mode: 'solo', screen: 'menu',
  room: null, tv: null, tvStatus: 'idle', tvInfo: null,
  stream: null,
  gameDef: null, game: null, phase: 'idle', timer: 0, elapsed: 0,
  score: 0, lives: Infinity, maxLives: 0,
  last: 0, cdT: 0, cdLast: 99,
  toastT: null, coachT: null
};

const api = {
  motion, particles, sfx,
  get W() { return view.w; },
  get H() { return view.h; },
  say(text, mood = 'happy', ms = 2400) { coachSay(text, mood, ms); },
  addScore(n) { state.score += n; $('#hud-score').textContent = Math.floor(state.score); },
  setLives(n) {
    state.lives = n;
    if (n > state.maxLives) state.maxLives = n;
    renderLives();
  },
  setObjective(text) { $('#hud-objective').textContent = text; },
  finish() { if (state.phase === 'playing') finishGame('lives'); }
};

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
  const b = el.querySelector('.bubble');
  if (b && text != null) {
    b.textContent = text;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  }
}
function coachSay(text, mood = 'happy', ms = 2400) {
  const c = $('#coach');
  setMascot(c, mood, text);
  clearTimeout(state.coachT);
  if (ms > 0) state.coachT = setTimeout(() => { if (c.dataset.mood !== 'happy') c.dataset.mood = 'happy'; }, ms);
}
function showScreen(name) {
  state.screen = name;
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
  $('#bg-bubbles').style.display = name === 'game' ? 'none' : '';
}
function bestOf(id) { return Number(localStorage.getItem('poptoy.best.' + id) || 0); }
function setBest(id, v) { try { localStorage.setItem('poptoy.best.' + id, String(v)); } catch (e) { /* ignore */ } }

/* ---------- Mascotes i decoracio ---------- */
$$('.mascot-art').forEach((el) => { el.innerHTML = octopusSVG(); });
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
function buildMenu() {
  const grid = $('#menu-games');
  grid.innerHTML = '';
  GAMES.forEach((g, i) => {
    const best = bestOf(g.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'game-card';
    btn.style.setProperty('--accent', g.color);
    btn.innerHTML = `<div class="card-icon">${g.emoji}</div><h3>${g.title}</h3><p>${g.tagline}</p>` +
      `<div class="card-meta"><span>⏱ ${g.duration} s</span><span class="card-best">${best ? '🏆 ' + best : '🆕 Sense rècord'}</span></div><kbd>${i + 1}</kbd>`;
    btn.addEventListener('click', () => { sfx.unlock(); startGame(g); });
    grid.appendChild(btn);
  });
}

function updateModeUI() {
  $$('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.mode));
  const hint = $('#mode-hint');
  if (state.mode === 'solo') {
    hint.textContent = 'La càmera del dispositiu s\'activarà quan triïs un joc. Posa\'t davant la pantalla i mou-te!';
  } else {
    hint.textContent = state.tvStatus === 'live'
      ? `📱 Mòbil connectat! Sala ${state.room}. Tria un joc amb el comandament o el ratolí.`
      : 'Connecta el mòbil com a càmera per començar.';
  }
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
async function switchToTv() {
  if (state.mode === 'tv') return;
  if (location.hostname === 'appassets.androidplatform.net') {
    showToast('Des de l\'app de la TV: prem la tecla MENU del comandament i escriu l\'adreca del servidor de casa per jugar amb el mòbil.', 6000);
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
}
function onTvStream(stream) {
  if (stream) {
    video.srcObject = stream;
    video.play().catch(() => {});
    motion.reset();
  } else {
    video.srcObject = null;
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
    if (state.screen === 'menu') {
      showScreen('tv');
      showToast('S\'ha desconnectat el mòbil. Torna a obrir la càmera al mòbil.');
    }
  }
}

/* ---------- Mida del canvas ---------- */
function resize() {
  const w = innerWidth, h = innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  view.w = w; view.h = h; view.dpr = dpr;
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  motion.setViewport(w, h);
}
window.addEventListener('resize', resize);
resize();

/* ---------- Bucle de joc ---------- */
function setCountdown(text, cls) {
  const el = $('#countdown');
  el.textContent = text;
  el.className = 'countdown ' + (cls || '');
  void el.offsetWidth;
}
function renderLives() {
  const el = $('#hud-lives');
  if (state.maxLives <= 0) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  let html = '';
  for (let i = 0; i < state.maxLives; i++) html += `<span class="heart${i < state.lives ? '' : ' off'}">♥</span>`;
  el.innerHTML = html;
}

function frame(ts) {
  requestAnimationFrame(frame);
  if (state.screen !== 'game' || !state.game) { state.last = ts; return; }
  const dt = clamp((ts - state.last) / 1000, 0, 0.05);
  state.last = ts;
  const paused = state.mode === 'tv' && state.tvStatus !== 'live';
  if (!paused) {
    motion.update(dt);
    particles.update(dt);
    if (state.phase === 'countdown') {
      state.cdT -= dt;
      const n = Math.ceil(state.cdT);
      if (n !== state.cdLast && n >= 1 && n <= 3) { state.cdLast = n; setCountdown(String(n), 'num'); sfx.beep(); }
      if (state.cdT <= 0) {
        state.phase = 'playing';
        setCountdown('Ja!', 'go');
        sfx.go();
        motion.reset();
        setTimeout(() => { if (state.phase === 'playing') { const c = $('#countdown'); c.className = 'countdown hidden'; c.textContent = ''; } }, 600);
      }
    } else if (state.phase === 'playing') {
      state.elapsed += dt;
      state.timer -= dt;
      try { state.game.update(dt); } catch (e) { console.error(e); finishGame('error'); }
      if (state.phase === 'playing') {
        if (state.timer <= 0) finishGame('time');
        else $('#hud-timer-fill').style.width = (clamp(state.timer / state.gameDef.duration, 0, 1) * 100) + '%';
      }
    }
  }
  ctx.clearRect(0, 0, view.w, view.h);
  try { state.game.draw(ctx, view.w, view.h); } catch (e) { /* ignore draw errors on tiny frames */ }
  particles.draw(ctx);
}
requestAnimationFrame(frame);

/* ---------- Inici i fi de joc ---------- */
async function startGame(def) {
  if (state.mode === 'tv' && state.tvStatus !== 'live') {
    showScreen('tv'); updateModeUI();
    return;
  }
  sfx.unlock();
  particles.clear();
  state.gameDef = def; state.game = null;
  state.score = 0; state.timer = def.duration; state.elapsed = 0;
  state.lives = Infinity; state.maxLives = 0;
  $('#hud-score').textContent = '0';
  $('#hud-objective').textContent = '';
  $('#hud-timer-fill').style.width = '100%';
  $('#countdown').className = 'countdown hidden';
  $('#tv-overlay').hidden = !(state.mode === 'tv' && state.tvStatus !== 'live');
  renderLives();
  showScreen('game');
  if (state.mode === 'solo') await ensureLocalCamera();
  motion.reset();
  motion.setSensitivity(settings.sens);
  try {
    state.game = def.create(api);
  } catch (e) {
    console.error(e);
    showToast('No s\'ha pogut iniciar el joc.');
    showScreen('menu');
    return;
  }
  state.phase = 'countdown';
  state.cdT = 3.2; state.cdLast = 99;
  coachSay(def.howto, 'happy', 5200);
  state.last = performance.now();
}

function finishGame() {
  if (state.phase === 'over') return;
  state.phase = 'over';
  $('#countdown').className = 'countdown hidden';
  const def = state.gameDef;
  const score = Math.max(0, Math.floor(state.score));
  let stars = 0;
  for (const th of def.stars) if (score >= th) stars++;
  const prevBest = bestOf(def.id);
  const isBest = score > prevBest;
  if (isBest) setBest(def.id, score);

  $('#results-title').textContent = ['Ho has intentat!', 'Bona feina!', 'Molt bé!', 'Espectacular!'][stars];
  $('#results-score').textContent = String(score);
  const starsEl = $('#results-stars');
  starsEl.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const s = document.createElement('span');
    s.className = 'star' + (i < stars ? ' on' : '');
    s.textContent = '★';
    s.style.animationDelay = (0.15 + i * 0.2) + 's';
    starsEl.appendChild(s);
  }
  $('#results-best').textContent = (isBest && score > 0)
    ? `🎉 Nou rècord! Abans eren ${prevBest} punts.`
    : `🏆 Rècord: ${Math.max(prevBest, score)} punts`;

  const mood = stars >= 1 ? 'cheer' : 'happy';
  const line = stars === 3 ? 'Uau! Ets una màquina! Tres estrelles!'
    : stars === 2 ? pick(['Molt bé! Quasi ho tens perfecte!', 'Quin ritme! M\'encanta!'])
    : stars === 1 ? pick(['Bona feina! Segueix així!', 'Ho has fet genial!'])
    : pick(['Ho has intentat! La propera anirà millor.', 'No et rendeixis! Torna-ho a provar!']);
  setMascot($('#results-mascot'), mood, line);
  if (stars >= 2) sfx.cheer(); else sfx.good();
  buildMenu();
  showScreen('results');
}

function quitGame() {
  state.game = null; state.phase = 'idle';
  particles.clear();
  $('#countdown').className = 'countdown hidden';
  $('#tv-overlay').hidden = true;
  if (state.mode === 'tv' && state.tvStatus !== 'live') showScreen('tv'); else showScreen('menu');
  updateModeUI();
}
function backToMenu() {
  state.game = null; state.phase = 'idle';
  particles.clear();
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
  // petit segell amb en Pop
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

/* ---------- Entrades ---------- */
$$('.mode-btn').forEach((b) => b.addEventListener('click', () => {
  sfx.unlock();
  if (b.dataset.mode === 'tv') switchToTv(); else switchToSolo();
}));

const settings = { sens: 1 };
try { settings.sens = clamp(parseFloat(localStorage.getItem('poptoy.sens') || '1') || 1, 0.6, 1.6); } catch (e) { /* ignore */ }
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

function updateSoundBtn() { $('#btn-sound').textContent = sfx.muted ? '🔇 So apagat' : '🔊 So activat'; }
updateSoundBtn();
$('#btn-sound').addEventListener('click', () => {
  sfx.unlock();
  sfx.setMuted(!sfx.muted);
  try { localStorage.setItem('poptoy.muted', sfx.muted ? '1' : '0'); } catch (e) { /* ignore */ }
  updateSoundBtn();
  if (!sfx.muted) sfx.pop(40);
});

$('#btn-help').addEventListener('click', () => { $('#modal-help').hidden = false; });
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
$('#btn-again').addEventListener('click', () => { if (state.gameDef) startGame(state.gameDef); });
$('#btn-photo').addEventListener('click', takePhoto);
$('#btn-menu').addEventListener('click', backToMenu);

// El punter tambe fa de "moviment" (per jugar sense camera o provar).
window.addEventListener('pointermove', (e) => {
  if (state.screen !== 'game' || state.phase !== 'playing') return;
  if (e.target && e.target.closest && e.target.closest('button')) return;
  motion.pulse(e.clientX, e.clientY, 0.95, e.pointerType === 'mouse' ? 46 : 58);
}, { passive: true });
window.addEventListener('pointerdown', (e) => {
  if (state.screen !== 'game' || state.phase !== 'playing') return;
  if (e.target && e.target.closest && e.target.closest('button')) return;
  motion.pulse(e.clientX, e.clientY, 1, e.pointerType === 'mouse' ? 56 : 64);
}, { passive: true });

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!$('#modal-help').hidden) { $('#modal-help').hidden = true; return; }
    if (state.screen === 'game') quitGame();
    else if (state.screen === 'tv') switchToSolo();
    else if (state.screen === 'results') backToMenu();
    return;
  }
  if (state.screen === 'menu' && /^[1-9]$/.test(e.key)) {
    const g = GAMES[Number(e.key) - 1];
    if (g) { if (state.mode === 'tv' && state.tvStatus !== 'live') return; sfx.unlock(); startGame(g); }
  }
});

motion.attach(video);
motion.setSensitivity(settings.sens);
buildMenu();
updateModeUI();
