/* Connexio mobil <-> TV: senyals per long-poll al servidor local + WebRTC per al video. */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function genCode() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 4; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
}

export class Signaling {
  constructor(room, peer, role) {
    this.room = room; this.peer = peer; this.role = role;
    this.active = true;
    this.abort = new AbortController();
  }
  async send(to, msg) {
    try {
      await fetch(`/api/signal?room=${encodeURIComponent(this.room)}&from=${encodeURIComponent(this.peer)}&to=${encodeURIComponent(to)}`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(msg) });
    } catch (e) { /* es torna a provar amb el seguent poll */ }
  }
  async pollLoop({ onMessages, onPeers }) {
    while (this.active) {
      try {
        const r = await fetch(`/api/signal?room=${encodeURIComponent(this.room)}&peer=${encodeURIComponent(this.peer)}&role=${this.role}`,
          { signal: this.abort.signal, cache: 'no-store' });
        if (!this.active) break;
        if (r.ok) {
          const data = await r.json();
          if (data.messages && data.messages.length) onMessages && onMessages(data.messages);
          onPeers && onPeers(data.peers || { tv: [], phone: [] });
        } else await sleep(1200);
      } catch (e) {
        if (!this.active) break;
        await sleep(900);
      }
    }
  }
  close() {
    this.active = false;
    try { this.abort.abort(); } catch (e) { /* ignore */ }
  }
}

/* Costat TV: rep l'oferta del mobil, contesta i mostra el seu video. */
export class TvLink {
  constructor({ onStatus, onStream } = {}) {
    this.onStatus = onStatus || (() => {});
    this.onStream = onStream || (() => {});
    this.sig = null; this.pc = null; this.peerId = null;
    this.icePending = new Map();
    this.status = 'idle';
  }
  open(room) {
    this.close();
    this.sig = new Signaling(room, 'tv', 'tv');
    this.sig.pollLoop({
      onMessages: (msgs) => { for (const m of msgs) this.handleMessage(m); }
    });
    this.setStatus('waiting');
  }
  close() {
    if (this.sig) { this.sig.close(); this.sig = null; }
    this.dropPc();
    this.peerId = null; this.icePending.clear();
    this.status = 'idle';
  }
  setStatus(s) {
    if (this.status === s) return;
    this.status = s; this.onStatus(s);
  }
  dropPc() {
    if (this.pc) {
      try {
        this.pc.onconnectionstatechange = null; this.pc.ontrack = null; this.pc.onicecandidate = null;
        this.pc.close();
      } catch (e) { /* ignore */ }
      this.pc = null;
    }
  }
  async handleMessage(msg) {
    if (!msg || !msg.from) return;
    if (msg.type === 'offer' && msg.sdp) await this.handleOffer(msg.from, msg.sdp);
    else if (msg.type === 'ice' && msg.candidate) {
      const pc = this.pc;
      if (pc && msg.from === this.peerId && pc.remoteDescription && pc.remoteDescription.type) {
        try { await pc.addIceCandidate(msg.candidate); } catch (e) { /* ignore */ }
      } else {
        const arr = this.icePending.get(msg.from) || [];
        arr.push(msg.candidate); this.icePending.set(msg.from, arr);
      }
    }
  }
  async handleOffer(from, sdp) {
    this.dropPc();
    this.peerId = from;
    this.setStatus('connecting');
    const pc = new RTCPeerConnection({ iceServers: [] });
    this.pc = pc;
    pc.ontrack = (e) => {
      if (this.pc !== pc) return;
      const stream = (e.streams && e.streams[0]) ? e.streams[0] : new MediaStream([e.track]);
      this.onStream(stream);
    };
    pc.onicecandidate = (e) => {
      if (e.candidate && this.pc === pc && this.sig) this.sig.send(from, { type: 'ice', candidate: e.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      const s = pc.connectionState;
      if (s === 'connected') this.setStatus('live');
      else if (s === 'failed' || s === 'closed') this.lost(pc);
      else if (s === 'disconnected') {
        setTimeout(() => { if (this.pc === pc && pc.connectionState !== 'connected') this.lost(pc); }, 2500);
      }
    };
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp });
      const pend = this.icePending.get(from) || []; this.icePending.delete(from);
      for (const c of pend) { try { await pc.addIceCandidate(c); } catch (e) { /* ignore */ } }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      // Cua de reproduccio minima: el video surt a la TV el mes aviat possible.
      for (const r of pc.getReceivers()) {
        try { r.jitterBufferTarget = 0; } catch (e) { /* ignore */ }
        try { r.playoutDelayHint = 0; } catch (e) { /* ignore */ }
      }
      if (this.pc !== pc) return;
      if (this.sig) this.sig.send(from, { type: 'answer', sdp: pc.localDescription.sdp });
    } catch (err) {
      console.warn('[PopToy] error amb l\'oferta', err);
      this.lost(pc);
    }
  }
  lost(pc) {
    if (pc && this.pc !== pc) return;
    this.dropPc(); this.peerId = null;
    this.onStream(null);
    this.setStatus('waiting');
  }
}
