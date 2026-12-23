'use strict';
/* PopToy - servidor local: fitxers estatics + senyals (long-poll) per connectar mobil i TV. */
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const zlib = require('node:zlib');
const { spawnSync } = require('node:child_process');

const ROOT = __dirname;
let PORT = Number(process.env.PORT) || 3000;
const CERT_DIR = path.join(ROOT, 'certs');
const POLL_HOLD = 12000;
const PEER_TTL = 30000;

// Text que es pot comprimir i quins fitxers es poden tornar a validar amb ETag.
const COMPRESS_EXT = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt']);
const gzCache = new Map();

// Capcaleres de seguretat per a la web servida des d'aquest servidor local.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; font-src 'self' data:; connect-src 'self' https://*.supabase.co; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
const SEC_HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()'
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};

function lanIPs() {
  const out = [];
  const ifs = os.networkInterfaces();
  for (const name of Object.keys(ifs)) {
    for (const a of ifs[name] || []) {
      if (a.family === 'IPv4' && !a.internal) out.push(a.address);
    }
  }
  const score = (ip) => ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3;
  return out.sort((a, b) => score(a) - score(b));
}

function ensureCerts(ips) {
  const key = path.join(CERT_DIR, 'key.pem');
  const cert = path.join(CERT_DIR, 'cert.pem');
  if (fs.existsSync(key) && fs.existsSync(cert)) return true;
  try {
    fs.mkdirSync(CERT_DIR, { recursive: true });
    const san = ['DNS:localhost', 'IP:127.0.0.1', ...ips.map((ip) => 'IP:' + ip)].join(',');
    const r = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '825',
      '-keyout', key, '-out', cert, '-subj', '/CN=PopToy', '-addext', 'subjectAltName=' + san], { stdio: 'ignore' });
    return r.status === 0 && fs.existsSync(key) && fs.existsSync(cert);
  } catch (e) {
    return false;
  }
}

/* ---------- Senyals ---------- */
const rooms = new Map();

function normRoom(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); }
function clean(v) { return String(v || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40); }
function getRoom(id) { let r = rooms.get(id); if (!r) { r = { peers: new Map() }; rooms.set(id, r); } return r; }
function touchPeer(room, id, role) {
  let p = room.peers.get(id);
  const r = role || (id === 'tv' ? 'tv' : 'phone');
  if (!p) { p = { id, role: r, lastSeen: Date.now(), queue: [], waiter: null, room }; room.peers.set(id, p); }
  else { if (role) p.role = role; p.lastSeen = Date.now(); p.room = room; }
  return p;
}
function peersList(room) {
  const tv = [], phone = [];
  for (const p of room.peers.values()) (p.role === 'tv' ? tv : phone).push(p.id);
  return { tv, phone };
}
function prune(room) {
  const now = Date.now(); let changed = false;
  for (const [id, p] of room.peers) {
    if (!p.waiter && now - p.lastSeen > PEER_TTL) { room.peers.delete(id); changed = true; }
  }
  return changed;
}
function endJson(res, code, obj) {
  try {
    if (res.writableEnded) return;
    res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, SEC_HEADERS));
    res.end(JSON.stringify(obj));
  } catch (e) { /* ignore */ }
}
function respondPeer(peer) {
  const w = peer.waiter; if (!w) return;
  peer.waiter = null; clearTimeout(w.timer);
  endJson(w.res, 200, { messages: peer.queue.splice(0), peers: peersList(peer.room) });
}
function wakeRoom(room, exceptId) {
  for (const p of room.peers.values()) { if (p.id === exceptId) continue; if (p.waiter) respondPeer(p); }
}

function handlePoll(req, res, url) {
  const roomId = normRoom(url.searchParams.get('room'));
  const peerId = clean(url.searchParams.get('peer'));
  if (!roomId || !peerId) return endJson(res, 400, { error: 'room and peer required' });
  const role = url.searchParams.get('role') === 'tv' ? 'tv' : 'phone';
  const room = getRoom(roomId);
  const changed = prune(room);
  const existed = room.peers.has(peerId);
  const peer = touchPeer(room, peerId, role);
  if (peer.waiter) {
    const old = peer.waiter; peer.waiter = null; clearTimeout(old.timer);
    endJson(old.res, 200, { messages: [], peers: peersList(room) });
  }
  if (!existed || changed) wakeRoom(room, peerId);
  if (peer.queue.length) return endJson(res, 200, { messages: peer.queue.splice(0), peers: peersList(room) });
  const timer = setTimeout(() => {
    if (peer.waiter && peer.waiter.res === res) {
      peer.waiter = null;
      endJson(res, 200, { messages: peer.queue.splice(0), peers: peersList(room) });
    }
  }, POLL_HOLD);
  peer.waiter = { res, timer };
  // Escoltem el tancament de la RESPOSTA (el client ha desconnectat), no el de la peticio.
  res.on('close', () => {
    if (peer.waiter && peer.waiter.res === res) { clearTimeout(peer.waiter.timer); peer.waiter = null; }
  });
}

function handleSignalPost(req, res, url) {
  const roomId = normRoom(url.searchParams.get('room'));
  const from = clean(url.searchParams.get('from'));
  const to = clean(url.searchParams.get('to'));
  if (!roomId || !from || !to) return endJson(res, 400, { error: 'room, from and to required' });
  const room = getRoom(roomId);
  prune(room);
  const existed = room.peers.has(from);
  touchPeer(room, from, from === 'tv' ? 'tv' : 'phone');
  const target = touchPeer(room, to, to === 'tv' ? 'tv' : 'phone');
  if (!existed) wakeRoom(room, from);
  let body = '', size = 0;
  req.on('data', (chunk) => { size += chunk.length; if (size > 65536) { req.destroy(); return; } body += chunk; });
  req.on('end', () => {
    let msg;
    try { msg = JSON.parse(body || '{}'); } catch (e) { return endJson(res, 400, { error: 'bad json' }); }
    if (!msg || typeof msg !== 'object') return endJson(res, 400, { error: 'bad message' });
    if (to === 'tv' && msg.type === 'offer') target.queue = target.queue.filter((m) => m.type !== 'offer');
    target.queue.push(Object.assign({}, msg, { from }));
    respondPeer(target);
    endJson(res, 200, { ok: true });
  });
}

function handleLeave(req, res, url) {
  const roomId = normRoom(url.searchParams.get('room'));
  const peerId = clean(url.searchParams.get('peer'));
  const room = rooms.get(roomId);
  if (room && peerId) {
    const p = room.peers.get(peerId);
    if (p) {
      if (p.waiter) { const w = p.waiter; p.waiter = null; clearTimeout(w.timer); endJson(w.res, 200, { messages: [], peers: peersList(room) }); }
      room.peers.delete(peerId);
      wakeRoom(room, peerId);
    }
  }
  endJson(res, 200, { ok: true });
}

/* ---------- Estatics ---------- */
// Gzip la primera vegada i despres es guarda a memoria. Els fitxers porten ETag:
// si no canvien, el navegador rep un 304 molt mes rapid que tornar-los a baixar.
function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { rel = pathname; }
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No trobat');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const etag = 'W/"' + st.size.toString(16) + '-' + Math.floor(st.mtimeMs).toString(16) + '"';
    const headers = Object.assign({
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'ETag': etag,
      'Last-Modified': st.mtime.toUTCString()
    }, SEC_HEADERS);
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
    if (req.method === 'HEAD') { headers['Content-Length'] = st.size; res.writeHead(200, headers); res.end(); return; }
    const wantsGzip = COMPRESS_EXT.has(ext) && st.size > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (!wantsGzip) {
      headers['Content-Length'] = st.size;
      res.writeHead(200, headers);
      fs.createReadStream(file).pipe(res);
      return;
    }
    const key = file + '|' + etag;
    const sendGz = (buf) => {
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
      headers['Content-Length'] = buf.length;
      res.writeHead(200, headers);
      res.end(buf);
    };
    const cached = gzCache.get(key);
    if (cached) return sendGz(cached);
    fs.readFile(file, (e2, data) => {
      if (e2) { res.writeHead(500); res.end(); return; }
      zlib.gzip(data, (e3, gz) => {
        if (e3) { headers['Content-Length'] = data.length; res.writeHead(200, headers); res.end(data); return; }
        if (gzCache.size > 80) gzCache.clear();
        gzCache.set(key, gz);
        sendGz(gz);
      });
    });
  });
}

let USING_HTTPS = false;

function handler(req, res) {
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch (e) { res.writeHead(400); res.end(); return; }
  const p = url.pathname;
  if (p === '/api/info' && req.method === 'GET') {
    return endJson(res, 200, { ips: lanIPs(), port: PORT, proto: USING_HTTPS ? 'https' : 'http' });
  }
  if (p === '/api/signal') {
    if (req.method === 'POST') return handleSignalPost(req, res, url);
    if (req.method === 'GET') return handlePoll(req, res, url);
    return endJson(res, 405, { error: 'method not allowed' });
  }
  if (p === '/api/leave' && req.method === 'POST') return handleLeave(req, res, url);
  if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, p);
  res.writeHead(405); res.end();
}

const ips = lanIPs();
USING_HTTPS = ensureCerts(ips);
const server = USING_HTTPS
  ? https.createServer({ key: fs.readFileSync(path.join(CERT_DIR, 'key.pem')), cert: fs.readFileSync(path.join(CERT_DIR, 'cert.pem')) }, handler)
  : http.createServer(handler);

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') console.error(`El port ${PORT} ja esta ocupat. Prova: PORT=3001 bun server.js`);
  else console.error(err);
  process.exit(1);
});

server.listen(PORT, '0.0.0.0', () => {
  const actual = server.address();
  if (actual && actual.port) PORT = actual.port;
  const proto = USING_HTTPS ? 'https' : 'http';
  console.log('\n  PopToy en marxa!');
  console.log(`  En aquest aparell:   ${proto}://localhost:${PORT}`);
  for (const ip of ips) console.log(`  Des del mobil / TV:  ${proto}://${ip}:${PORT}`);
  if (!USING_HTTPS) console.log('  Avis: no s\'ha pogut crear el certificat HTTPS (cal openssl). La camera del mobil nomes funciona amb HTTPS.');
  console.log('  Prem Ctrl+C per aturar.\n');
});
