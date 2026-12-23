/* Perfils locals: nom, foto i millors punts per joc. Tot es queda a l'aparell. */
const KEY = 'poptoy.profiles.v2';
const ACTIVE = 'poptoy.active.v2';
const MAX = 12;

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const a = JSON.parse(raw);
    return Array.isArray(a) ? a.map(norm) : [];
  } catch (e) { return []; }
}
function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); return true; }
  catch (e) { return false; }
}
function norm(p) {
  return {
    id: String(p.id || ''),
    name: String(p.name || 'Jugador').slice(0, 14),
    photo: typeof p.photo === 'string' ? p.photo : '',
    scores: p.scores && typeof p.scores === 'object' ? p.scores : {}
  };
}
function uid() { return 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }

export const profiles = {
  list() { return read().filter((p) => p.id); },
  active() {
    const l = read().filter((p) => p.id);
    if (!l.length) return null;
    let id = null;
    try { id = localStorage.getItem(ACTIVE); } catch (e) { /* ignore */ }
    return l.find((p) => p.id === id) || l[0];
  },
  setActive(id) { try { localStorage.setItem(ACTIVE, String(id)); } catch (e) { /* ignore */ } },
  create(name, photo) {
    const l = read().filter((p) => p.id);
    if (l.length >= MAX) return null;
    const p = { id: uid(), name: String(name || 'Jugador').slice(0, 14), photo: photo || '', scores: {} };
    l.push(p);
    if (!write(l)) return null;
    this.setActive(p.id);
    return p;
  },
  update(id, patch) {
    const l = read().filter((p) => p.id);
    const p = l.find((x) => x.id === id);
    if (!p) return null;
    if (patch.name != null) p.name = String(patch.name).slice(0, 14);
    if (patch.photo != null) p.photo = String(patch.photo);
    return write(l) ? p : null;
  },
  remove(id) {
    const l = read().filter((p) => p.id && p.id !== id);
    write(l);
    if (this.active() && this.active().id === id) this.setActive(l[0] ? l[0].id : '');
  },
  // Els punts es guarden per joc i durada: "bubbles@30", "bubbles@45"...
  // Els punts antics (sense @) eren de 45 s i es continuen fent servir com a tals.
  scoreOf(p, gameId, secs = 45) {
    if (!p || !p.scores) return 0;
    const v = p.scores[gameId + '@' + secs];
    if (v != null) return Number(v) || 0;
    if (secs === 45) return Number(p.scores[gameId]) || 0;
    return 0;
  },
  totalOf(p, secs = 45) {
    if (!p || !p.scores) return 0;
    let n = 0;
    for (const [k, v] of Object.entries(p.scores)) {
      const at = k.lastIndexOf('@');
      const d = at >= 0 ? Number(k.slice(at + 1)) : 45;
      if (d === secs) n += Number(v) || 0;
    }
    return n;
  },
  addScore(id, gameId, score, secs = 45) {
    const l = read().filter((p) => p.id);
    const p = l.find((x) => x.id === id);
    if (!p || !(score > 0)) return false;
    const prev = this.scoreOf(p, gameId, secs);
    if (score <= prev) return false;
    p.scores[gameId + '@' + secs] = Math.floor(score);
    if (secs === 45) p.scores[gameId] = p.scores[gameId + '@' + secs];
    write(l);
    return true;
  },
  top(gameId, secs = 45) {
    return this.list()
      .map((p) => ({ profile: p, points: gameId ? this.scoreOf(p, gameId, secs) : this.totalOf(p, secs) }))
      .filter((r) => r.points > 0)
      .sort((a, b) => b.points - a.points)
      .slice(0, 10);
  }
};
