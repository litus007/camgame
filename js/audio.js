/* Sons i musica sintetitzats amb WebAudio (sense fitxers externs). */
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
  click() { this.tone({ freq: 720, freq2: 900, dur: 0.07, type: 'triangle', vol: 0.14 }); }
  swoosh() { this.tone({ freq: 320, freq2: 920, dur: 0.2, type: 'sine', vol: 0.1 }); }
  ready() { this.tone({ freq: 523, dur: 0.12, type: 'triangle', vol: 0.14 }); this.tone({ freq: 784, dur: 0.18, type: 'triangle', vol: 0.14, delay: 0.1 }); }
}

/* Música ambiental generativa: pads suaus, baix, arpegi amb eco i percussió molt lleu.
   Progression: Do - Sol - La m - Fa (4 compassos, 100 ppm). */
const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);

class Music {
  constructor() {
    this.running = false; this.timer = null; this.step = 0; this.nextT = 0;
    this.gain = null; this.delay = null;
    this.enabled = true; this.volume = 0.6;
    try {
      this.enabled = localStorage.getItem('poptoy.music') !== '0';
      const v = parseFloat(localStorage.getItem('poptoy.musicVol') || '0.6');
      if (!isNaN(v)) this.volume = Math.max(0, Math.min(1, v));
    } catch (e) { /* ignore */ }
    this.STEP = 60 / 100 / 2; // corxeres a 100 ppm
    this.CHORDS = [
      { root: 48, notes: [60, 64, 67, 72] }, // Do
      { root: 43, notes: [59, 62, 67, 71] }, // Sol
      { root: 45, notes: [57, 60, 64, 69] }, // La menor
      { root: 41, notes: [57, 60, 65, 69] }  // Fa
    ];
    this.ARP = [0, 1, 2, 3, 2, 1, 2, 3];
  }
  unlockCtx() { if (!sfx.ctx) sfx.unlock(); return sfx.ctx; }
  sync() { if (this.enabled) this.start(); else this.stop(); }
  setEnabled(on) {
    this.enabled = !!on;
    try { localStorage.setItem('poptoy.music', on ? '1' : '0'); } catch (e) { /* ignore */ }
    this.sync();
  }
  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    try { localStorage.setItem('poptoy.musicVol', String(this.volume)); } catch (e) { /* ignore */ }
    if (this.gain && sfx.ctx) this.gain.gain.setTargetAtTime(this.volume * 0.5, sfx.ctx.currentTime, 0.08);
  }
  start() {
    const ctx = this.unlockCtx();
    if (!ctx || this.running) return;
    this.gain = ctx.createGain();
    this.gain.gain.value = this.volume * 0.5;
    try {
      if (ctx.createDynamicsCompressor) {
        const comp = ctx.createDynamicsCompressor();
        this.gain.connect(comp); comp.connect(ctx.destination);
      } else this.gain.connect(ctx.destination);
    } catch (e) { this.gain.connect(ctx.destination); }
    // eco suau per a l'arpegi
    this.delay = ctx.createDelay(1.0);
    this.delay.delayTime.value = this.STEP * 1.5;
    const fb = ctx.createGain(); fb.gain.value = 0.28;
    const wet = ctx.createGain(); wet.gain.value = 0.32;
    this.delay.connect(fb); fb.connect(this.delay); this.delay.connect(wet); wet.connect(this.gain);
    this.step = 0; this.nextT = ctx.currentTime + 0.12; this.running = true;
    this.timer = setInterval(() => this.tick(), 60);
  }
  stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
  tick() {
    const ctx = sfx.ctx;
    if (!ctx || !this.running) return;
    while (this.nextT < ctx.currentTime + 0.3) {
      this.play(this.step, this.nextT);
      this.step++;
      this.nextT += this.STEP;
    }
  }
  voice(t, freq, dur, type, vol, dest, attack = 0.02) {
    try {
      const ctx = sfx.ctx;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur * 0.5));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || this.gain);
      o.start(t); o.stop(t + dur + 0.05);
    } catch (e) { /* ignore */ }
  }
  play(step, t) {
    const chord = this.CHORDS[Math.floor(step / 8) % 4];
    const pos = step % 8;
    const bar = Math.floor(step / 8);
    // pad suau a l'inici de cada compàs
    if (pos === 0) {
      for (const n of chord.notes) this.voice(t, NOTE(n - 12), this.STEP * 8.4, 'triangle', 0.035, this.gain, 0.5);
    }
    // baix
    if (pos === 0 || pos === 4) this.voice(t, NOTE(chord.root - 12), this.STEP * 1.9, 'sine', 0.16, this.gain, 0.02);
    // arpegi (amb eco)
    const idx = this.ARP[pos];
    const n = chord.notes[idx] + (bar % 4 === 3 && pos >= 6 ? 12 : 0);
    const vol = pos % 2 ? 0.05 : 0.075;
    this.voice(t, NOTE(n), this.STEP * 1.7, 'sine', vol, this.gain, 0.012);
    this.voice(t, NOTE(n), this.STEP * 1.2, 'sine', vol * 0.55, this.delay, 0.012);
    // brillantor ocasional
    if (pos === 6 && bar % 2 === 0) this.voice(t, NOTE(chord.notes[3] + 12), this.STEP * 2.6, 'sine', 0.03, this.delay, 0.01);
    // percussió molt lleu
    if (pos === 2 || pos === 6) this.voice(t, 900, 0.03, 'triangle', 0.012, this.gain, 0.005);
  }
}

export const sfx = new Sfx();
export const music = new Music();
