/* Minijoc 5: Mou-te i congela't. Mou el cos quan toca i queda't quiet quan es congela. */
import { TAU, clamp, pick } from '../util.js';

export default {
  id: 'statue',
  title: 'Mou-te i congela\'t',
  emoji: '❄️',
  color: '#8b5cf6',
  tagline: 'Mou tot el cos quan et digui en Pop… i queda\'t quiet quan es congeli!',
  howto: 'Quan surti MOU-TE, belluga el cos per guanyar punts. Quan surti CONGELA\'T, no et moguis gens! Tens tres vides.',
  duration: 45,
  frame: 'full',
  stars: [130, 260, 380],
  create(api) {
    const MOVE_T = 4.2, FREEZE_T = 3.8;
    let lives = 3, phase = 'move', phaseT = MOVE_T, total = MOVE_T, grace = 0, flash = 0, t = 0;
    api.setLives(3);

    function setPhase(p) {
      phase = p; total = p === 'move' ? MOVE_T : FREEZE_T; phaseT = total; flash = 0;
      if (p === 'move') {
        api.setObjective('MOU-TE! Belluga tot el cos');
        api.say(pick(['Mou-te, mou-te! Salta i belluga les mans!', 'Ara toca moure\'s! Endavant!']), 'cheer', 1500);
        api.sfx.cmdMove();
      } else {
        grace = 0.5;
        api.setObjective('CONGELA\'T! No et moguis');
        api.say(pick(['Congela\'t! Quiet, quiet…', 'Ara et toca quedar-te ben quiet!', 'Congela\'t com un gel!']), 'wow', 1500);
        api.sfx.cmdFreeze();
      }
    }
    setPhase('move');

    return {
      update(dt) {
        t += dt; phaseT -= dt; flash = Math.max(0, flash - dt * 2);
        const e = api.motion.energyFast;
        if (phase === 'move') {
          const eff = clamp(e / 0.055, 0, 1);
          api.addScore(eff * 14 * dt);
          if (phaseT <= 0) setPhase('freeze');
        } else {
          if (grace > 0) grace -= dt;
          else if (e > 0.03) {
            lives--; api.setLives(lives);
            api.sfx.bad(); flash = 1;
            api.say(pick(['Ups! T\'he vist moure\'t!', 'Quiet! T\'has mogut una mica!', 'Ui! Un tentacle t\'ha traït!']), 'wow', 1500);
            if (lives <= 0) { api.say('Ho has intentat! La propera vegada et sortirà millor.', 'wow', 2200); api.finish(); return; }
            phaseT = Math.min(phaseT, 1.0);
            grace = phaseT;
          }
          if (phaseT <= 0) {
            api.addScore(15);
            api.say(pick(['Perfecte! Has aguantat!', 'Molt bé! Congelat com un gel!', 'Genial! Ni un múscul!']), 'cheer', 1500);
            api.sfx.good();
            setPhase('move');
          }
        }
      },
      draw(ctx, W, H) {
        const e = clamp(api.motion.energyFast / 0.055, 0, 1);
        const isMove = phase === 'move';
        // marc de color
        ctx.save();
        ctx.lineWidth = Math.max(8, Math.min(W, H) * 0.022);
        if (!isMove) {
          const g = ctx.createLinearGradient(0, 0, 0, H);
          g.addColorStop(0, 'rgba(120,220,255,0.16)'); g.addColorStop(0.4, 'rgba(120,220,255,0)');
          g.addColorStop(0.6, 'rgba(120,220,255,0)'); g.addColorStop(1, 'rgba(120,220,255,0.16)');
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        }
        ctx.strokeStyle = isMove ? 'rgba(255,215,60,0.85)' : 'rgba(130,225,255,0.9)';
        ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, W - ctx.lineWidth, H - ctx.lineWidth);
        if (flash > 0) { ctx.fillStyle = 'rgba(255,60,60,' + (flash * 0.35) + ')'; ctx.fillRect(0, 0, W, H); }
        ctx.restore();

        // text gran del comandament
        const size = clamp(H * 0.11, 44, 128);
        ctx.save();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '900 ' + size + 'px "Baloo 2", "Nunito", "Segoe UI", system-ui, sans-serif';
        const bounce = isMove ? 1 + Math.sin(t * 9) * 0.045 : 1;
        ctx.translate(W / 2, H * 0.3);
        ctx.scale(bounce, bounce);
        ctx.lineJoin = 'round';
        ctx.lineWidth = size * 0.16; ctx.strokeStyle = 'rgba(4,24,44,0.9)';
        const label = isMove ? 'MOU-TE!' : 'CONGELA\'T!';
        ctx.strokeText(label, 0, 0);
        ctx.fillStyle = isMove ? '#ffd21f' : '#9be8ff';
        ctx.fillText(label, 0, 0);
        ctx.restore();

        // barra del torn
        const bw = Math.min(W * 0.5, 520), bh = 16, bx = (W - bw) / 2, by = H * 0.3 + size * 0.78;
        ctx.save();
        ctx.fillStyle = 'rgba(4,24,44,0.6)';
        roundRect(ctx, bx, by, bw, bh, bh / 2); ctx.fill();
        ctx.fillStyle = isMove ? '#ffd21f' : '#7fe0ff';
        roundRect(ctx, bx, by, Math.max(bh, bw * clamp(phaseT / total, 0, 1)), bh, bh / 2); ctx.fill();
        ctx.restore();

        // medidor de moviment
        const mw = Math.min(W * 0.3, 300), mh = 14, mx = (W - mw) / 2, my = H - Math.max(34, H * 0.06);
        ctx.save();
        ctx.fillStyle = 'rgba(4,24,44,0.6)'; roundRect(ctx, mx, my, mw, mh, mh / 2); ctx.fill();
        const bad = !isMove && e > 0.03;
        ctx.fillStyle = bad ? '#ff5a5f' : (isMove ? '#5ee08a' : '#7fe0ff');
        roundRect(ctx, mx, my, Math.max(mh, mw * e), mh, mh / 2); ctx.fill();
        ctx.font = '800 ' + Math.max(12, mh * 1.05) + 'px "Baloo 2", "Nunito", "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.fillStyle = '#dff3ff';
        ctx.fillText('moviment', W / 2, my - mh * 0.75);
        ctx.restore();
      }
    };
  }
};

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
