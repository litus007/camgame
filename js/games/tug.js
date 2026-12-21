/* Minijoc 11: Estira la corda. Mou-te per arrossegar la perla cap al teu costat. */
import { TAU, clamp, pick } from '../util.js';
import { loadArt } from '../art.js';

let pearlArt = null, knotArt = null, popPullArt = null;
loadArt('art/pearl.webp').then((im) => { pearlArt = im; });
loadArt('art/rope-knot.webp').then((im) => { knotArt = im; });
loadArt('art/pop-cheer.webp').then((im) => { popPullArt = im; });

export default {
  id: 'tug',
  title: 'Estira la corda',
  emoji: '🪢',
  color: '#f97316',
  tagline: 'Estira la corda contra en Pop. Belluga el cos per arrossegar la perla!',
  howto: 'Belluga el cos i les mans per estirar la corda. Porta la perla al teu costat abans que en Pop t\'arrossegui a tu.',
  duration: 45,
  frame: 'full',
  stars: [200, 400, 650],
  create(api) {
    let p = 0.5, t = 0, wins = 0, losses = 0, flash = 0, sayT = 0;
    api.setObjective('Estira la corda cap al teu costat!');

    return {
      update(dt) {
        t += dt; flash = Math.max(0, flash - dt * 2); sayT -= dt;
        const e = api.motion.energySmooth;
        const playerPull = clamp(e / 0.09, 0, 1) * 0.36;
        const popPull = 0.17 + Math.sin(t * 1.3) * 0.05;
        p += (popPull - playerPull) * dt * 0.55;
        p = clamp(p, 0, 1);
        api.addScore((1 - p) * 9 * dt);

        if (p <= 0.05) {
          wins++;
          p = 0.5;
          api.addScore(60);
          api.sfx.star();
          flash = 1;
          api.particles.burst(api.W * 0.1, api.H * 0.62, {
            count: 22, speed: 280, size: 9, colors: ['#ffd21f', '#fff', '#ffa531'], life: 0.8, gravity: 240
          });
          api.say(pick(['Has guanyat la ronda! Que fort!', 'Pam! La perla és teva!', 'En Pop no et pot aturar!']), 'cheer', 1700);
          api.setObjective('Ronda guanyada! Torna a estirar!');
        } else if (p >= 0.95) {
          losses++;
          p = 0.5;
          api.sfx.bad();
          flash = 1;
          api.say(pick(['En Pop t\'ha arrossegat! Belluga més!', 'Uf! En Pop és fort… Mou-te més de pressa!', 'Aquesta ronda és del Pop!']), 'wow', 1700);
          api.setObjective('En Pop guanya! Belluga el cos per estirar!');
        }
      },
      draw(ctx, W, H) {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#7c2d12'); bg.addColorStop(0.55, '#46170a'); bg.addColorStop(1, '#1d0a05');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        // terra
        ctx.save();
        ctx.fillStyle = 'rgba(255,180,90,0.1)';
        ctx.beginPath(); ctx.ellipse(W / 2, H * 0.78, W * 0.55, H * 0.16, 0, 0, TAU); ctx.fill();
        ctx.restore();

        const ropeY = H * 0.62, x0 = W * 0.06, x1 = W * 0.94;
        // corda amb fleca segons tensió
        ctx.save();
        ctx.strokeStyle = '#e0b070'; ctx.lineWidth = Math.max(6, H * 0.018); ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, ropeY - H * 0.06);
        ctx.quadraticCurveTo(W / 2, ropeY + H * (0.06 - p * 0.1), x1, ropeY - H * 0.06);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(120,70,20,0.5)'; ctx.lineWidth = Math.max(2, H * 0.005);
        for (let i = 1; i < 12; i++) {
          const k = i / 12;
          const x = x0 + (x1 - x0) * k;
          const y = ropeY - H * 0.06 + (H * (0.12 - p * 0.1)) * k * (1 - k) * 2;
          ctx.beginPath(); ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4); ctx.stroke();
        }
        ctx.restore();

        // perla (marcador)
        const px = x0 + (x1 - x0) * p;
        const py = ropeY - H * 0.06 + H * (0.12 - p * 0.1) * p * (1 - p) * 2;
        const pr = Math.max(12, Math.min(W, H) * 0.045);
        ctx.save();
        const gl = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, pr * 0.15, px, py, pr * 1.6);
        gl.addColorStop(0, 'rgba(255,255,240,0.95)');
        gl.addColorStop(0.4, 'rgba(255,225,120,0.65)');
        gl.addColorStop(1, 'rgba(255,200,60,0)');
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.arc(px, py, pr * 1.6, 0, TAU); ctx.fill();
        if (pearlArt) {
          ctx.drawImage(pearlArt, px - pr * 1.7, py - pr * 1.7, pr * 3.4, pr * 3.4);
        } else {
          const pg = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.35, pr * 0.1, px, py, pr);
          pg.addColorStop(0, '#fffdf0'); pg.addColorStop(0.5, '#ffe45c'); pg.addColorStop(1, '#e08a00');
          ctx.fillStyle = pg;
          ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 3; ctx.stroke();
        }
        ctx.restore();
        // nus de corda a la punta del jugador
        if (knotArt) {
          const kr = Math.min(W, H) * 0.075;
          ctx.save();
          ctx.translate(x0, ropeY - H * 0.06);
          ctx.rotate(Math.sin(t * 1.2) * 0.05);
          ctx.drawImage(knotArt, -kr, -kr, kr * 2, kr * 2);
          ctx.restore();
        }

        // costat del jugador
        ctx.save();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '900 ' + Math.max(18, H * 0.06) + 'px "Baloo 2", "Nunito", system-ui, sans-serif';
        ctx.fillStyle = '#ffd21f'; ctx.fillText('TU', W * 0.16, H * 0.24);
        ctx.fillStyle = '#9be8ff'; ctx.fillText('EN POP', W * 0.82, H * 0.24);
        ctx.restore();
        // en Pop estirant
        drawPopPull(ctx, W * 0.86, H * 0.55, Math.min(W, H) * 0.11, t);
        // mans del jugador
        drawHandsPull(ctx, W * 0.13, H * 0.55, Math.min(W, H) * 0.09, t);

        // barra de força
        const bw = W * 0.5, bh = Math.max(10, H * 0.022), bx = (W - bw) / 2, by = H * 0.88;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, bh / 2) : ctx.rect(bx, by, bw, bh); ctx.fill();
        ctx.fillStyle = p < 0.5 ? '#5ee08a' : '#ff8a76';
        const fillW = Math.max(bh, bw * (p < 0.5 ? (0.5 - p) * 2 : (p - 0.5) * 2));
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(p < 0.5 ? bx + bw / 2 - fillW : bx + bw / 2, by, fillW, bh, bh / 2) : ctx.rect(bx, by, fillW, bh);
        ctx.fill();
        ctx.restore();

        if (flash > 0) {
          ctx.fillStyle = p > 0.5 ? 'rgba(255,120,90,' + (flash * 0.16) + ')' : 'rgba(255,220,90,' + (flash * 0.16) + ')';
          ctx.fillRect(0, 0, W, H);
        }
      }
    };
  }
};

function drawPopPull(ctx, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);
  if (popPullArt) {
    ctx.rotate(Math.sin((t || 0) * 1.3) * 0.06);
    ctx.drawImage(popPullArt, -r * 1.55, -r * 1.55, r * 3.1, r * 3.1);
    ctx.restore();
    return;
  }
  // Recanvi dibuixat en codi.
  // braços
  ctx.strokeStyle = '#e8a800'; ctx.lineWidth = r * 0.3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.1); ctx.lineTo(-r * 1.15, -r * 0.25); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-r * 0.3, r * 0.5); ctx.lineTo(-r * 0.9, r * 0.8); ctx.stroke();
  // cos
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.15, 0, 0, r);
  g.addColorStop(0, '#fff3a0'); g.addColorStop(0.55, '#ffd21f'); g.addColorStop(1, '#e8a800');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#0b2b4a'; ctx.lineWidth = Math.max(2, r * 0.09); ctx.stroke();
  // ulls decidits
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.15, r * 0.22, 0, TAU); ctx.arc(r * 0.22, -r * 0.15, r * 0.22, 0, TAU); ctx.fill();
  ctx.fillStyle = '#0b2b4a';
  ctx.beginPath(); ctx.arc(-r * 0.26, -r * 0.13, r * 0.1, 0, TAU); ctx.arc(r * 0.26, -r * 0.13, r * 0.1, 0, TAU); ctx.fill();
  // celles
  ctx.strokeStyle = '#0b2b4a'; ctx.lineWidth = Math.max(2, r * 0.08);
  ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.46); ctx.lineTo(-r * 0.1, -r * 0.34); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r * 0.5, -r * 0.46); ctx.lineTo(r * 0.05, -r * 0.34); ctx.stroke();
  // boca
  ctx.beginPath(); ctx.arc(0, r * 0.3, r * 0.24, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  ctx.restore();
}

function drawHandsPull(ctx, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(0, s * r * 1.1);
    ctx.rotate(s * Math.PI / 2);
    ctx.fillStyle = '#ffd9b3';
    ctx.strokeStyle = '#0b2b4a'; ctx.lineWidth = Math.max(2, r * 0.12);
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-r * 0.5, -r * 0.45, r, r * 1.15, r * 0.4) : ctx.rect(-r * 0.5, -r * 0.45, r, r * 1.15);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(224,169,123,0.9)'; ctx.lineWidth = Math.max(1.5, r * 0.07);
    for (const k of [-0.22, 0, 0.22]) {
      ctx.beginPath(); ctx.moveTo(k * r, r * 0.2); ctx.lineTo(k * r, r * 0.6); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
