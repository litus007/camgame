/* Minijoc 9: El ritme del Pop. Toca les notes quan arriben a la línia. */
import { TAU, clamp, rand, Hold, drawHoldRing } from '../util.js';
import { loadArt } from '../art.js';

let noteArt = null;
loadArt('art/note.webp').then((im) => { noteArt = im; });

export default {
  id: 'rhythm',
  title: 'El ritme del Pop',
  emoji: '🎵',
  color: '#ec4899',
  tagline: 'Les notes baixen. Toca-les quan arriben a la línia brillant!',
  howto: 'Les notes baixen per tres carrils. Posa la mà al carril just quan la nota arriba a la línia brillant.',
  duration: 45,
  stars: [300, 600, 900],
  create(api) {
    const notes = [];
    let t = 0, beatT = 0.9, combo = 0, best = 0, flash = 0, hitPulse = 0;
    const laneX = (i, W) => W * ((i + 0.5) / 3);
    api.setObjective('Segueix el ritme i toca les notes!');

    function spawn() {
      const W = api.W, H = api.H;
      const i = (Math.random() * 3) | 0;
      const r = clamp(Math.min(W / 3, H) * 0.085, 16, 44);
      notes.push({ lane: i, x: laneX(i, W), y: -r * 2, r, vy: (H * 0.8 + r * 2) / 2.3, h: new Hold(0.08, 4), ph: rand(0, TAU) });
    }

    return {
      update(dt) {
        t += dt; flash = Math.max(0, flash - dt * 2.5); hitPulse = Math.max(0, hitPulse - dt * 3);
        const W = api.W, H = api.H, hitY = H * 0.8;
        beatT -= dt;
        if (beatT <= 0) { beatT = rand(0.55, 0.85) * (Math.random() < 0.15 ? 1.5 : 1); spawn(); }

        for (let i = notes.length - 1; i >= 0; i--) {
          const n = notes[i];
          n.y += n.vy * dt;
          n.ph += dt * 6;
          // Nomes compta el toc si la nota es a prop de la linia.
          const inZone = Math.abs(n.y - hitY) < H * 0.16;
          const s = api.motion.sample(n.x, n.y, n.r * 1.5);
          if (n.h.update(dt, inZone && s > 0.1)) {
            const d = Math.abs(n.y - hitY);
            const perfect = d < H * 0.055;
            api.addScore(perfect ? 20 : 10);
            combo++; best = Math.max(best, combo);
            hitPulse = 1;
            api.sfx.beep();
            api.particles.burst(n.x, n.y, {
              count: perfect ? 14 : 8, speed: 220, size: n.r * 0.12,
              colors: ['#ffd1ea', '#fff', '#ff6bc0'], life: 0.5
            });
            if (perfect && combo >= 8) { api.say('Ritme perfecte! Que bé que hi vas!', 'cheer', 1200); combo = 0; }
            notes.splice(i, 1);
            continue;
          }
          if (n.y > hitY + H * 0.13) {
            notes.splice(i, 1);
            combo = 0;
            api.sfx.bad();
            flash = 0.5;
            api.setObjective('Aquest se t\'ha escapat! Torna a seguir el ritme.');
          }
        }
      },
      draw(ctx, W, H) {
        const hitY = H * 0.8;
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#3b0a3a'); bg.addColorStop(0.6, '#2a0a3f'); bg.addColorStop(1, '#140626');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        // carrils
        const laneW = W / 3;
        ctx.save();
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.02)';
          ctx.fillRect(i * laneW, 0, laneW, H);
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(i * laneW, 0); ctx.lineTo(i * laneW, H); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W, H); ctx.stroke();
        ctx.restore();
        // línia de cop
        const glow = 0.5 + Math.sin(t * 6) * 0.18 + hitPulse * 0.4;
        ctx.save();
        const g = ctx.createLinearGradient(0, hitY - H * 0.06, 0, hitY + H * 0.06);
        g.addColorStop(0, 'rgba(255,107,192,0)');
        g.addColorStop(0.5, 'rgba(255,107,192,' + (0.35 * glow) + ')');
        g.addColorStop(1, 'rgba(255,107,192,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, hitY - H * 0.06, W, H * 0.12);
        ctx.strokeStyle = 'rgba(255,190,235,' + (0.7 + hitPulse * 0.3) + ')';
        ctx.lineWidth = Math.max(3, H * 0.008);
        ctx.beginPath(); ctx.moveTo(0, hitY); ctx.lineTo(W, hitY); ctx.stroke();
        ctx.restore();
        // notes
        for (const n of notes) {
          const r = n.r;
          ctx.save();
          ctx.translate(n.x, n.y);
          if (noteArt) {
            ctx.drawImage(noteArt, -r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
          } else {
            // Recanvi dibuixat en codi.
            const grd = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
            grd.addColorStop(0, '#ffe6f4'); grd.addColorStop(0.45, '#ff6bc0'); grd.addColorStop(1, '#a81f6f');
            ctx.fillStyle = grd;
            ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
            ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, r * 0.1); ctx.stroke();
            ctx.fillStyle = 'rgba(60,0,40,0.75)';
            ctx.beginPath(); ctx.ellipse(0, 0, r * 0.28, r * 0.18, -0.4, 0, TAU); ctx.fill();
            ctx.strokeStyle = 'rgba(60,0,40,0.75)'; ctx.lineWidth = Math.max(2, r * 0.09);
            ctx.beginPath(); ctx.moveTo(r * 0.18, -r * 0.06); ctx.lineTo(r * 0.18, -r * 0.6); ctx.stroke();
          }
          drawHoldRing(ctx, 0, 0, r * 1.2, n.h.progress, '#ffffff');
          ctx.restore();
        }
        // combo
        if (combo > 1) {
          ctx.save();
          ctx.font = '900 ' + Math.max(18, H * 0.05) + 'px "Baloo 2", "Nunito", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(255,220,240,0.9)';
          ctx.fillText('Combo ×' + combo, W / 2, H * 0.19);
          ctx.restore();
        }
        if (flash > 0) { ctx.fillStyle = 'rgba(255,60,60,' + (flash * 0.16) + ')'; ctx.fillRect(0, 0, W, H); }
      }
    };
  }
};
