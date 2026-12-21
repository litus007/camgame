/* Minijoc 7: Futbol amb el cap. Xuta les pilotes cap a la porteria. */
import { TAU, clamp, rand, pick, Hold, drawHoldRing } from '../util.js';
import { loadArt } from '../art.js';

let soccerArt = null;
loadArt('art/soccer-ball.webp').then((im) => { soccerArt = im; });

export default {
  id: 'soccer',
  title: 'Futbol amb el cap',
  emoji: '⚽',
  color: '#22c55e',
  tagline: 'Xuta les pilotes cap a la porteria amb el cap o les mans!',
  howto: 'Espera que la pilota s\'acosti i toca-la amb el cap o les mans per xutar-la cap a la porteria.',
  duration: 45,
  stars: [100, 220, 380],
  create(api) {
    const goalW = () => Math.min(api.W * 0.62, api.H * 0.85);
    const goalY = () => api.H * 0.12;
    let ball = null, spawnT = 0.5, goals = 0, combo = 0, comboT = 0, flash = 0, t = 0;
    api.setObjective('Marca gols amb el cap o les mans!');

    function spawn() {
      const W = api.W, H = api.H;
      const fromLeft = Math.random() < 0.5;
      ball = {
        x: W * (fromLeft ? 0.18 : 0.82), y: H * rand(0.86, 0.94),
        vx: W * (fromLeft ? 0.1 : -0.1), vy: -H * rand(0.32, 0.4),
        r: clamp(Math.min(W, H) * 0.055, 22, 52),
        h: new Hold(0.12, 3), spin: 0, kicked: 0
      };
    }
    spawn();

    return {
      update(dt) {
        t += dt; flash = Math.max(0, flash - dt * 2); comboT -= dt;
        if (comboT <= 0) combo = 0;
        const W = api.W, H = api.H;
        if (!ball) {
          spawnT -= dt;
          if (spawnT <= 0) spawn();
          return;
        }
        const b = ball;
        b.vy += H * 0.06 * dt;
        b.vx *= 1 - 0.25 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        b.spin += b.vx * dt / b.r;
        b.kicked = Math.max(0, b.kicked - dt * 3);

        const s = api.motion.sample(b.x, b.y, b.r * 1.5);
        if (b.h.update(dt, s > 0.13)) {
          const gy = goalY(), gx = W / 2 + rand(-0.2, 0.2) * goalW();
          const dx = gx - b.x, dy = gy - b.y, d = Math.hypot(dx, dy) || 1;
          const sp = H * 0.95;
          b.vx = (dx / d) * sp; b.vy = (dy / d) * sp;
          b.kicked = 1;
          api.sfx.bounce();
          combo++; comboT = 3;
          api.particles.burst(b.x, b.y, {
            count: 8, speed: 180, size: b.r * 0.12,
            colors: ['#fff', '#ffe45c', '#c7f9cc'], life: 0.4
          });
          api.setObjective(combo > 1 ? 'Bon xut! Combo ×' + combo : 'Bon xut! Cap a la porteria!');
        }

        const gw = goalW(), gx0 = (W - gw) / 2, gx1 = (W + gw) / 2, gy = goalY();
        // Gol (nomes si l'usuari ha xutat la pilota)
        if (b.kicked > 0.15 && b.vy < 0 && b.y - b.r * 0.4 <= gy && b.x > gx0 && b.x < gx1) {
          goals++;
          api.addScore(20 + Math.min(40, (combo - 1) * 5));
          api.sfx.star();
          flash = 1;
          api.particles.burst(b.x, gy, {
            count: 26, speed: 300, size: 9,
            colors: ['#ffe45c', '#fff', '#7cf5a0', '#59c3ff'], life: 0.8, gravity: 260
          });
          api.say(goals >= 5 ? pick(['Golejada! Ets una estrella!', 'Quin xut! Increïble!']) : pick(['GOOOL!', 'A dins! Quin xut!', 'Que bonic! Gol!']), 'cheer', 1500);
          ball = null; spawnT = rand(0.5, 0.9);
          return;
        }
        if (b.y < -b.r || b.y > H + b.r || b.x < -b.r * 2 || b.x > W + b.r * 2) {
          api.sfx.bad();
          combo = 0;
          api.setObjective('Fora! Torna-ho a provar!');
          api.say(pick(['Fora! Apunta bé a la porteria.', 'Quasi! Segueix la pilota.', 'Ui, se n\'ha anat fora!']), 'wow', 1400);
          ball = null; spawnT = rand(0.4, 0.8);
        }
      },
      draw(ctx, W, H) {
        // camp
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#2f7d3a'); bg.addColorStop(1, '#1b4d22');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.globalAlpha = 0.12; ctx.fillStyle = '#fff';
        for (let i = 0; i < 6; i += 2) ctx.fillRect(0, (i / 6) * H, W, H / 12);
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(2, H * 0.005);
        ctx.beginPath(); ctx.arc(W / 2, H * 0.52, Math.min(W, H) * 0.16, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, H * 0.52); ctx.lineTo(W, H * 0.52); ctx.stroke();
        ctx.restore();
        drawGoal(ctx, W, H, goalW(), goalY(), flash);
        if (ball) drawBall(ctx, ball);
      }
    };
  }
};

function drawGoal(ctx, W, H, gw, gy, flash) {
  const x0 = (W - gw) / 2, x1 = (W + gw) / 2;
  ctx.save();
  // xarxa
  ctx.fillStyle = flash > 0 ? 'rgba(255,230,120,' + (0.16 + flash * 0.3) + ')' : 'rgba(255,255,255,0.1)';
  ctx.fillRect(x0, gy - H * 0.09, gw, H * 0.09);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = Math.max(1, H * 0.003);
  for (let x = x0; x <= x1; x += gw / 12) { ctx.beginPath(); ctx.moveTo(x, gy - H * 0.09); ctx.lineTo(x, gy); ctx.stroke(); }
  for (let y = gy - H * 0.09; y <= gy; y += H * 0.03) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
  // pals
  ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(5, H * 0.014); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, gy); ctx.lineTo(x0, gy - H * 0.09); ctx.lineTo(x1, gy - H * 0.09); ctx.lineTo(x1, gy);
  ctx.stroke();
  ctx.restore();
}

function drawBall(ctx, b) {
  const r = b.r;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.arc(r * 0.12, r * 0.16, r, 0, TAU); ctx.fill();
  ctx.rotate(b.spin);
  if (soccerArt) {
    ctx.drawImage(soccerArt, -r * 1.08, -r * 1.08, r * 2.16, r * 2.16);
  } else {
    // Recanvi dibuixat en codi.
    const g = ctx.createRadialGradient(-r * 0.4, -r * 0.4, r * 0.15, 0, 0, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d7e0e6');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#123055';
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5 - Math.PI / 2;
      ctx.save();
      ctx.translate(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
      ctx.rotate(a);
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const aa = k * TAU / 5;
        ctx.lineTo(Math.cos(aa) * r * 0.19, Math.sin(aa) * r * 0.19);
      }
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#0b2b4a'; ctx.lineWidth = Math.max(2, r * 0.06);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
  }
  ctx.restore();
  if (b.kicked > 0.05) {
    ctx.save();
    ctx.globalAlpha = b.kicked * 0.7;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(b.x, b.y, r * (1.2 + (1 - b.kicked) * 0.9), 0, TAU); ctx.stroke();
    ctx.restore();
  }
  drawHoldRing(ctx, b.x, b.y, r * 1.35, b.h.progress, '#ffffff');
}
