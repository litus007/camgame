/* Duel de bombolles: NOMES 2 jugadors. Cada meitat te les seves bombolles;
   guanya qui en peta mes abans que s'acabi el temps. */
import { TAU, clamp, lerp, rand, pick, Hold, drawHoldRing } from '../util.js';
import { loadArt } from '../art.js';

let bubbleArt = null;
loadArt('art/bubble.webp').then((im) => { bubbleArt = im; });

export default {
  id: 'duel-bubbles',
  title: 'Duel de bombolles',
  emoji: '🎈',
  color: '#ff6b5a',
  tagline: 'Duel a dos: cada jugador té bombolles a la seva meitat. Peta\'n més que el rival!',
  howto: 'Toca les bombolles de la teva meitat amb les mans. Les daurades valen 30 punts i les blaves, 10. Qui en faci més, guanya el duel!',
  duration: 45,
  stars: [120, 240, 360],
  duoOnly: true,
  create(api) {
    const list = [];
    let t = 0, spawnT = 0.25, combo = 0, comboT = 0, popped = 0;
    const mine = api.player === 0;
    api.setObjective(mine ? 'Peta les bombolles de la teva meitat!' : 'Peta les bombolles de la teva meitat!');

    function spawn() {
      const W = api.W, H = api.H, m = Math.min(W, H);
      const r = rand(0.038, 0.062) * m;
      const baseX = rand(r + 10, W - r - 10);
      list.push({
        baseX, x: baseX, y: H + r + 6, r, vy: rand(0.11, 0.17) * H,
        wob: rand(6, 20) * (m / 700), wf: rand(0.9, 2.1), ph: rand(0, TAU),
        age: 0, gold: Math.random() < 0.14, h: new Hold(0.2)
      });
    }
    function popBubble(b, i) {
      const pts = (b.gold ? 30 : 10) * (combo >= 8 ? 2 : 1);
      api.addScore(pts);
      popped++; combo++; comboT = 2.4;
      if (b.gold) api.sfx.star(); else api.sfx.pop(b.r);
      api.particles.burst(b.x, b.y, {
        count: b.gold ? 16 : 10, speed: 210, size: b.r * 0.14,
        colors: b.gold ? ['#ffe45c', '#ffb300', '#fff'] : ['rgba(255,255,255,0.9)', '#9fe4ff', '#ffb3a6'],
        life: 0.5, gravity: -120
      });
      list.splice(i, 1);
      if (popped % 8 === 0) api.say(pick(['Pam! Pam! Que ràpid!', 'Les teves mans són màgiques!', 'Continua així, ets imparable!']), 'cheer', 1400);
    }

    return {
      update(dt) {
        t += dt;
        comboT -= dt;
        if (comboT <= 0) combo = 0;
        if (combo >= 2) api.setObjective('Combo ×' + combo + '! Peta les bombolles!');
        spawnT -= dt;
        if (spawnT <= 0) {
          spawnT = lerp(0.50, 0.24, clamp(t / 45, 0, 1)) * rand(0.8, 1.2);
          spawn();
          if (t > 18 && Math.random() < 0.35 && list.length < 20) spawn();
        }
        for (let i = list.length - 1; i >= 0; i--) {
          const b = list[i];
          b.age += dt;
          b.y -= b.vy * dt;
          b.x = b.baseX + Math.sin(b.age * b.wf * 2 + b.ph) * b.wob;
          const s = api.motion.sample(b.x, b.y, b.r * 1.15);
          if (b.h.update(dt, s > 0.12)) { popBubble(b, i); continue; }
          if (b.y < -b.r * 1.6) list.splice(i, 1);
          else if (list.length > 24) list.splice(0, 1);
        }
      },
      draw(ctx, W, H) {
        // Fons suau propi de cada meitat per distingir els dos jugadors.
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        if (mine) { bg.addColorStop(0, 'rgba(47,155,255,0.20)'); bg.addColorStop(1, 'rgba(11,63,102,0.28)'); }
        else { bg.addColorStop(0, 'rgba(255,107,90,0.18)'); bg.addColorStop(1, 'rgba(90,25,25,0.28)'); }
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        for (const b of list) {
          const grow = Math.min(1, b.age * 6);
          const sc = grow < 1 ? 1 - (1 - grow) * 0.35 : 1;
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.scale(sc, sc);
          if (bubbleArt) {
            ctx.drawImage(bubbleArt, -b.r * 1.06, -b.r * 1.06, b.r * 2.12, b.r * 2.12);
            if (b.gold) {
              ctx.save();
              ctx.beginPath(); ctx.arc(0, 0, b.r * 0.95, 0, TAU); ctx.clip();
              ctx.globalCompositeOperation = 'lighter';
              ctx.fillStyle = 'rgba(255,190,30,0.55)';
              ctx.fillRect(-b.r, -b.r, b.r * 2, b.r * 2);
              ctx.restore();
              drawStar(ctx, 0, 0, b.r * 0.42, '#fff6c9', '#e89400');
            }
          } else {
            const g = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, b.r * 0.1, 0, 0, b.r);
            if (b.gold) {
              g.addColorStop(0, 'rgba(255,252,220,0.95)');
              g.addColorStop(0.6, 'rgba(255,205,50,0.55)');
              g.addColorStop(1, 'rgba(255,150,0,0.65)');
            } else {
              g.addColorStop(0, 'rgba(255,255,255,0.22)');
              g.addColorStop(0.7, mine ? 'rgba(150,225,255,0.12)' : 'rgba(255,190,180,0.12)');
              g.addColorStop(1, mine ? 'rgba(120,210,255,0.32)' : 'rgba(255,130,110,0.32)');
            }
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fill();
            ctx.lineWidth = Math.max(2, b.r * 0.08);
            ctx.strokeStyle = b.gold ? 'rgba(255,240,170,0.95)' : 'rgba(255,255,255,0.8)';
            ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = Math.max(2, b.r * 0.1);
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.arc(0, 0, b.r * 0.68, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke();
            if (b.gold) drawStar(ctx, 0, 0, b.r * 0.5, '#fff6c9', '#e89400');
          }
          drawHoldRing(ctx, 0, 0, b.r * 1.12, b.h.progress, b.gold ? '#fff3b0' : '#ffffff');
          ctx.restore();
        }
      }
    };
  }
};

function drawStar(ctx, x, y, r, fill, stroke) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.lineWidth = 2; ctx.strokeStyle = stroke; ctx.stroke(); }
  ctx.restore();
}
