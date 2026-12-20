/* Sons sintetitzats amb WebAudio (sense fitxers externs). */
class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try { this.muted = localStorage.getItem('poptoy.muted') === '1'; } catch (e) { /* ignore */ }
  }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { try { this.ctx = new AC(); } catch (e) { this.ctx = null; } }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  setMuted(m) { this.muted = !!m; }
  tone({ freq = 440, freq2 = null, dur = 0.15, type = 'sine', vol = 0.18, delay = 0 }) {
    if (this.muted || !this.ctx) return;
    try {
      const c = this.ctx, t0 = c.currentTime + delay;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0);
      if (freq2) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq2), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(c.destination);
      o.start(t0); o.stop(t0 + dur + 0.04);
    } catch (e) { /* ignore */ }
  }
  pop(size = 40) { this.tone({ freq: 820 - size * 4, freq2: 1300 - size * 3, dur: 0.09, type: 'sine', vol: 0.2 }); }
  bounce() { this.tone({ freq: 300, freq2: 620, dur: 0.12, type: 'triangle', vol: 0.22 }); }
  hit() { this.tone({ freq: 520, freq2: 180, dur: 0.12, type: 'square', vol: 0.1 }); this.tone({ freq: 900, dur: 0.06, type: 'sine', vol: 0.14 }); }
  star() { [880, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'sine', vol: 0.16, delay: i * 0.06 })); }
  good() { [523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.16, type: 'triangle', vol: 0.16, delay: i * 0.09 })); }
  cheer() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'triangle', vol: 0.16, delay: i * 0.09 })); }
  bad() { this.tone({ freq: 240, freq2: 110, dur: 0.3, type: 'sawtooth', vol: 0.1 }); }
  beep() { this.tone({ freq: 660, dur: 0.1, type: 'square', vol: 0.08 }); }
  go() { this.tone({ freq: 990, dur: 0.28, type: 'square', vol: 0.1 }); }
  cmdMove() { this.tone({ freq: 700, freq2: 1050, dur: 0.16, type: 'triangle', vol: 0.18 }); }
  cmdFreeze() { this.tone({ freq: 520, freq2: 330, dur: 0.22, type: 'sine', vol: 0.2 }); }
}
export const sfx = new Sfx();
