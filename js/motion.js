/* Detector de moviment estil EyeToy: compara fotogrames en una graella petita.
   Tambe accepta "polsos" de punter (ratoli / dit) per jugar sense camera.
   Calcula l'energia total i la de cada meitat de la pantalla (per al mode 2 jugadors). */
export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

export class Motion {
  constructor() {
    this.video = null;
    this.aw = 96; this.ah = 72;
    this.cv = document.createElement('canvas'); this.cv.width = 96; this.cv.height = 72;
    this.ctx = this.cv.getContext('2d', { willReadFrequently: true });
    this.g = null; this.prev = null;
    this.heat = new Float32Array(96 * 72);
    this.now = new Float32Array(96 * 72);
    this.energy = 0; this.energyFast = 0; this.energySmooth = 0;
    this.energyL = 0; this.energyR = 0;
    this.energyFastL = 0; this.energyFastR = 0;
    this.energySmoothL = 0; this.energySmoothR = 0;
    this.baseThreshold = 26; this.sensitivity = 1;
    this.W = 0; this.H = 0;
    this.va = 16 / 9;
    this.dispW = 1; this.dispH = 1; this.offX = 0; this.offY = 0;
    this.pulses = [];
    this._acc = 0; // acumulador per mostrejar la camera unes 30 vegades per segon
  }
  attach(video) { this.video = video; this.prev = null; this.reset(); }
  setViewport(w, h) { this.W = w; this.H = h; }
  setSensitivity(s) { this.sensitivity = clamp(s, 0.3, 3); }
  reset() {
    this.prev = null;
    this.heat.fill(0); this.now.fill(0);
    this.energy = 0; this.energyFast = 0; this.energySmooth = 0;
    this.energyL = 0; this.energyR = 0;
    this.energyFastL = 0; this.energyFastR = 0;
    this.energySmoothL = 0; this.energySmoothR = 0;
    this.pulses.length = 0;
    this._acc = 0;
  }
  pulse(px, py, strength = 1, r = 52) {
    this.pulses.push({ px, py, strength, r });
    if (this.pulses.length > 24) this.pulses.shift();
  }
  resize(aw, ah) {
    this.aw = aw; this.ah = ah;
    this.cv.width = aw; this.cv.height = ah;
    const n = aw * ah;
    this.heat = new Float32Array(n); this.now = new Float32Array(n);
    this.g = null; this.prev = null;
  }
  update(dt) {
    dt = clamp(dt || 0.016, 0.001, 0.05);
    const decay = Math.exp(-dt * 2.4);
    const video = this.video;
    const hasFrame = video && video.readyState >= 2 && video.videoWidth > 0;

    if (hasFrame) {
      // Llegir la camera cada fotograma es car. Amb 30 mostres per segon n'hi ha prou.
      this._acc += dt;
      if (this._acc < 0.033 && this.prev) {
        // Saltem aquest fotograma: es queda l'últim moviment calculat.
      } else {
      this._acc = 0;
      const vw = video.videoWidth, vh = video.videoHeight;
      this.va = vw / vh;
      const wantH = clamp(Math.round(96 * vh / vw), 24, 96);
      if (wantH !== this.ah) this.resize(96, wantH);
      const aw = this.aw, ah = this.ah;
      const c = this.ctx;
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, aw, ah);
      c.translate(aw, 0); c.scale(-1, 1);
      c.drawImage(video, 0, 0, aw, ah);
      c.restore();
      const data = c.getImageData(0, 0, aw, ah).data;
      const n2 = aw * ah;
      if (!this.g || this.g.length !== n2) this.g = new Float32Array(n2);
      const g = this.g;
      for (let i = 0; i < n2; i++) {
        const j = i * 4;
        g[i] = data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114;
      }
      const heat = this.heat, now = this.now;
      if (!this.prev || this.prev.length !== n2) {
        this.prev = Float32Array.from(g);
        now.fill(0);
        for (let i = 0; i < n2; i++) heat[i] *= decay;
      } else {
        const prev = this.prev;
        const thr = this.baseThreshold / this.sensitivity;
        let changed = 0;
        for (let i = 0; i < n2; i++) {
          const d = Math.abs(g[i] - prev[i]);
          if (d > thr) { changed++; now[i] = Math.min(1, 0.45 + (d - thr) / 70); }
          else now[i] = 0;
        }
        if (changed / n2 > 0.62) {
          now.fill(0);
          for (let i = 0; i < n2; i++) heat[i] *= decay;
        } else {
          for (let i = 0; i < n2; i++) {
            const h = heat[i] * decay, nn = now[i];
            heat[i] = nn > h ? nn : h;
          }
        }
        prev.set(g);
      }
      }
    } else {
      for (let i = 0; i < this.heat.length; i++) { this.heat[i] *= decay; this.now[i] = 0; }
    }

    // Polsos del punter (ratoli / dit): tambe compten com a moviment.
    if (this.pulses.length) {
      this._layout();
      const list = this.pulses; this.pulses = [];
      for (const pu of list) {
        const gp = this.screenToGrid(pu.px, pu.py);
        const rxc = Math.max(1, pu.r * this.aw / this.dispW);
        const ryc = Math.max(1, pu.r * this.ah / this.dispH);
        const x0 = Math.max(0, Math.floor(gp.x - rxc)), x1 = Math.min(this.aw - 1, Math.ceil(gp.x + rxc));
        const y0 = Math.max(0, Math.floor(gp.y - ryc)), y1 = Math.min(this.ah - 1, Math.ceil(gp.y + ryc));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const nx = (x - gp.x) / rxc, ny = (y - gp.y) / ryc;
          const d2 = nx * nx + ny * ny;
          if (d2 >= 1) continue;
          const v = pu.strength * (1 - d2);
          const i = y * this.aw + x;
          if (v > this.now[i]) this.now[i] = v;
          if (v > this.heat[i]) this.heat[i] = v;
        }
      }
    }

    // Energia total i per meitats (esquerra / dreta de la pantalla).
    this._layout();
    const heat = this.heat, now = this.now;
    const aw = this.aw, ah = this.ah, N = aw * ah;
    const mid = (this.W || 1) / 2;
    let sum = 0, sumL = 0, sumR = 0, nL = 0, nR = 0;
    for (let y = 0; y < ah; y++) {
      for (let x = 0; x < aw; x++) {
        const v = heat[y * aw + x];
        sum += v;
        const sx = this.offX + ((x + 0.5) / aw) * this.dispW;
        if (sx < mid) { sumL += v; nL++; } else { sumR += v; nR++; }
      }
    }
    this.energy = N ? sum / N : 0;
    this.energyL = nL ? sumL / nL : 0;
    this.energyR = nR ? sumR / nR : 0;
    const kf = 1 - Math.exp(-dt * 10), ks = 1 - Math.exp(-dt * 3);
    this.energyFast += (this.energy - this.energyFast) * kf;
    this.energySmooth += (this.energy - this.energySmooth) * ks;
    this.energyFastL += (this.energyL - this.energyFastL) * kf;
    this.energyFastR += (this.energyR - this.energyFastR) * kf;
    this.energySmoothL += (this.energyL - this.energySmoothL) * ks;
    this.energySmoothR += (this.energyR - this.energySmoothR) * ks;
  }

  _layout() {
    const W = this.W || 1, H = this.H || 1, va = this.va || 16 / 9;
    if (W / H > va) { this.dispW = W; this.dispH = W / va; this.offX = 0; this.offY = (H - this.dispH) / 2; }
    else { this.dispH = H; this.dispW = H * va; this.offX = (W - this.dispW) / 2; this.offY = 0; }
  }
  // Pantalla (px) -> graella. La graella ja esta girada com el video, aixi que no es torna a girar.
  screenToGrid(px, py) {
    this._layout();
    const u = (px - this.offX) / this.dispW, v = (py - this.offY) / this.dispH;
    return { x: u * this.aw - 0.5, y: v * this.ah - 0.5 };
  }
  // Graella -> pantalla (px).
  gridToScreen(gx, gy) {
    this._layout();
    const u = (gx + 0.5) / this.aw, v = (gy + 0.5) / this.ah;
    return { x: this.offX + u * this.dispW, y: this.offY + v * this.dispH };
  }
  // Mitjana de moviment dins d'un cercle de la pantalla (0..1).
  sample(px, py, rPx, useNow = false) {
    this._layout();
    const src = useNow ? this.now : this.heat;
    const g = this.screenToGrid(px, py);
    if (g.x < -0.5 || g.y < -0.5 || g.x > this.aw - 0.5 || g.y > this.ah - 0.5) return 0;
    const rx = Math.max(0.8, rPx * this.aw / this.dispW);
    const ry = Math.max(0.8, rPx * this.ah / this.dispH);
    const x0 = Math.max(0, Math.floor(g.x - rx)), x1 = Math.min(this.aw - 1, Math.ceil(g.x + rx));
    const y0 = Math.max(0, Math.floor(g.y - ry)), y1 = Math.min(this.ah - 1, Math.ceil(g.y + ry));
    let sum = 0, wsum = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const nx = (x - g.x) / rx, ny = (y - g.y) / ry;
      const d2 = nx * nx + ny * ny;
      if (d2 >= 1) continue;
      const w = 1 - d2 * 0.6;
      sum += src[y * this.aw + x] * w; wsum += w;
    }
    return wsum > 0 ? sum / wsum : 0;
  }
  // Recorre les cel·les amb moviment actual (per fregar, per exemple).
  forEachActiveNow(min, cb) {
    this._layout();
    const now = this.now, aw = this.aw, ah = this.ah, thr = min || 0.3;
    const { offX, offY, dispW, dispH } = this;
    for (let y = 0; y < ah; y++) {
      const sy = offY + ((y + 0.5) / ah) * dispH;
      for (let x = 0; x < aw; x++) {
        const v = now[y * aw + x];
        if (v >= thr) cb(offX + ((x + 0.5) / aw) * dispW, sy, v);
      }
    }
  }
  centroid() {
    this._layout();
    const heat = this.heat, aw = this.aw, ah = this.ah;
    const { offX, offY, dispW, dispH } = this;
    let sx = 0, sy = 0, sw = 0;
    for (let y = 0; y < ah; y++) {
      const py = offY + ((y + 0.5) / ah) * dispH;
      for (let x = 0; x < aw; x++) {
        const v = heat[y * aw + x];
        if (v > 0.12) { sw += v; sx += v * (offX + ((x + 0.5) / aw) * dispW); sy += v * py; }
      }
    }
    return sw > 0 ? { x: sx / sw, y: sy / sw, weight: sw } : null;
  }
}
