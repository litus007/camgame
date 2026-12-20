/* Minijoc 1: Neteja el vidre. Fregues amb les mans i surt la imatge neta. */
import { TAU, clamp, rand, pick } from '../util.js';

export default {
  id: 'scrub',
  title: 'Neteja el vidre',
  emoji: '🧽',
  color: '#27c7b8',
  tagline: 'Fregues amb les mans i deixes el vidre del fons marí ben net.',
  howto: 'Mou les mans amunt i avall per sobre del vidre. Neteja el màxim possible abans que s\'acabi el temps!',
  duration: 45,
  stars: [400, 700, 900],
  create(api) {
    const W = 480, H = 270;
    const dirt = document.createElement('canvas'); dirt.width = W; dirt.height = H;
    const dc = dirt.getContext('2d', { willReadFrequently: true });
    (function makeDirt() {
      dc.fillStyle = 'rgba(16,58,52,0.9)'; dc.fillRect(0, 0, W, H);
      for (let i = 0; i < 30; i++) {
        const x = rand(0, W), y = rand(0, H), r = rand(22, 62);
        const col = pick(['rgba(52,128,72,0.92)', 'rgba(98,74,40,0.9)', 'rgba(70,44,120,0.82)', 'rgba(30,96,118,0.88)']);
        const g = dc.createRadialGradient(x, y, r * 0.15, x, y, r);
        g.addColorStop(0, col); g.addColorStop(1, 'rgba(16,58,52,0)');
        dc.fillStyle = g; dc.beginPath(); dc.arc(x, y, r, 0, TAU); dc.fill();
      }
      dc.fillStyle = 'rgba(210,230,220,0.18)';
      for (let i = 0; i < 70; i++) { dc.beginPath(); dc.arc(rand(0, W), rand(0, H), rand(1, 3.5), 0, TAU); dc.fill(); }
    })();
    let progress = 0, measureT = 0, milestone = 0, lastScore = 0;
    api.setObjective('Neteja el vidre! Frega amb les mans.');

    function measure() {
      const d = dc.getImageData(0, 0, W, H).data;
      let clear = 0, total = W * H;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 40) clear++;
      progress = clear / total;
    }

    return {
      update(dt) {
        // Fregar: esborra la brutícia on hi ha moviment.
        dc.save();
        dc.globalCompositeOperation = 'destination-out';
        let foams = 0;
        const Ws = api.W, Hs = api.H;
        api.motion.forEachActiveNow(0.3, (sx, sy, v) => {
          const nx = sx / Ws, ny = sy / Hs;
          if (nx < -0.05 || nx > 1.05 || ny < -0.05 || ny > 1.05) return;
          const x = nx * W, y = ny * H, r = 8 + v * 9;
          dc.fillStyle = 'rgba(0,0,0,0.45)';
          dc.beginPath(); dc.arc(x, y, r * 1.5, 0, TAU); dc.fill();
          dc.fillStyle = 'rgba(0,0,0,0.9)';
          dc.beginPath(); dc.arc(x, y, r * 0.7, 0, TAU); dc.fill();
          if (foams < 2 && Math.random() < 0.25) { foams++; api.particles.burst(sx, sy, { count: 1, speed: 40, colors: ['rgba(255,255,255,0.85)'], size: rand(2, 4.5), life: 0.5, gravity: -80 }); }
        });
        dc.restore();

        measureT -= dt;
        if (measureT <= 0) {
          measureT = 0.3;
          measure();
          api.addScore(0); // actualitza la vista
          const pct = Math.round(progress * 100);
          api.setObjective('Neteja el vidre! ' + pct + '%');
          // La puntuació es basa en el percentatge netejat.
          const target = Math.floor(progress * 1000);
          if (target > 0) api.addScore(target - lastScore); lastScore = target;
          if (progress > 0.25 && milestone < 1) { milestone = 1; api.say('Molt bé! Ja es veu la meitat del fons marí!', 'cheer', 1800); }
          if (progress > 0.55 && milestone < 2) { milestone = 2; api.say('Ui, que net! Continua així!', 'cheer', 1800); api.sfx.good(); }
          if (progress > 0.8 && milestone < 3) { milestone = 3; api.say('Gairebé ho tens! Una mica més!', 'cheer', 1800); api.sfx.good(); }
          if (progress >= 0.93) { api.say('Brutal! El vidre ha quedat net com un mirall!', 'cheer', 2000); api.finish(); }
        }
      },
      draw(ctx, w, h) {
        ctx.drawImage(dirt, 0, 0, w, h);
      }
    };
  }
};
