/* Minijoc 3: La pilota màgica. Mantén la pilota enlaire amb cops de mà. */
import { TAU, clamp, pick, Hold, drawHoldRing } from '../util.js';
import { loadArt } from '../art.js';

let ballArt = null;
loadArt('art/ball.webp').then((im) => { ballArt = im; });

export default {
  id: 'ball',
  title: 'La pilota màgica',
  emoji: '⚽',
  color: '#ffb300',
  tagline: 'No deixis caure la pilota! Fes-la pujar amb les mans i el cap.',
  howto: 'Posa les mans sota la pilota per fer-la pujar. No la deixis caure a terra! Tens tres vides.',
  duration: 45,
  stars: [150, 320, 480],
  create(api) {
    const COLORS = ['#ff5a5f', '#ffd21f', '#2f9bff', '#22d3c5', '#ff8a3d', '#8b5cf6'];
    let ball = null, lives = 3, combo = 0, cooldown = 0, resetT = 0, trail = [];
    api.setLives(3);
    api.setObjective('No deixis caure la pilota!');

    function resetBall() {
      const W = api.W, H = api.H;
      ball = { x: W / 2, y: H * 0.36, vx: (Math.random() - 0.5) * 0.2 * W, vy: -0.2 * H, r: clamp(0.05 * Math.min(W, H * 1.25), 26, 54), rot: 0, spr: 0, h: new Hold(0.1, 3) };
      trail = [];
    }
    resetBall();

    return {
      update(dt) {
        const W = api.W, H = api.H;
        if (resetT > 0) {
          resetT -= dt;
          if (resetT <= 0) resetBall();
          return;
        }
        cooldown -= dt;
        const g = 2.3 * H;
        ball.vy += g * dt;
        ball.x += ball.vx * dt; ball.y += ball.vy * dt;
        ball.rot += ball.vx * dt / ball.r;
        ball.spr *= 1 - Math.min(1, dt * 2);

        if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx) * 0.9; }
        if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx) * 0.9; }
        if (ball.y < ball.r * 1.4) { ball.y = ball.r * 1.4; if (ball.vy < 0) ball.vy = Math.abs(ball.vy) * 0.7; }

        // Cop: cal mantenir el moviment sobre la pilota un instant molt curt.
        const s = api.motion.sample(ball.x, ball.y + ball.r * 0.2, ball.r * 1.4);
        const pressed = ball.h.update(dt, s > 0.12);
        if (pressed && cooldown <= 0) {
          const c = api.motion.centroid();
          let dir = 0;
          if (c) dir = clamp((ball.x - c.x) / (W * 0.22), -1, 1);
          ball.vy = -Math.max(Math.abs(ball.vy) * 0.72 + 0.62 * H, 0.62 * H);
          ball.vx = clamp(ball.vx + dir * 0.38 * W, -0.62 * W, 0.62 * W);
          ball.spr = 1;
          cooldown = 0.16;
          combo++;
          api.addScore(5 + (combo % 5 === 0 ? 10 : 0));
          api.sfx.bounce();
          api.particles.burst(ball.x, ball.y + ball.r * 0.7, {
            count: 8, speed: 170, size: ball.r * 0.12, colors: ['#ffffff', '#ffe45c', '#9fe4ff'],
            life: 0.45, gravity: 300, spread: Math.PI * 0.9, dir: Math.PI / 2
          });
          if (combo % 5 === 0) {
            api.setObjective('Combo ×' + combo + '! Segueix així!');
            api.say(pick(['Molt bé! No la deixis caure!', 'Tens molt bona mà!', 'Això és un espectacle!']), 'cheer', 1400);
          }
          api.addScore(0);
        }
        trail.push({ x: ball.x, y: ball.y, r: ball.r });
        if (trail.length > 9) trail.shift();

        if (ball.y - ball.r > H + 12) {
          lives--; api.setLives(lives);
          api.sfx.bad(); combo = 0; ball = null;
          if (lives <= 0) { api.finish(); return; }
          api.say(pick(['Ai! Se m\'ha escapat…', 'No passa res! Torna-ho a provar!', 'Quasi! Posa les mans a sota!']), 'wow', 1800);
          api.setObjective('No deixis caure la pilota!');
          resetT = 0.9;
        }
      },
      draw(ctx, W, H) {
        if (!ball) return;
        // rastre
        ctx.save();
        for (let i = 0; i < trail.length; i++) {
          const tr = trail[i], a = (i / trail.length) * 0.22;
          ctx.globalAlpha = a;
          ctx.fillStyle = '#ffe45c';
          ctx.beginPath(); ctx.arc(tr.x, tr.y, tr.r * (0.5 + 0.5 * i / trail.length), 0, TAU); ctx.fill();
        }
        ctx.restore();

        const b = ball, r = b.r;
        ctx.save();
        ctx.translate(b.x, b.y);
        // ombra a sota
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath(); ctx.ellipse(0, r * 1.05, r * 0.8, r * 0.2, 0, 0, TAU); ctx.fill();
        ctx.rotate(b.rot);
        if (ballArt) {
          ctx.drawImage(ballArt, -r * 1.04, -r * 1.04, r * 2.08, r * 2.08);
        } else {
          // Recanvi dibuixat en codi.
          ctx.save();
          ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
          for (let i = 0; i < 6; i++) {
            ctx.beginPath(); ctx.moveTo(0, 0);
            ctx.arc(0, 0, r, i * TAU / 6, (i + 1) * TAU / 6);
            ctx.closePath();
            ctx.fillStyle = COLORS[i]; ctx.fill();
          }
          const g = ctx.createRadialGradient(-r * 0.4, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
          g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.5, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,20,50,0.3)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
          ctx.restore();
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ffb300';
          star(ctx, 0, 0, r * 0.2);
          ctx.lineWidth = Math.max(3, r * 0.09);
          ctx.strokeStyle = '#0b2b4a';
          ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = Math.max(2, r * 0.09);
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(0, 0, r * 0.72, Math.PI * 1.1, Math.PI * 1.42); ctx.stroke();
        }
        ctx.restore();

        // anell de contacte (mentre s'aguanta el toc)
        if (b.h.progress > 0.03) drawHoldRing(ctx, b.x, b.y, r * 1.32, b.h.progress, '#ffffff');
        // anell de cop
        if (b.spr > 0.05) {
          ctx.save();
          ctx.globalAlpha = b.spr * 0.8;
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 5;
          ctx.beginPath(); ctx.arc(b.x, b.y, r * (1.15 + (1 - b.spr) * 0.8), 0, TAU); ctx.stroke();
          ctx.restore();
        }
      }
    };
  }
};

function star(ctx, x, y, r) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
}
