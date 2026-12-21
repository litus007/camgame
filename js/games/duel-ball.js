/* Passa la pilota: NOMES 2 jugadors. Una sola pilota va i ve entre les dues meitats. */
import { TAU, clamp, rand, pick, Hold, drawHoldRing } from '../util.js';
import { loadArt } from '../art.js';

let ballArt = null;
loadArt('art/ball.webp').then((im) => { ballArt = im; });

export default {
  id: 'duel-ball',
  title: 'Passa la pilota',
  emoji: '🏐',
  color: '#2f9bff',
  tagline: 'Una pilota per als dos. Toca-la per enviar-la al rival. Si cau al teu costat, punt per a l\'altre!',
  howto: 'Toca la pilota amb la mà per fer-la anar cap a l\'altre jugador. Cada toc val 10 punts i cada punt guanyat, 50. No la deixis caure al teu costat!',
  duration: 45,
  stars: [150, 300, 500],
  duoOnly: true,
  create(api) {
    const d = api.duo;
    if (!d.ball) d.ball = { x: 0.5, y: 0.5, vx: 0.16, vy: 0.1, flash: 0, cool: 1, hits: [0, 0], points: [0, 0] };
    const b = d.ball;
    const me = api.player;
    let t = 0, lastPoints = b.points[me];

    function resetBall(toPlayer) {
      b.x = 0.5; b.y = 0.5;
      b.vx = (toPlayer === 0 ? 1 : -1) * 0.17;
      b.vy = rand(-0.12, 0.12);
      b.cool = 0.8;
      b.flash = 0;
    }

    return {
      update(dt) {
        t += dt;
        const W = api.W, H = api.H;
        const r = clamp(Math.min(W, H) * 0.075, 20, 56);
        const bx = (b.x - me * 0.5) * 2 * W;
        const by = b.y * H;
        b.flash = Math.max(0, b.flash - dt * 2);

        // La fisica la porta el jugador 1.
        if (me === 0) {
          b.cool = Math.max(0, b.cool - dt);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.y < 0.06) { b.y = 0.06; b.vy = Math.abs(b.vy); }
          if (b.y > 0.94) { b.y = 0.94; b.vy = -Math.abs(b.vy); }
          if (b.x <= 0) {
            b.points[1]++;
            api.addScoreTo(1, 50);
            b.vx = 0.17; resetBall(1);
            api.sfx.star();
            api.say(pick(['Punt per al rival! Torna-la a enviar!', 'Se t\'ha escapat la pilota…', 'Ups! Punt per a l\'altre!']), 'wow', 1400);
          } else if (b.x >= 1) {
            b.points[0]++;
            api.addScoreTo(0, 50);
            resetBall(0);
            api.sfx.star();
            api.say(pick(['Punt per a tu! Bona passada!', 'La pilota ha caigut al costat del rival!', 'Un punt més! Segueix així!']), 'cheer', 1400);
          }
        }

        if (b.cool > 0) return;
        // Nomes es pot tocar la pilota quan es a la propia meitat.
        if (bx < -r * 0.5 || bx > W + r * 0.5) return;
        // Toc: cal mantenir la mà sobre la pilota un instant.
        const hold = me === 0 ? d.hold0 || (d.hold0 = new Hold(0.12, 3)) : d.hold1 || (d.hold1 = new Hold(0.12, 3));
        const s = api.motion.sample(bx, by, r * 1.5);
        if (hold.update(dt, s > 0.12)) {
          b.vx = (me === 0 ? 1 : -1) * clamp(Math.abs(b.vx) * 1.12 + 0.02, 0.2, 0.42);
          b.vy = clamp(b.vy + rand(-0.08, 0.08), -0.22, 0.22);
          b.cool = 0.12;
          b.flash = 1;
          b.hits[me]++;
          api.addScore(10);
          api.sfx.bounce();
          api.particles.burst(bx, by, { count: 9, speed: 200, size: r * 0.13, colors: ['#fff', '#9fe4ff', '#ffe45c'], life: 0.45 });
          if (b.hits[me] % 5 === 0) api.say(pick(['Quina passada!', 'La pilota no para!', 'Bon toc!']), 'cheer', 1100);
        }

        if (b.points[me] !== lastPoints) { lastPoints = b.points[me]; }
      },
      draw(ctx, W, H) {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#0b3f66'); bg.addColorStop(1, '#04182c');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        // pista
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = Math.max(2, H * 0.004);
        for (let i = 1; i < 4; i++) {
          const x = (i / 4) * W;
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
        }
        ctx.setLineDash([12, 14]);
        ctx.beginPath(); ctx.moveTo(0, H * 0.5); ctx.lineTo(W, H * 0.5); ctx.stroke();
        ctx.restore();

        const r = clamp(Math.min(W, H) * 0.075, 20, 56);
        const bx = (b.x - me * 0.5) * 2 * W, by = b.y * H;
        if (bx > -r * 2 && bx < W + r * 2) {
          ctx.save();
          ctx.fillStyle = 'rgba(0,0,0,0.16)';
          ctx.beginPath(); ctx.ellipse(bx + r * 0.12, by + r * 0.18, r, r * 0.9, 0, 0, TAU); ctx.fill();
          if (ballArt) ctx.drawImage(ballArt, bx - r * 1.08, by - r * 1.08, r * 2.16, r * 2.16);
          else {
            const g = ctx.createRadialGradient(bx - r * 0.35, by - r * 0.35, r * 0.15, bx, by, r);
            g.addColorStop(0, '#fff'); g.addColorStop(1, '#9fe4ff');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, r, 0, TAU); ctx.fill();
            ctx.strokeStyle = '#0b2b4a'; ctx.lineWidth = 3; ctx.stroke();
          }
          if (b.flash > 0) {
            ctx.globalAlpha = b.flash * 0.8;
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
            ctx.beginPath(); ctx.arc(bx, by, r * (1.2 + (1 - b.flash) * 0.8), 0, TAU); ctx.stroke();
            ctx.globalAlpha = 1;
          }
          const hold = me === 0 ? d.hold0 : d.hold1;
          if (hold) drawHoldRing(ctx, bx, by, r * 1.28, hold.progress, '#ffffff');
          ctx.restore();
        }

        // Marcador del costat
        ctx.save();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '900 ' + Math.max(16, H * 0.05) + 'px "Baloo 2", "Nunito", system-ui, sans-serif';
        ctx.fillStyle = me === 0 ? '#ffd21f' : '#9be8ff';
        ctx.fillText(me === 0 ? 'TU · J1' : 'TU · J2', W / 2, H * 0.13);
        ctx.font = '800 ' + Math.max(12, H * 0.028) + 'px "Baloo 2", "Nunito", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.fillText('Punts: ' + b.points[me] + ' · Tocs: ' + b.hits[me], W / 2, H * 0.13 + Math.max(20, H * 0.05));
        ctx.restore();
      }
    };
  }
};
