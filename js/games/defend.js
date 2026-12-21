/* Minijoc 4: Defensa del Pop. Atrapa els intrusos abans que arribin a la perla. */
import { TAU, clamp, lerp, rand, pick, Hold, drawHoldRing } from '../util.js';
import { loadArt } from '../art.js';

let crabArt = null, grumpArt = null, jellyArt = null, pearlArt = null;
loadArt('art/enemy-crab.webp').then((im) => { crabArt = im; });
loadArt('art/enemy-grump.webp').then((im) => { grumpArt = im; });
loadArt('art/enemy-jelly.webp').then((im) => { jellyArt = im; });
loadArt('art/pearl.webp').then((im) => { pearlArt = im; });

const KINDS = [
  { type: 'grump', color: '#6e5bff', dark: '#3d2fb0', r: 0.052 },
  { type: 'crab', color: '#ff6b4a', dark: '#b8331c', r: 0.056 },
  { type: 'jelly', color: '#e35cff', dark: '#8f2fb0', r: 0.05 }
];

export default {
  id: 'defend',
  title: 'Defensa del Pop',
  emoji: '🛡️',
  color: '#ff6b5a',
  tagline: 'Atrapa els intrusos marins abans que arribin a la perla màgica.',
  howto: 'Toca els intrusos amb les mans per fer-los fora. Si arriben al centre, perds una vida!',
  duration: 45,
  stars: [120, 240, 360],
  create(api) {
    const enemies = [];
    let t = 0, spawnT = 0.8, lives = 3, combo = 0, comboT = 0, flash = 0, pulse = 0;
    api.setLives(3);
    api.setObjective('Defensa la perla del centre!');

    const center = () => ({ x: api.W * 0.5, y: api.H * 0.56 });

    function spawn() {
      const W = api.W, H = api.H, c = center();
      const side = (Math.random() * 4) | 0;
      let x, y;
      if (side === 0) { x = rand(0, W); y = -H * 0.08; }
      else if (side === 1) { x = W * 1.08; y = rand(0, H); }
      else if (side === 2) { x = rand(0, W); y = H * 1.08; }
      else { x = -W * 0.08; y = rand(0, H); }
      const k = pick(KINDS);
      const r = clamp(k.r * Math.min(W, H * 1.3), 22, 56);
      enemies.push({
        x, y, r, kind: k, speed: rand(0.085, 0.14) * H * (1 + t / 70),
        ph: rand(0, TAU), rot: 0, spin: rand(-2.5, 2.5), knocked: false, vx: 0, vy: 0, age: 0,
        tx: c.x + rand(-0.04, 0.04) * W, ty: c.y + rand(-0.03, 0.03) * H, h: new Hold(0.22)
      });
    }

    return {
      update(dt) {
        t += dt; pulse += dt; flash = Math.max(0, flash - dt * 2.2); comboT -= dt;
        if (comboT <= 0) combo = 0;
        const W = api.W, H = api.H, c = center();
        const cmin = Math.min(W, H);
        spawnT -= dt;
        if (spawnT <= 0) {
          spawnT = lerp(1.15, 0.55, clamp(t / 45, 0, 1)) * rand(0.85, 1.15);
          spawn();
          if (t > 20 && Math.random() < 0.35 && enemies.length < 9) spawn();
        }
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          e.age += dt;
          if (e.knocked) {
            e.x += e.vx * dt; e.y += e.vy * dt; e.rot += e.spin * dt;
            if (e.x < -W * 0.25 || e.x > W * 1.25 || e.y < -H * 0.25 || e.y > H * 1.25) enemies.splice(i, 1);
            continue;
          }
          const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy) || 1;
          const nx = dx / d, ny = dy / d;
          const wob = Math.sin(e.age * 3 + e.ph) * 0.35;
          e.x += (nx - ny * wob) * e.speed * dt;
          e.y += (ny + nx * wob) * e.speed * dt;
          e.rot = clamp((e.x - e.tx) * 0.002, -0.3, 0.3);

          // Cal mantenir el moviment sobre l'intrús un instant (anell de progrés).
          const touching = api.motion.sample(e.x, e.y, e.r * 1.25) > 0.12;
          if (e.h.update(dt, touching)) {
            e.knocked = true;
            e.vx = -nx * 1.1 * H + rand(-0.1, 0.1) * H;
            e.vy = -ny * 1.1 * H + rand(-0.1, 0.1) * H;
            combo++; comboT = 2.6;
            const pts = 10 + (combo >= 5 ? 10 : 0);
            api.addScore(pts);
            api.sfx.hit();
            api.particles.burst(e.x, e.y, { count: 10, speed: 220, size: e.r * 0.14, colors: ['#ffe45c', '#fff', '#ffd21f'], life: 0.45, gravity: 150 });
            if (combo % 5 === 0) api.say(pick(['Plaf! Fora!', 'Que fort! Els atures tots!', 'Ets el guardià de la perla!']), 'cheer', 1400);
            continue;
          }
          if (Math.hypot(e.x - c.x, e.y - c.y) < e.r + 0.075 * cmin) {
            enemies.splice(i, 1);
            lives--; api.setLives(lives); combo = 0; flash = 1;
            api.sfx.bad();
            api.particles.burst(c.x, c.y, { count: 18, speed: 260, size: 10, colors: ['#9200c9', '#6e5bff', '#c06bff'], life: 0.6, gravity: 260 });
            if (lives <= 0) { api.say('Ohhh! Els intrusos han guanyat aquesta vegada…', 'wow', 2200); api.finish(); return; }
            api.say(pick(['Ai! M\'han tocat la perla!', 'Ups! Un intrus ha passat!', 'Vigila el centre!']), 'wow', 1600);
          }
        }
      },
      draw(ctx, W, H) {
        const c = center(), cmin = Math.min(W, H);
        // zona segura + perla
        const R = 0.1 * cmin;
        ctx.save();
        const g = ctx.createRadialGradient(c.x, c.y, R * 0.2, c.x, c.y, R * 2.2);
        g.addColorStop(0, 'rgba(255,225,90,0.5)'); g.addColorStop(1, 'rgba(255,225,90,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, R * 2.2, 0, TAU); ctx.fill();
        const pr = R * (0.92 + Math.sin(pulse * 4) * 0.05);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.45 + Math.sin(pulse * 4) * 0.15) + ')';
        ctx.lineWidth = 4; ctx.setLineDash([10, 12]);
        ctx.lineDashOffset = -pulse * 30;
        ctx.beginPath(); ctx.arc(c.x, c.y, R * 1.55, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        if (flash > 0) {
          ctx.fillStyle = 'rgba(255,60,60,' + (flash * 0.55) + ')';
          ctx.beginPath(); ctx.arc(c.x, c.y, R * 1.55, 0, TAU); ctx.fill();
        }
        if (pearlArt) {
          const ps = R * 2.6;
          ctx.drawImage(pearlArt, c.x - ps / 2, c.y - ps / 2, ps, ps);
        } else {
          const pg = ctx.createRadialGradient(c.x - pr * 0.3, c.y - pr * 0.3, pr * 0.1, c.x, c.y, pr);
          pg.addColorStop(0, '#fffdf0'); pg.addColorStop(0.55, '#ffe45c'); pg.addColorStop(1, '#ffb300');
          ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(c.x, c.y, pr, 0, TAU); ctx.fill();
          ctx.lineWidth = 4; ctx.strokeStyle = '#8a5a00'; ctx.stroke();
        }
        ctx.restore();

        for (const e of enemies) {
          drawEnemy(ctx, e);
          if (!e.knocked) drawHoldRing(ctx, e.x, e.y, e.r * 1.24, e.h.progress, '#ffe45c');
        }
      }
    };
  }
};

function drawEnemy(ctx, e) {
  const r = e.r, k = e.kind;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.rot);
  const art = k.type === 'crab' ? crabArt : k.type === 'grump' ? grumpArt : jellyArt;
  if (art) {
    // Dibuix de l'intrús (art/enemy-*.webp), amb una mica de marge transparent.
    const s = k.type === 'crab' ? 2.56 : 2.4;
    ctx.drawImage(art, -r * s / 2, -r * s / 2, r * s, r * s);
    ctx.restore();
    return;
  }
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const ink = '#0b2b4a';
  if (k.type === 'grump') {
    // petit pop enrabiat
    ctx.strokeStyle = k.dark; ctx.lineWidth = r * 0.32;
    for (const dx of [-0.55, -0.18, 0.18, 0.55]) {
      ctx.beginPath(); ctx.moveTo(dx * r, r * 0.55);
      ctx.quadraticCurveTo(dx * r * 1.2, r * 1.05, dx * r * 1.5, r * 0.95); ctx.stroke();
    }
    ctx.fillStyle = k.color; ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2.5, r * 0.1);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.1, r * 0.24, 0, TAU); ctx.arc(r * 0.3, -r * 0.1, r * 0.24, 0, TAU); ctx.fill();
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.arc(-r * 0.27, -r * 0.08, r * 0.11, 0, TAU); ctx.arc(r * 0.27, -r * 0.08, r * 0.11, 0, TAU); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2.5, r * 0.11);
    ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.45); ctx.lineTo(-r * 0.16, -r * 0.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r * 0.55, -r * 0.45); ctx.lineTo(r * 0.16, -r * 0.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, r * 0.42, r * 0.26, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  } else if (k.type === 'crab') {
    // cranc
    ctx.strokeStyle = k.dark; ctx.lineWidth = r * 0.2;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const y = r * (0.15 + i * 0.22);
        ctx.beginPath(); ctx.moveTo(s * r * 0.55, y); ctx.lineTo(s * r * (0.95 + i * 0.08), y + r * 0.25); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(s * r * 0.5, -r * 0.2); ctx.lineTo(s * r * 0.95, -r * 0.55); ctx.stroke();
      ctx.fillStyle = k.color; ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2.5, r * 0.1);
      ctx.beginPath(); ctx.arc(s * r * 1.02, -r * 0.68, r * 0.28, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = k.color; ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2.5, r * 0.1);
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.85, r * 0.62, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.3, r * 0.2, 0, TAU); ctx.arc(r * 0.28, -r * 0.3, r * 0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.28, r * 0.09, 0, TAU); ctx.arc(r * 0.28, -r * 0.28, r * 0.09, 0, TAU); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2.5, r * 0.1);
    ctx.beginPath(); ctx.moveTo(-r * 0.3, r * 0.22); ctx.quadraticCurveTo(0, r * 0.05, r * 0.3, r * 0.22); ctx.stroke();
  } else {
    // medusa
    ctx.strokeStyle = k.dark; ctx.lineWidth = r * 0.16;
    for (let i = -1; i <= 1; i++) {
      const bx = i * r * 0.42;
      ctx.beginPath(); ctx.moveTo(bx, r * 0.35);
      ctx.quadraticCurveTo(bx + r * 0.22, r * 0.7, bx - r * 0.05, r * 1.0);
      ctx.quadraticCurveTo(bx - r * 0.2, r * 1.15, bx + r * 0.05, r * 1.25); ctx.stroke();
    }
    const dg = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, -r * 0.1, r);
    dg.addColorStop(0, '#ffc2ff'); dg.addColorStop(0.5, k.color); dg.addColorStop(1, k.dark);
    ctx.fillStyle = dg; ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2.5, r * 0.1);
    ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.82, Math.PI, 0); ctx.quadraticCurveTo(r * 0.6, r * 0.5, 0, r * 0.38); ctx.quadraticCurveTo(-r * 0.6, r * 0.5, -r * 0.82, -r * 0.05); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.05, r * 0.2, 0, TAU); ctx.arc(r * 0.28, -r * 0.05, r * 0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.03, r * 0.09, 0, TAU); ctx.arc(r * 0.28, -r * 0.03, r * 0.09, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, r * 0.16, r * 0.13, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  }
  ctx.restore();
}
