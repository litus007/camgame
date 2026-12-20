/* Minijoc 10: Seqüència màgica. Memoritza l'ordre de les bombolles i toca-les igual. */
import { TAU, clamp, rand, Hold, drawHoldRing } from '../util.js';

const PADS = [
  { fx: 0.28, fy: 0.34, color: '#ffd21f', emoji: '⭐' },
  { fx: 0.72, fy: 0.34, color: '#2f9bff', emoji: '💧' },
  { fx: 0.28, fy: 0.68, color: '#ff6b5a', emoji: '🔥' },
  { fx: 0.72, fy: 0.68, color: '#5ee08a', emoji: '🍀' }
];

export default {
  id: 'sequence',
  title: 'Seqüència màgica',
  emoji: '🧠',
  color: '#f59e0b',
  tagline: 'En Pop encén bombolles en un ordre. Repeteix-lo de memòria!',
  howto: 'Mira l\'ordre en què s\'encenen les bombolles. Després toca-les amb la mà en el mateix ordre.',
  duration: 45,
  stars: [100, 200, 320],
  create(api) {
    let seq = [], step = 0, inputIdx = 0, mode = 'show', timer = 0, t = 0, level = 1;
    let flashPad = -1, flashOk = 0, flashBad = 0, glow = -1;
    const pads = PADS.map((p) => ({ ...p, h: new Hold(0.2) }));
    api.setObjective('Mira l\'ordre de les bombolles!');

    const padR = () => clamp(Math.min(api.W * 0.16, api.H * 0.19), 34, 110);
    const padXY = (p) => ({ x: p.fx * api.W, y: p.fy * api.H });

    function newSequence(len) {
      seq = [];
      for (let i = 0; i < len; i++) seq.push((Math.random() * pads.length) | 0);
      startShow();
    }
    function startShow() {
      mode = 'show'; step = 0; inputIdx = 0; timer = 0.7; glow = -1;
      api.setObjective('Mira bé l\'ordre…');
    }
    function startInput() {
      mode = 'input'; glow = -1; timer = 0;
      pads.forEach((p) => p.h.reset());
      api.setObjective('Ara tu! Toca les bombolles en el mateix ordre.');
      api.say('Ara tu! Repeteix l\'ordre!', 'happy', 1500);
    }
    newSequence(3);

    return {
      update(dt) {
        t += dt; flashOk = Math.max(0, flashOk - dt * 2.5); flashBad = Math.max(0, flashBad - dt * 2.5);
        const W = api.W, H = api.H, rr = padR();

        if (mode === 'show') {
          timer -= dt;
          if (timer <= 0) {
            if (step < seq.length) {
              glow = seq[step];
              flashPad = seq[step];
              timer = 0.6;
              api.sfx.click();
              step++;
            } else if (glow >= 0) {
              glow = -1;
              timer = 0.35;
            } else startInput();
          }
        } else if (mode === 'input') {
          for (let i = 0; i < pads.length; i++) {
            const p = pads[i], pos = padXY(p);
            const s = api.motion.sample(pos.x, pos.y, rr * 1.15);
            if (p.h.update(dt, s > 0.12)) {
              if (seq[inputIdx] === i) {
                inputIdx++;
                flashPad = i; flashOk = 1;
                api.sfx.pop(rr);
                api.particles.burst(pos.x, pos.y, { count: 8, speed: 180, size: 7, colors: [p.color, '#fff'], life: 0.45 });
                api.addScore(10);
                if (inputIdx >= seq.length) {
                  api.addScore(20 + level * 10);
                  api.sfx.good();
                  level++;
                  api.setObjective('Perfecte! Nivell ' + level + '!');
                  api.say(level > 4 ? 'Memòria de pop! Increïble!' : 'Molt bé! Una seqüència més llarga!', 'cheer', 1500);
                  mode = 'ok'; timer = 0.9;
                }
              } else {
                mode = 'fail'; timer = 1.3;
                flashBad = 1; flashPad = i;
                api.sfx.bad();
                api.setObjective('Aquest no era! Torna-ho a mirar.');
                api.say('Ui! Aquest no era. Torna-ho a mirar!', 'wow', 1600);
              }
            }
          }
        } else if (mode === 'ok') {
          timer -= dt;
          if (timer <= 0) newSequence(Math.min(7, 3 + level - 1));
        } else if (mode === 'fail') {
          timer -= dt;
          if (timer <= 0) startShow();
        }
        if (flashOk > 0 || flashBad > 0) flashPad = -1;
      },
      draw(ctx, W, H) {
        const bg = ctx.createRadialGradient(W / 2, H * 0.5, 20, W / 2, H * 0.5, Math.max(W, H) * 0.7);
        bg.addColorStop(0, '#3d2a6b'); bg.addColorStop(1, '#120b28');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        const rr = padR();

        for (let i = 0; i < pads.length; i++) {
          const p = pads[i], pos = padXY(p);
          const lit = (mode === 'show' && glow === i && Math.floor(t * 8) % 2 === 0) || flashPad === i;
          ctx.save();
          ctx.translate(pos.x, pos.y);
          if (lit) {
            ctx.globalAlpha = 0.5;
            ctx.fillStyle = p.color;
            ctx.beginPath(); ctx.arc(0, 0, rr * 1.9, 0, TAU); ctx.fill();
            ctx.globalAlpha = 1;
          }
          const g = ctx.createRadialGradient(-rr * 0.3, -rr * 0.35, rr * 0.15, 0, 0, rr);
          g.addColorStop(0, lit ? '#fff' : 'rgba(255,255,255,0.55)');
          g.addColorStop(0.45, p.color);
          g.addColorStop(1, 'rgba(20,10,50,0.55)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.fill();
          ctx.strokeStyle = lit ? '#fff' : 'rgba(255,255,255,0.65)';
          ctx.lineWidth = Math.max(3, rr * 0.09); ctx.stroke();
          ctx.font = '900 ' + Math.round(rr * 0.85) + 'px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.globalAlpha = lit ? 1 : 0.75;
          ctx.fillText(p.emoji, 0, rr * 0.04);
          ctx.globalAlpha = 1;
          ctx.restore();
          if (mode === 'input') drawHoldRing(ctx, pos.x, pos.y, rr * 1.15, p.h.progress, '#ffffff');
        }

        // indicadors de progrés de la seqüència
        ctx.save();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const dotR = Math.max(5, Math.min(W, H) * 0.012);
        const totalW = seq.length * dotR * 3;
        for (let i = 0; i < seq.length; i++) {
          const x = W / 2 - totalW / 2 + dotR * 1.5 + i * dotR * 3;
          ctx.beginPath(); ctx.arc(x, H * 0.1, dotR, 0, TAU);
          ctx.fillStyle = i < inputIdx && mode !== 'show' ? '#5ee08a' : 'rgba(255,255,255,0.28)';
          ctx.fill();
        }
        ctx.font = '900 ' + Math.max(16, H * 0.045) + 'px "Baloo 2", "Nunito", system-ui, sans-serif';
        ctx.fillStyle = mode === 'show' ? '#ffe45c' : (mode === 'input' ? '#9be8ff' : '#ffb3b3');
        const label = mode === 'show' ? 'MIRA!' : (mode === 'input' ? 'ARA TU!' : (mode === 'ok' ? 'BEN FET!' : 'UI!'));
        ctx.fillText(label, W / 2, H * 0.055);
        ctx.restore();

        if (flashBad > 0) { ctx.fillStyle = 'rgba(255,60,60,' + (flashBad * 0.24) + ')'; ctx.fillRect(0, 0, W, H); }
        else if (flashOk > 0) { ctx.fillStyle = 'rgba(120,255,180,' + (flashOk * 0.14) + ')'; ctx.fillRect(0, 0, W, H); }
      }
    };
  }
};
