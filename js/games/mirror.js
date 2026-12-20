/* Minijoc 6: El mirall boig. Toca les dianes mentre la imatge gira i es capgira. */
import { TAU, rand, pick, Hold, drawHoldRing } from '../util.js';

export default {
  id: 'mirror',
  title: 'El mirall boig',
  emoji: '🪞',
  color: '#7c5cff',
  tagline: 'La imatge gira i es capgira. Segueix les dianes amb les mans!',
  howto: 'Toca les dianes amb les mans. Cada pocs segons el mirall gira: busca la diana on toca i mantén-hi la mà.',
  duration: 45,
  stars: [180, 360, 540],
  create(api) {
    const targets = [];
    let rot = 0, rotTarget = 0, rotT = 5, t = 0, round = 0, flash = 0, combo = 0, comboT = 0;
    api.setObjective('Toca les dianes del mirall!');

    function spawnSet() {
      targets.length = 0;
      const W = api.W, H = api.H, m = Math.min(W, H);
      const n = 3 + Math.min(2, Math.floor(round / 2));
      for (let i = 0; i < n; i++) {
        const r = rand(0.065, 0.09) * m;
        let x = 0, y = 0;
        for (let tries = 0; tries < 40; tries++) {
          x = rand(r * 1.3, W - r * 1.3);
          y = rand(r * 1.3, H - r * 1.3);
          if (!targets.some((o) => Math.hypot(o.x - x, o.y - y) < (o.r + r) * 1.5)) break;
        }
        targets.push({ x, y, r, h: new Hold(0.25), ph: rand(0, TAU) });
      }
    }
    spawnSet();

    // Posició del món girada -> posició a la pantalla.
    const toScreen = (x, y) => {
      const cx = api.W / 2, cy = api.H / 2, dx = x - cx, dy = y - cy;
      const c = Math.cos(rot), s = Math.sin(rot);
      return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c };
    };

    return {
      update(dt) {
        t += dt; rotT -= dt; flash = Math.max(0, flash - dt * 2); comboT -= dt;
        if (comboT <= 0) combo = 0;

        if (rotT <= 0) {
          rotT = rand(5, 7.5);
          rotTarget += pick([Math.PI / 2, -Math.PI / 2, Math.PI, -Math.PI]);
          targets.forEach((o) => o.h.reset());
          api.sfx.swoosh();
          flash = 0.6;
        }
        rot += (rotTarget - rot) * Math.min(1, dt * 4.2);
        if (Math.abs(rotTarget - rot) < 0.002) rot = rotTarget;

        for (let i = targets.length - 1; i >= 0; i--) {
          const o = targets[i];
          const p = toScreen(o.x, o.y);
          const s = api.motion.sample(p.x, p.y, o.r * 1.15);
          if (o.h.update(dt, s > 0.12)) {
            api.addScore(15);
            api.sfx.pop(o.r);
            api.particles.burst(p.x, p.y, {
              count: 12, speed: 200, size: o.r * 0.12,
              colors: ['#d9ccff', '#a78bfa', '#fff'], life: 0.5
            });
            combo++; comboT = 2.2;
            if (combo >= 6) { api.say(pick(['El mirall no et pot seguir!', 'Uau! Que ràpid!', 'Ets un espill màgic!']), 'cheer', 1400); combo = 0; }
            targets.splice(i, 1);
          }
        }
        if (targets.length === 0) {
          round++;
          api.addScore(20);
          api.say(pick(['Dianes netes! El mirall gira!', 'Perfecte! Una altra volta!', 'Bé! Compte, que es mou!']), 'cheer', 1400);
          spawnSet();
        }
      },
      draw(ctx, W, H) {
        ctx.save();
        ctx.translate(W / 2, H / 2); ctx.rotate(rot); ctx.translate(-W / 2, -H / 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.13)';
        ctx.lineWidth = 3; ctx.setLineDash([18, 22]);
        ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.min(W, H) * 0.44, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.min(W, H) * 0.3, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        for (const o of targets) {
          const r = o.r * (1 + Math.sin(t * 3 + o.ph) * 0.04);
          ctx.save();
          ctx.translate(o.x, o.y);
          const g = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
          g.addColorStop(0, 'rgba(255,255,255,0.95)');
          g.addColorStop(0.4, 'rgba(187,157,255,0.85)');
          g.addColorStop(1, 'rgba(90,60,200,0.25)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(3, r * 0.12); ctx.stroke();
          ctx.fillStyle = 'rgba(60,30,140,0.8)';
          ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, TAU); ctx.fill();
          drawHoldRing(ctx, 0, 0, r * 1.14, o.h.progress, '#fff3b0');
          ctx.restore();
        }
        ctx.restore();
        if (flash > 0) { ctx.fillStyle = 'rgba(190,160,255,' + (flash * 0.2) + ')'; ctx.fillRect(0, 0, W, H); }
      }
    };
  }
};
