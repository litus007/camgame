export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

/* Contacte amb objectes virtuals: com que no hi ha cap botó real, l'usuari ha de
   mantenir el moviment sobre l'objecte un petit temps (dwell) per confirmar el "toc". */
export class Hold {
  constructor(need = 0.22, decay = 2.6) { this.need = need; this.decay = decay; this.t = 0; }
  get progress() { return Math.min(1, this.t / this.need); }
  reset() { this.t = 0; }
  update(dt, touching) {
    if (touching) {
      this.t += dt;
      if (this.t >= this.need) { this.t = 0; return true; }
    } else if (this.t > 0) {
      this.t = Math.max(0, this.t - dt * this.decay);
    }
    return false;
  }
}

/* Anell de progrés que es va omplint mentre l'usuari manté el "toc". */
export function drawHoldRing(ctx, x, y, r, progress, color = '#ffffff') {
  if (progress <= 0.03) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(3, r * 0.16);
  ctx.strokeStyle = 'rgba(4,24,44,0.5)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, progress)); ctx.stroke();
  ctx.restore();
}

export class Particles {
  constructor() { this.list = []; }
  clear() { this.list.length = 0; }
  burst(x, y, { count = 10, speed = 180, colors = ['#ffffff'], size = 6, life = 0.6, gravity = 400, spread = TAU, dir = 0 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = dir + rand(-spread / 2, spread / 2);
      const sp = speed * rand(0.35, 1);
      this.list.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: life * rand(0.7, 1.15), max: life, size: size * rand(0.6, 1.2),
        color: pick(colors), gravity
      });
    }
    if (this.list.length > 420) this.list.splice(0, this.list.length - 420);
  }
  update(dt) {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) {
      const p = l[i];
      p.life -= dt;
      if (p.life <= 0) { l.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.vx *= 1 - 1.6 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }
  draw(ctx) {
    for (const p of this.list) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
