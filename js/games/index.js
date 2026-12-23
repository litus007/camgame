import scrub from './scrub.js';
import bubbles from './bubbles.js';
import ball from './ball.js';
import defend from './defend.js';
import statue from './statue.js';
import mirror from './mirror.js';
import soccer from './soccer.js';
import fish from './fish.js';
import rhythm from './rhythm.js';
import sequence from './sequence.js';
import tug from './tug.js';
import duelRope from './duel-rope.js';
import duelBall from './duel-ball.js';
import duelBubbles from './duel-bubbles.js';

export const GAMES = [scrub, bubbles, ball, defend, statue, mirror, soccer, fish, rhythm, sequence, tug, duelRope, duelBall, duelBubbles];

// El menu agrupa els jocs en fases, de mes facil a mes dificil.
// L'ultima fase nomes surt quan es juga de dos.
export const PHASES = [
  { title: 'Fase 1 · Escalfament', ids: ['scrub', 'bubbles', 'soccer'] },
  { title: 'Fase 2 · Acció', ids: ['ball', 'defend', 'fish', 'mirror'] },
  { title: 'Fase 3 · Repte', ids: ['statue', 'rhythm', 'sequence', 'tug'] },
  { title: 'Fase 4 · Duel a dos', ids: ['duel-rope', 'duel-ball', 'duel-bubbles'], duoOnly: true }
];
