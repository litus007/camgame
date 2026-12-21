/* Mobil com a camera: envia el video a la TV per WebRTC. */
import { Signaling } from './net.js';

const $ = (s) => document.querySelector(s);
const qs = new URLSearchParams(location.search);
let room = (qs.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
let stream = null, facing = 'user';
let sig = null, pc = null, icePending = [], retryTimer = null, live = false, starting = false;
let wakeLock = null;

const pv = $('#pv');
const topbar = $('#topbar');
const statusEl = $('#status');
const errEl = $('#err');
const peerId = 'ph-' + Math.random().toString(36).slice(2, 8);

function setStatus(text, st) {
  statusEl.textContent = text;
  topbar.dataset.state = st || 'wait';
}
function showError(msg) {
  errEl.textContent = msg || '';
  errEl.hidden = !msg;
}
async function keepAwake() {
  try { if ('wakeLock' in navigator && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ignore */ }
}

async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Aquest navegador no permet usar la càmera. Cal obrir la pàgina amb una adreça https.');
  }
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } }
  });
  // Prioritat al moviment i als fotogrames: menys retras a la TV.
  for (const t of stream.getVideoTracks()) {
    try { if ('contentHint' in t) t.contentHint = 'motion'; } catch (e) { /* ignore */ }
  }
  pv.srcObject = stream;
  pv.classList.toggle('mirror', facing === 'user');
  await pv.play().catch(() => {});
}

async function begin() {
  if (starting) return;
  showError('');
  if (room.length !== 4) {
    const inp = $('#room-input');
    room = (inp.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (room.length !== 4) { showError('Escriu el codi de 4 lletres que surt a la TV.'); inp.focus(); return; }
  }
  starting = true;
  try { await startCamera(); }
  catch (err) {
    starting = false;
    console.warn(err);
    showError(err && err.name === 'NotAllowedError'
      ? 'No has donat permís a la càmera. Activa\'l i torna-ho a provar.'
      : (err && err.message) || 'No s\'ha pogut obrir la càmera.');
    return;
  }
  starting = false;
  try { localStorage.setItem('poptoy.room', room); } catch (e) { /* ignore */ }
  try { history.replaceState(null, '', '?room=' + room); } catch (e) { /* ignore */ }
  $('#veil').hidden = true;
  topbar.hidden = false;
  $('#controls').hidden = false;
  $('#hint').hidden = false;
  connect();
  keepAwake();
}

function connect() {
  if (sig) sig.close();
  sig = new Signaling(room, peerId, 'phone');
  sig.pollLoop({ onMessages: (msgs) => { for (const m of msgs) onMessage(m); } });
  offer();
}

function cleanupPc() {
  if (pc) {
    try { pc.onconnectionstatechange = null; pc.onicecandidate = null; pc.close(); } catch (e) { /* ignore */ }
    pc = null;
  }
  icePending = [];
}

async function offer() {
  if (!stream || !sig) return;
  cleanupPc();
  clearTimeout(retryTimer);
  const conn = new RTCPeerConnection({ iceServers: [] });
  pc = conn;
  stream.getTracks().forEach((t) => conn.addTrack(t, stream));
  conn.onicecandidate = (e) => {
    if (e.candidate && pc === conn && sig) sig.send('tv', { type: 'ice', candidate: e.candidate.toJSON() });
  };
  conn.onconnectionstatechange = () => {
    if (pc !== conn) return;
    const s = conn.connectionState;
    if (s === 'connected') {
      live = true;
      clearTimeout(retryTimer);
      setStatus('Connectat! El joc es veu a la TV.', 'ok');
    } else if (s === 'failed' || s === 'disconnected' || s === 'closed') {
      scheduleRetry();
    }
  };
  setStatus('Connectant amb la TV…', 'wait');
  try {
    const o = await conn.createOffer();
    await conn.setLocalDescription(o);
    // Limit de bits i prioritat als fotogrames (menys cua i menys retras).
    for (const snd of conn.getSenders()) {
      if (!snd.track || snd.track.kind !== 'video') continue;
      try {
        const p = snd.getParameters();
        if (p.encodings && p.encodings.length) {
          p.encodings[0].maxBitrate = 1500000;
          p.encodings[0].maxFramerate = 30;
        }
        p.degradationPreference = 'maintain-framerate';
        await snd.setParameters(p);
      } catch (e) { /* ignore */ }
    }
    if (sig) sig.send('tv', { type: 'offer', sdp: conn.localDescription.sdp });
  } catch (e) {
    console.warn(e);
    scheduleRetry();
    return;
  }
  retryTimer = setTimeout(() => {
    if (pc === conn && conn.connectionState !== 'connected') {
      setStatus('No trobo la TV. Torno a provar…', 'bad');
      offer();
    }
  }, 7000);
}

function scheduleRetry() {
  if (!sig || !stream) return;
  live = false;
  setStatus('S\'ha perdut la connexió. Reconnectant…', 'bad');
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => { if (!live) offer(); }, 1800);
}

async function onMessage(m) {
  if (!m || !m.from) return;
  const conn = pc;
  if (!conn) return;
  if (m.type === 'answer' && m.sdp) {
    try {
      if (conn.remoteDescription) return;
      await conn.setRemoteDescription({ type: 'answer', sdp: m.sdp });
      const pend = icePending.splice(0);
      for (const c of pend) { try { await conn.addIceCandidate(c); } catch (e) { /* ignore */ } }
    } catch (e) { console.warn('[camera] answer', e); }
  } else if (m.type === 'ice' && m.candidate) {
    if (conn.remoteDescription && conn.remoteDescription.type) {
      try { await conn.addIceCandidate(m.candidate); } catch (e) { /* ignore */ }
    } else icePending.push(m.candidate);
  }
}

$('#btn-go').addEventListener('click', begin);
$('#room-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') begin(); });

$('#btn-flip').addEventListener('click', async () => {
  facing = facing === 'user' ? 'environment' : 'user';
  try {
    await startCamera();
    if (pc && live) {
      const track = stream.getVideoTracks()[0];
      for (const s of pc.getSenders()) if (s.track && s.track.kind === 'video') await s.replaceTrack(track);
    } else offer();
  } catch (e) { showError('No s\'ha pogut girar la càmera.'); }
});

$('#btn-full').addEventListener('click', () => {
  const el = document.documentElement;
  if (document.fullscreenElement) document.exitFullscreen && document.exitFullscreen();
  else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    keepAwake();
    if (stream && !live) offer();
  }
});

window.addEventListener('pagehide', () => {
  try { navigator.sendBeacon(`/api/leave?room=${encodeURIComponent(room)}&peer=${encodeURIComponent(peerId)}`); } catch (e) { /* ignore */ }
});

(function init() {
  const box = $('#room-box'), inp = $('#room-input');
  if (room.length === 4) {
    box.hidden = true;
  } else {
    box.hidden = false;
    try { const last = localStorage.getItem('poptoy.room'); if (last) inp.value = last; } catch (e) { /* ignore */ }
    inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });
    inp.focus();
  }
})();

// Si s'arriba des del QR de la TV (go=1), s'engega la camera i es connecta tot sol.
if ((qs.get('go') === '1' || qs.get('auto') === '1') && room.length === 4) {
  setTimeout(() => { begin(); }, 250);
}
