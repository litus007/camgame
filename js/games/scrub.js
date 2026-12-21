/* Minijoc 1: Neteja el vidre. Fregues amb les mans i surt la imatge neta.
   Va per temps: cada vidre net dóna pas a un altre vidre brut fins que s'acaba el temps. */
import { TAU, clamp, rand, pick } from '../util.js';

const DIRT_COLORS = ['rgba(52,128,72,0.92)', 'rgba(98,74,40,0.9)', 'rgba(70,44,120,0.82)', 'rgba(30,96,118,0.88)'];

export default {
  id: 'scrub',
  title: 'Neteja el vidre',
  emoji: '🧽',
  color: '#27c7b8',
  tagline: 'Fregues amb les mans i deixes el vidre del fons marí ben net. Cada vidre net passa al següent!',
  howto: 'Mou les mans amunt i avall per netejar el vidre. Quan el deixes net, en surt un altre de brut. Neteja tants vidres com puguis abans que s\'acabi el temps!',
  duration: 45,
  stars: [1000, 2200, 3400],
  create(api) {
    const W = 480, H = 270;
    const dirt = document.createElement('canvas'); dirt.width = W; dirt.height = H;
    const dc = dirt.getContext('2d', { willReadFrequently: true });

    function makeDirt() {
      dc.clearRect(0, 0, W, H);
      // Una mica transparents perque es vegi la camera a sota.
      dc.fillStyle = 'rgba(16,58,52,0.72)'; dc.fillRect(0, 0, W, H);
      for (let i = 0; i < 30; i++) {
        const x = rand(0, W), y = rand(0, H), r = rand(22, 62);
        const g = dc.createRadialGradient(x, y, r * 0.15, x, y, r);
        g.addColorStop(0, pick(DIRT_COLORS)); g.addColorStop(1, 'rgba(16,58,52,0)');
        dc.fillStyle = g; dc.beginPath(); dc.arc(x, y, r, 0, TAU); dc.fill();
      }
      dc.fillStyle = 'rgba(210,230,220,0.18)';
      for (let i = 0; i < 70; i++) { dc.beginPath(); dc.arc(rand(0, W), rand(0, H), rand(1, 3.5), 0, TAU); dc.fill(); }
    }
    makeDirt();

    let progress = 0, measureT = 0, screens = 0, t = 0, flash = 0, lastPct = -1, scoreBase = 0;
    api.setObjective('Vidre 1! Neteja\'l!');

    function measure() {
      const d = dc.getImageData(0, 0, W, H).data;
      let clearPx = 0;
      const total = W * H;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 40) clearPx++;
      progress = clearPx / total;
    }

    // El fons net es veu a sota de la brutícia: aigua clara i reflexos.
    function drawClean(ctx, w, h) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(120,225,215,0.5)'); g.addColorStop(1, 'rgba(35,140,160,0.5)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(2, h * 0.012);
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += w / 10) {
          const y = h * (0.2 + i * 0.2) + Math.sin(x / w * 7 + t * 0.6 + i) * h * 0.03;
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    return {
      update(dt) {
        t += dt; flash = Math.max(0, flash - dt * 1.6);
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
          const pct = Math.round(progress * 100);
          if (pct !== lastPct) {
            lastPct = pct;
            api.setObjective('Vidre ' + (screens + 1) + ' · ' + pct + '% net');
            // Punts per la part netejada d'aquest vidre (la puntuacio nomes puja).
            const pts = Math.round(progress * 400);
            if (pts > scoreBase) { api.addScore(pts - scoreBase); scoreBase = pts; }
          }
          if (progress >= 0.9) {
            // Cada vidre net compta i dóna pas al seguent.
            flash = 1;
            screens++;
            api.addScore(300);
            api.setObjective('Vidre ' + (screens + 1) + '! Neteja\'l!');
            api.say(pick(['Vidre net! Ara un altre!', 'Molt bé! Un vidre més!', 'Net! Segueix així!']), 'cheer', 1600);
            api.sfx.good();
            progress = 0; lastPct = -1; scoreBase = 0;
            makeDirt();
          }
        }
      },
      draw(ctx, w, h) {
        drawClean(ctx, w, h);
        ctx.drawImage(dirt, 0, 0, w, h);
        ctx.save();
        ctx.fillStyle = 'rgba(4,24,44,0.72)';
        ctx.font = '900 ' + Math.max(16, h * 0.07) + 'px "Baloo 2", "Nunito", system-ui, sans-serif';
        ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
        ctx.fillText('Vidre ' + (screens + 1), w - h * 0.03, h - h * 0.03);
        ctx.restore();
        if (flash > 0) { ctx.fillStyle = 'rgba(180,255,240,' + (flash * 0.22) + ')'; ctx.fillRect(0, 0, w, h); }
      }
    };
  }
};
