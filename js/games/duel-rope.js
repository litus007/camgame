/* Duel de corda: NOMES 2 jugadors. Els dos estiren la mateixa corda des de la seva meitat. */
import { TAU, clamp, pick } from '../util.js';
import { loadArt } from '../art.js';

let pearlArt = null, knotArt = null;
loadArt('art/pearl.webp').then((im) => { pearlArt = im; });
loadArt('art/rope-knot.webp').then((im) => { knotArt = im; });

export default {
  id: 'duel-rope',
  title: 'Duel de corda',
  emoji: '🪢',
  color: '#f97316',
  tagline: 'Els dos estireu la mateixa corda. Qui porti la perla al seu costat guanya la ronda!',
  howto: 'Bellugueu el cos per estirar la corda cap al vostre costat. La perla del mig va cap a qui estira més fort. Cada ronda guanyada val 100 punts.',
  duration: 45,
  frame: 'full',
  stars: [100, 200, 300],
  duoOnly: true,
  create(api) {
    const d = api.duo;
    if (!d.rope) d.rope = { pos: 0.5, flash: 0, cool: 0, rounds: [0, 0] };
    const r = d.rope;
    const me = api.player;
    let t = 0, seen = r.rounds[me];

    return {
      update(dt) {
        t += dt;
        if (api.motion) d.pull[me] = api.motion.energySmooth;
        // La fisica de la corda la porta el jugador 1 per no moure-la dues vegades.
        if (me === 0) {
          r.flash = Math.max(0, r.flash - dt * 2);
          r.cool = Math.max(0, r.cool - dt);
          // Compara la forca dels dos: qui belluga mes estira mes.
          const diff = clamp(((d.pull[1] || 0) - (d.pull[0] || 0)) / 0.02, -1, 1);
          r.pos = clamp(r.pos + diff * dt * 0.42, 0, 1);
          if (r.cool <= 0 && (r.pos <= 0.02 || r.pos >= 0.98)) {
            const winner = r.pos <= 0.02 ? 0 : 1;
            r.rounds[winner]++;
            api.addScoreTo(winner, 100);
            r.cool = 1.5;
            r.pos = 0.5;
            r.flash = 1;
            api.sfx.star();
            api.say(winner === me
              ? pick(['Ronda guanyada! Que fort estires!', 'Pam! La perla és teva!', 'En Pop no t\'aturaria ni de bon tros!'])
              : pick(['El rival ha guanyat la ronda! Estira més!', 'Uf! Aquesta ronda se n\'ha anat!', 'Belluga més fort, que te la prenen!']),
            winner === me ? 'cheer' : 'wow', 1400);
          }
        }
        if (r.rounds[me] !== seen) {
          seen = r.rounds[me];
          if (me !== 0) {
            api.say(pick(['Ronda per a tu! Bona estirada!', 'La corda ve cap a tu!', 'Així! Guanyes la ronda!']), 'cheer', 1300);
          }
        }
      },
      draw(ctx, W, H) {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#7c2d12'); bg.addColorStop(0.55, '#46170a'); bg.addColorStop(1, '#1d0a05');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.fillStyle = 'rgba(255,180,90,0.1)';
        ctx.beginPath(); ctx.ellipse(W / 2, H * 0.8, W * 0.6, H * 0.16, 0, 0, TAU); ctx.fill();
        ctx.restore();

        const ropeY = H * 0.6;
        const tension = Math.abs((d.pull[0] || 0) - (d.pull[1] || 0));
        const sag = H * (0.04 + (1 - tension) * 0.05);
        // La corda es dibuixa en coordenades globals i cada meitat en veu la seva part.
        const g0 = -0.08, g1 = 1.08;
        const lx = (g) => (g - me * 0.5) * 2 * W;
        const ly = (g) => ropeY + Math.sin(Math.PI * clamp((g - g0) / (g1 - g0), 0, 1)) * sag;
        ctx.save();
        ctx.strokeStyle = '#e0b070'; ctx.lineWidth = Math.max(6, H * 0.018); ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i <= 16; i++) {
          const g = g0 + (g1 - g0) * (i / 16);
          const x = lx(g), y = ly(g);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();

        // Perla del mig
        const px = lx(r.pos), py = ly(r.pos);
        const pr = Math.max(12, Math.min(W, H) * 0.05);
        if (px > -pr * 2 && px < W + pr * 2) {
          ctx.save();
          const gl = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, pr * 0.15, px, py, pr * 1.7);
          gl.addColorStop(0, 'rgba(255,255,240,0.95)');
          gl.addColorStop(0.45, 'rgba(255,225,120,0.6)');
          gl.addColorStop(1, 'rgba(255,200,60,0)');
          ctx.fillStyle = gl;
          ctx.beginPath(); ctx.arc(px, py, pr * 1.7, 0, TAU); ctx.fill();
          if (pearlArt) ctx.drawImage(pearlArt, px - pr * 1.6, py - pr * 1.6, pr * 3.2, pr * 3.2);
          else { ctx.fillStyle = '#ffe45c'; ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill(); }
          ctx.restore();
        }

        // Nus al costat de cada jugador
        if (knotArt) {
          const kr = Math.min(W, H) * 0.08;
          const gx = me === 0 ? -0.02 : 1.02;
          ctx.save();
          ctx.translate(lx(gx), ly(gx));
          ctx.rotate(Math.sin(t * 1.2) * 0.05);
          ctx.drawImage(knotArt, -kr, -kr, kr * 2, kr * 2);
          ctx.restore();
        }

        // Etiqueta del costat
        ctx.save();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '900 ' + Math.max(16, H * 0.055) + 'px "Baloo 2", "Nunito", system-ui, sans-serif';
        ctx.fillStyle = me === 0 ? '#ffd21f' : '#9be8ff';
        ctx.fillText(me === 0 ? 'TU · J1' : 'TU · J2', W / 2, H * 0.16);
        ctx.font = '800 ' + Math.max(13, H * 0.03) + 'px "Baloo 2", "Nunito", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText('Rondes: ' + r.rounds[me], W / 2, H * 0.16 + Math.max(24, H * 0.06));
        ctx.restore();

        if (r.flash > 0) {
          ctx.fillStyle = (r.rounds[me] > 0 && r.flash > 0.4) ? 'rgba(255,220,90,' + (r.flash * 0.18) + ')' : 'rgba(255,120,90,' + (r.flash * 0.14) + ')';
          ctx.fillRect(0, 0, W, H);
        }
      }
    };
  }
};
