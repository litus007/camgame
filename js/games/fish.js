/* Minijoc 8: Atrapa el peix daurat. Mantén la mà a sobre del peix per atrapar-lo. */
import { TAU, clamp, rand, pick, Hold, drawHoldRing } from '../util.js';
import { loadArt } from '../art.js';

let fishGoldArt = null, fishSilverArt = null;
loadArt('art/fish-gold.webp').then((im) => { fishGoldArt = im; });
loadArt('art/fish-silver.webp').then((im) => { fishSilverArt = im; });

export default {
  id: 'fish',
  title: 'Atrapa el peix daurat',
  emoji: '🐟',
  color: '#06b6d4',
  tagline: 'El peix daurat és esquiu. Mantén la mà a sobre per atrapar-lo!',
  howto: 'Posa la mà sobre el peix daurat i mantén-la-hi una estona. El peix fuig si l\'empaites!',
  duration: 45,
  stars: [120, 240, 380],
  create(api) {
    let fish = null, caught = 0, flash = 0, t = 0;
    api.setObjective('Atrapa el peix daurat!');

    function spawn(gold) {
      const W = api.W, H = api.H, m = Math.min(W, H);
      fish = {
        x: rand(0.2, 0.8) * W, y: rand(0.25, 0.75) * H,
        r: (gold ? 0.075 : 0.05) * m, gold,
        h: new Hold(gold ? 0.45 : 0.22, 0.8),
        ang: rand(0, TAU), speed: (gold ? 0.15 : 0.23) * H,
        tx: rand(0.15, 0.85) * W, ty: rand(0.2, 0.8) * H,
        ph: rand(0, TAU), flee: 0, age: 0
      };
    }
    spawn(true);

    return {
      update(dt) {
        t += dt; flash = Math.max(0, flash - dt * 2);
        const f = fish, W = api.W, H = api.H;
        f.age += dt; f.ph += dt * 7;
        const s = api.motion.sample(f.x, f.y, f.r * 1.3);
        if (s > 0.24) f.flee = 0.55;
        f.flee = Math.max(0, f.flee - dt);
        if (Math.hypot(f.tx - f.x, f.ty - f.y) < f.r * 1.6) {
          f.tx = rand(0.12, 0.88) * W; f.ty = rand(0.18, 0.82) * H;
        }
        const c = api.motion.centroid();
        if (c && f.flee > 0) {
          const dx = f.x - c.x, dy = f.y - c.y, d = Math.hypot(dx, dy) || 1;
          f.x += (dx / d) * f.speed * 1.6 * dt;
          f.y += (dy / d) * f.speed * 1.6 * dt;
          f.ang = Math.atan2(dy, dx);
        } else {
          const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy) || 1;
          f.x += (dx / d) * f.speed * dt;
          f.y += (dy / d) * f.speed * dt;
          f.ang = Math.atan2(dy, dx);
        }
        f.x = clamp(f.x, f.r, W - f.r);
        f.y = clamp(f.y, f.r, H - f.r);

        if (f.h.update(dt, s > 0.09)) {
          caught++;
          api.addScore(f.gold ? 40 : 10);
          api.sfx.star();
          flash = 0.8;
          api.particles.burst(f.x, f.y, {
            count: f.gold ? 22 : 10, speed: 240, size: 8,
            colors: f.gold ? ['#ffd21f', '#fff6c9', '#ffb300'] : ['#c7f9ff', '#fff'], life: 0.7
          });
          api.say(f.gold ? pick(['Peix daurat! Bona mà!', 'L\'has atrapat! És preciós!', 'Uau! Un peix daurat!']) : 'Un peixet més!', 'cheer', 1300);
          spawn(Math.random() < 0.6);
        }
      },
      draw(ctx, W, H) {
        // aigua
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#0e7490'); bg.addColorStop(0.55, '#0b5f7a'); bg.addColorStop(1, '#072a3d');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.strokeStyle = 'rgba(180,240,255,0.14)'; ctx.lineWidth = 3;
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          for (let x = 0; x <= W; x += W / 8) {
            const y = H * (0.12 + i * 0.19) + Math.sin(x / W * 6 + t * 0.8 + i) * H * 0.02;
            x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.restore();
        drawFish(ctx, fish, t);
        if (flash > 0) { ctx.fillStyle = 'rgba(255,225,120,' + (flash * 0.14) + ')'; ctx.fillRect(0, 0, W, H); }
        // bombolles de fons
        ctx.save();
        ctx.fillStyle = 'rgba(200,245,255,0.28)';
        for (let i = 0; i < 9; i++) {
          const bx = (i * 0.137 * W + Math.sin(t * 0.6 + i) * W * 0.01) % W;
          const by = H - ((t * H * 0.05 + i * H * 0.13) % (H * 1.1));
          ctx.beginPath(); ctx.arc(bx, by, 2 + (i % 3), 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
    };
  }
};

function drawFish(ctx, f, t) {
  const r = f.r;
  ctx.save();
  ctx.translate(f.x, f.y);
  let a = f.ang;
  if (Math.cos(a) < 0) a = Math.PI - a; // sempre panxa avall
  ctx.rotate(a);
  const art = f.gold ? fishGoldArt : fishSilverArt;
  if (art) {
    // El dibuix mira cap a l'esquerra: es gira per mirar cap on es mou.
    ctx.rotate(Math.sin(f.ph) * 0.05);
    ctx.scale(-1, 1);
    ctx.drawImage(art, -r * 1.18, -r * 1.18, r * 2.36, r * 2.36);
    ctx.restore();
    drawHoldRing(ctx, f.x, f.y, r * 1.3, f.h.progress, f.gold ? '#fff3b0' : '#ffffff');
    return;
  }
  const wag = Math.sin(f.ph) * 0.4;
  // cua
  ctx.save();
  ctx.translate(-r * 0.85, 0);
  ctx.rotate(wag);
  ctx.fillStyle = f.gold ? '#ffb300' : '#7fd8e8';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(-r * 0.75, -r * 0.55); ctx.lineTo(-r * 0.6, 0); ctx.lineTo(-r * 0.75, r * 0.55);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // aletes
  ctx.fillStyle = f.gold ? '#ffcf4d' : '#9ee8f5';
  ctx.beginPath(); ctx.moveTo(0, -r * 0.2); ctx.quadraticCurveTo(-r * 0.15, -r * 0.75, r * 0.25, -r * 0.5); ctx.quadraticCurveTo(r * 0.1, -r * 0.3, 0, -r * 0.2); ctx.fill();
  // cos
  const g = ctx.createRadialGradient(r * 0.15, -r * 0.2, r * 0.15, 0, 0, r * 1.05);
  if (f.gold) { g.addColorStop(0, '#fff6c9'); g.addColorStop(0.5, '#ffcc33'); g.addColorStop(1, '#e08a00'); }
  else { g.addColorStop(0, '#e8fbff'); g.addColorStop(0.6, '#8fdcf0'); g.addColorStop(1, '#3f9fb8'); }
  ctx.fillStyle = g;
  ctx.strokeStyle = '#0b2b4a'; ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.66, 0, 0, TAU); ctx.fill(); ctx.stroke();
  // ull
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r * 0.5, -r * 0.12, r * 0.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#0b2b4a'; ctx.beginPath(); ctx.arc(r * 0.55, -r * 0.12, r * 0.1, 0, TAU); ctx.fill();
  // boca
  ctx.strokeStyle = '#0b2b4a'; ctx.lineWidth = Math.max(1.5, r * 0.05);
  ctx.beginPath(); ctx.arc(r * 0.78, r * 0.12, r * 0.14, Math.PI * 0.2, Math.PI * 0.85); ctx.stroke();
  if (f.gold) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    const sp = (Math.sin(t * 3) + 1) * 0.5;
    ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.35, r * 0.09 * (0.6 + sp), 0, TAU); ctx.fill();
  }
  ctx.restore();
  drawHoldRing(ctx, f.x, f.y, r * 1.3, f.h.progress, f.gold ? '#fff3b0' : '#ffffff');
}
