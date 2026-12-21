/* Il·lustracions SVG (sense fitxers externs): demo de cada joc i guia de posició a la càmera. */

const hand = (x, y, rot = 0, s = 1) => `
<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
  <path d="M-20 14 Q-26 -6 -14 -14 Q-10 -2 -4 -2 L-4 -34 Q-4 -42 3 -42 Q10 -42 10 -34 L10 -4 L14 -36 Q15 -44 22 -42 Q28 -40 27 -32 L22 -2 L28 -26 Q30 -33 36 -31 Q42 -28 40 -21 L33 6 Q30 22 12 24 L-8 24 Q-18 23 -20 14 Z" fill="#FFD9B3" stroke="#0B2B4A" stroke-width="4" stroke-linejoin="round"/>
  <path d="M-2 22 L-2 12 M8 22 L8 10 M18 22 L17 12" stroke="#E0A97B" stroke-width="3" stroke-linecap="round" fill="none"/>
</g>`;

const spark = (x, y, r, fill = '#fff', op = 0.95) => `
<path transform="translate(${x} ${y})" d="M0 ${-r} Q${r * 0.22} ${-r * 0.22} ${r} 0 Q${r * 0.22} ${r * 0.22} 0 ${r} Q${-r * 0.22} ${r * 0.22} ${-r} 0 Q${-r * 0.22} ${-r * 0.22} 0 ${-r} Z" fill="${fill}" opacity="${op}"/>`;

const arrow = (x1, y1, x2, y2, color = '#fff', w = 5) => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 11;
  const p1 = [x2 - Math.cos(a - 0.5) * h, y2 - Math.sin(a - 0.5) * h];
  const p2 = [x2 - Math.cos(a + 0.5) * h, y2 - Math.sin(a + 0.5) * h];
  return `<g stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".95">
    <path d="M${x1} ${y1} L${x2} ${y2}"/><path d="M${p1[0].toFixed(1)} ${p1[1].toFixed(1)} L${x2} ${y2} L${p2[0].toFixed(1)} ${p2[1].toFixed(1)}"/>
  </g>`;
};

const figure = (x, y, s, fill, stroke, armsUp = true, legs = false) => `
<g transform="translate(${x} ${y}) scale(${s})">
  ${armsUp
    ? `<path d="M-14 -16 L-40 -46 M14 -16 L40 -46" stroke="${stroke}" stroke-width="13" stroke-linecap="round" fill="none"/>`
    : `<path d="M-14 -14 L-34 8 M14 -14 L34 6" stroke="${stroke}" stroke-width="13" stroke-linecap="round" fill="none"/>`}
  ${legs ? `<path d="M-8 18 L-10 54 M8 18 L10 54" stroke="${stroke}" stroke-width="14" stroke-linecap="round" fill="none"/>` : ''}
  <circle cx="0" cy="-42" r="15" fill="${fill}" stroke="${stroke}" stroke-width="4"/>
  <path d="M-16 -22 Q0 -30 16 -22 L20 22 L8 22 L6 2 L-6 2 L-8 22 L-20 22 Z" fill="${fill}" stroke="${stroke}" stroke-width="4" stroke-linejoin="round"/>
</g>`;

const BGS = {
  scrub: ['#18a294', '#06414c'],
  bubbles: ['#2a86e8', '#0a2f6b'],
  ball: ['#ffa531', '#b04400'],
  defend: ['#ec5a48', '#5c1a2a'],
  statue: ['#8464f5', '#1c2a63'],
  mirror: ['#7c5cff', '#2a1660'],
  soccer: ['#2f9b57', '#0d3a20'],
  fish: ['#0e91a8', '#06303f'],
  rhythm: ['#ec4899', '#330a34'],
  sequence: ['#f59e0b', '#4a2506'],
  tug: ['#f97316', '#4a1c05']
};

const SCENES = {
  scrub: () => `
    <rect x="102" y="24" width="156" height="152" rx="16" fill="#0b3540" stroke="#c9fff5" stroke-width="6"/>
    <g opacity=".92">
      <circle cx="138" cy="66" r="20" fill="#3fa06a"/><circle cx="206" cy="122" r="26" fill="#6b4b1f"/>
      <circle cx="228" cy="58" r="14" fill="#5a3f9a"/><circle cx="128" cy="142" r="16" fill="#2f7f93"/>
      <circle cx="182" cy="86" r="12" fill="#b8552f"/>
    </g>
    <path d="M112 32 L186 32 L248 112 L248 118 L238 165 L214 165 L148 86 Z" fill="#f2fffb" opacity=".62"/>
    ${spark(176, 74, 11, '#fff')} ${spark(214, 138, 8, '#ffe45c')} ${spark(128, 46, 6, '#fff')}
    ${arrow(264, 152, 264, 100, '#fff')} ${arrow(264, 136, 264, 184, '#fff')}
    ${hand(300, 118, 16, 1.05)}`,

  bubbles: () => `
    <defs>
      <radialGradient id="bub1" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".6" stop-color="#9fe0ff" stop-opacity=".25"/><stop offset="1" stop-color="#6fc4ff" stop-opacity=".5"/></radialGradient>
      <radialGradient id="bub2" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fffbe0"/><stop offset=".55" stop-color="#ffd23f"/><stop offset="1" stop-color="#e58a00"/></radialGradient>
    </defs>
    <circle cx="104" cy="124" r="22" fill="url(#bub1)" stroke="#fff" stroke-width="4"/>
    <circle cx="182" cy="82" r="30" fill="url(#bub2)" stroke="#fff6c9" stroke-width="4"/>
    ${spark(182, 82, 13, '#fff9d6')}
    <circle cx="256" cy="136" r="18" fill="url(#bub1)" stroke="#fff" stroke-width="4"/>
    <circle cx="310" cy="60" r="12" fill="url(#bub1)" stroke="#fff" stroke-width="3"/>
    ${spark(236, 56, 8, '#fff')} ${spark(140, 52, 6, '#ffe45c')}
    ${arrow(64, 132, 64, 70, '#fff')} ${arrow(252, 104, 252, 46, '#fff')}
    ${hand(146, 152, -12, 1.02)}`,

  ball: () => `
    <path d="M58 164 Q180 26 302 154" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="10 13" opacity=".8" stroke-linecap="round"/>
    <circle cx="180" cy="86" r="36" fill="#fff" stroke="#0b2b4a" stroke-width="5"/>
    <path d="M180 86 L180 50 A36 36 0 0 1 212 68 Z" fill="#ff5a5f"/>
    <path d="M180 86 L209 104 A36 36 0 0 1 151 104 Z" fill="#2f9bff"/>
    <path d="M180 86 L148 68 A36 36 0 0 1 180 50 Z" fill="#ffd21f"/>
    <circle cx="180" cy="86" r="11" fill="#fff" stroke="#0b2b4a" stroke-width="3"/>
    ${spark(180, 86, 7, '#ffb300')}
    ${spark(128, 70, 8, '#fff')} ${spark(236, 132, 7, '#fff')}
    ${arrow(180, 160, 180, 132, '#fff', 6)}
    ${hand(180, 162, 0, 1.06)}`,

  defend: () => `
    <circle cx="282" cy="92" r="58" fill="#ffe45c" opacity=".22"/>
    <circle cx="282" cy="92" r="42" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="8 10" opacity=".8"/>
    <circle cx="282" cy="92" r="25" fill="#fffbe0" stroke="#8a5a00" stroke-width="4"/>
    ${spark(276, 86, 10, '#ffd21f')}
    <g transform="translate(150 98)">
      <g fill="none" stroke="#3d2fb0" stroke-width="9" stroke-linecap="round">
        <path d="M-20 18 Q-24 36 -34 34"/><path d="M-7 22 Q-6 40 -14 44"/><path d="M7 22 Q8 40 14 44"/><path d="M20 18 Q26 36 34 34"/>
      </g>
      <circle r="26" fill="#6e5bff" stroke="#0b2b4a" stroke-width="4"/>
      <circle cx="-9" cy="-4" r="8" fill="#fff"/><circle cx="9" cy="-4" r="8" fill="#fff"/>
      <circle cx="-8" cy="-3" r="3.5" fill="#123055"/><circle cx="10" cy="-3" r="3.5" fill="#123055"/>
      <path d="M-17 -17 L-5 -10 M17 -17 L5 -10" stroke="#123055" stroke-width="4" stroke-linecap="round"/>
      <path d="M-8 12 Q0 6 8 12" fill="none" stroke="#123055" stroke-width="4" stroke-linecap="round"/>
    </g>
    ${spark(212, 70, 12, '#ffe45c')}
    ${arrow(186, 96, 108, 68, '#fff', 6)}
    ${hand(84, 130, 24, 0.98)}`,

  statue: () => `
    <g>
      <rect x="24" y="34" width="150" height="132" rx="18" fill="rgba(255,210,31,.16)" stroke="#ffd21f" stroke-width="3" stroke-dasharray="8 8"/>
      <path d="M44 60 l14 -12 l-6 18 l16 -12 l-8 20" fill="none" stroke="#ffe45c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>
      <path d="M150 132 l-14 10 l8 -16 l-16 10" fill="none" stroke="#ffe45c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>
      ${figure(100, 122, 1.05, '#fff', '#0b2b4a', true)}
    </g>
    <g>
      <rect x="188" y="34" width="148" height="132" rx="18" fill="rgba(150,230,255,.2)" stroke="#bfeaff" stroke-width="3"/>
      <g transform="translate(262 92)" stroke="#dff6ff" stroke-width="4" stroke-linecap="round" opacity=".95">
        <path d="M0 -22 L0 22 M-19 -11 L19 11 M-19 11 L19 -11"/>
        <path d="M0 -22 l-5 6 M0 -22 l5 6 M0 22 l-5 -6 M0 22 l5 -6 M-19 -11 l2 8 M19 11 l-2 -8 M-19 11 l2 -8 M19 -11 l-2 8"/>
      </g>
      ${figure(262, 150, 0.86, '#bfeaff', '#4c6f96', false)}
    </g>
    ${spark(170, 34, 9, '#fff')} ${spark(352, 44, 7, '#ffe45c')}`,

  mirror: () => `
    <g transform="translate(180 100)" opacity=".95">
      <circle r="58" fill="none" stroke="#d9ccff" stroke-width="4" stroke-dasharray="10 10"/>
      <circle r="38" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/>
      <path d="M-70 0 A70 70 0 0 1 0 -70" fill="none" stroke="#ffd21f" stroke-width="6" stroke-linecap="round"/>
      <path d="M-8 -76 L0 -70 L-9 -62" fill="none" stroke="#ffd21f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <circle cx="112" cy="60" r="26" fill="#bba0ff" stroke="#fff" stroke-width="4"/>
    <circle cx="112" cy="60" r="9" fill="#4a2fa8"/>
    <circle cx="262" cy="140" r="22" fill="#bba0ff" stroke="#fff" stroke-width="4"/>
    <circle cx="262" cy="140" r="8" fill="#4a2fa8"/>
    ${spark(74, 148, 12, '#fff')} ${spark(300, 58, 9, '#ffe45c')}
    ${hand(310, 168, -18, 0.95)}`,

  soccer: () => `
    <rect x="96" y="30" width="168" height="58" rx="8" fill="rgba(255,255,255,.12)" stroke="#fff" stroke-width="4"/>
    <g stroke="#fff" stroke-width="1.6" opacity=".6">
      <path d="M112 30 L112 88 M136 30 L136 88 M160 30 L160 88 M184 30 L184 88 M208 30 L208 88 M232 30 L232 88"/>
      <path d="M96 44 L264 44 M96 58 L264 58 M96 74 L264 74"/>
    </g>
    <circle cx="180" cy="152" r="30" fill="#fff" stroke="#0b2b4a" stroke-width="4"/>
    <path d="M180 152 l-10 -14 l12 -9 l12 9 l-9 14 z" fill="#123055"/>
    <circle cx="210" cy="140" r="7" fill="#123055"/><circle cx="152" cy="140" r="6" fill="#123055"/>
    ${arrow(180, 122, 180, 96, '#ffe45c', 6)}
    ${arrow(236, 118, 210, 132, '#ffe45c', 5)}
    ${spark(120, 120, 8, '#fff')} ${spark(252, 60, 10, '#ffd21f')}
    ${hand(120, 170, 26, 0.9)}`,

  fish: () => `
    <g transform="translate(186 104)">
      <path d="M-46 0 L-80 -26 L-74 0 L-80 26 Z" fill="#ffb300"/>
      <ellipse rx="56" ry="34" fill="#ffcc33" stroke="#0b2b4a" stroke-width="4"/>
      <path d="M-6 -30 Q0 -60 28 -34" fill="#ffe27a" stroke="#0b2b4a" stroke-width="3"/>
      <circle cx="30" cy="-6" r="10" fill="#fff"/><circle cx="33" cy="-6" r="5" fill="#0b2b4a"/>
      <path d="M44 12 q8 8 0 14" fill="none" stroke="#0b2b4a" stroke-width="3" stroke-linecap="round"/>
      <circle cx="8" cy="-16" r="5" fill="#fff" opacity=".85"/>
    </g>
    <circle cx="186" cy="104" r="64" fill="none" stroke="#ffe45c" stroke-width="3" stroke-dasharray="8 10" opacity=".7"/>
    ${spark(250, 58, 9, '#fff3b0')} ${spark(104, 150, 7, '#fff')}
    ${hand(186, 34, 180, 0.9)}`,

  rhythm: () => `
    <rect x="70" y="24" width="220" height="152" rx="14" fill="rgba(0,0,0,.25)" stroke="#ff9bd2" stroke-width="3"/>
    <g stroke="rgba(255,255,255,.45)" stroke-width="2">
      <path d="M143 24 L143 176 M217 24 L217 176"/>
    </g>
    <g stroke="#ffd1ea" stroke-width="5" opacity=".95">
      <path d="M70 154 L290 154"/>
    </g>
    <circle cx="180" cy="132" r="21" fill="#ff6bc0" stroke="#fff" stroke-width="4"/>
    <path d="M188 122 v14 a7 7 0 1 1 -4 -6 v-12 z" fill="#3b0a3a"/>
    <circle cx="180" cy="72" r="16" fill="#d94b9f" stroke="#fff" stroke-width="3" opacity=".85"/>
    <circle cx="252" cy="44" r="13" fill="#d94b9f" stroke="#fff" stroke-width="3" opacity=".7"/>
    ${arrow(180, 168, 180, 190, '#fff', 5)}
    ${spark(126, 60, 8, '#fff')} ${spark(262, 128, 7, '#ffd1ea')}
    ${hand(180, 178, 0, 0.86)}`,

  sequence: () => `
    <circle cx="120" cy="76" r="30" fill="#ffd21f" stroke="#fff" stroke-width="4"/>
    <text x="120" y="84" text-anchor="middle" font-family="Baloo 2, Nunito, sans-serif" font-size="26" font-weight="900" fill="#4a2a00">1</text>
    <circle cx="246" cy="76" r="30" fill="#2f9bff" stroke="#fff" stroke-width="4"/>
    <text x="246" y="84" text-anchor="middle" font-family="Baloo 2, Nunito, sans-serif" font-size="26" font-weight="900" fill="#04223f">2</text>
    <circle cx="246" cy="150" r="26" fill="#5ee08a" stroke="#fff" stroke-width="4" opacity=".55"/>
    <circle cx="120" cy="150" r="26" fill="#ff6b5a" stroke="#fff" stroke-width="4" opacity=".55"/>
    ${arrow(154, 70, 210, 72, '#fff', 5)}
    ${arrow(250, 110, 252, 122, '#fff', 5)}
    ${spark(182, 44, 8, '#fff')} ${spark(180, 176, 7, '#ffe45c')}
    ${hand(88, 182, 18, 0.86)}`,

  tug: () => `
    <path d="M22 118 Q120 74 300 116" fill="none" stroke="#e0b070" stroke-width="8" stroke-linecap="round"/>
    <circle cx="160" cy="100" r="20" fill="#ffe45c" stroke="#8a5a00" stroke-width="4"/>
    ${spark(154, 94, 7, '#fffbe0')}
    <g transform="translate(306 108)">
      <circle r="28" fill="#ffd21f" stroke="#0b2b4a" stroke-width="4"/>
      <circle cx="-9" cy="-6" r="7" fill="#fff"/><circle cx="9" cy="-6" r="7" fill="#fff"/>
      <circle cx="-8" cy="-5" r="3" fill="#0b2b4a"/><circle cx="10" cy="-5" r="3" fill="#0b2b4a"/>
      <path d="M-14 -18 L-4 -11 M14 -18 L4 -11" stroke="#0b2b4a" stroke-width="3" stroke-linecap="round"/>
      <path d="M-8 12 Q0 20 8 12" fill="none" stroke="#0b2b4a" stroke-width="3" stroke-linecap="round"/>
    </g>
    ${hand(46, 150, -22, 1)} ${hand(80, 170, -8, 0.9)}
    ${arrow(96, 104, 40, 112, '#ffd21f', 5)}
    ${spark(210, 62, 8, '#fff')}`
};

export function gameDemoSVG(id) {
  const bg = BGS[id] || ['#2a86e8', '#0a2f6b'];
  const scene = (SCENES[id] || SCENES.bubbles)();
  return `<svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="demo-bg-${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="360" height="200" rx="24" fill="url(#demo-bg-${id})"/>
    <circle cx="318" cy="20" r="46" fill="#fff" opacity=".07"/>
    <circle cx="30" cy="184" r="36" fill="#fff" opacity=".06"/>
    ${scene}
  </svg>`;
}

/* Guia per col·locar-se davant la càmera (1 o 2 jugadors). */
export function positionGuideSVG(two, mode) {
  const full = mode === 'full';
  const frame = `<rect x="10" y="10" width="380" height="280" rx="26" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="4" stroke-dasharray="14 10"/>`;
  const corners = `
    <g stroke="#ffd21f" stroke-width="7" stroke-linecap="round" fill="none">
      <path d="M28 70 L28 34 L64 34"/><path d="M372 70 L372 34 L336 34"/>
      <path d="M28 230 L28 266 L64 266"/><path d="M372 230 L372 266 L336 266"/>
    </g>`;
  if (!two) {
    return `<svg viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <rect x="10" y="10" width="380" height="280" rx="26" fill="rgba(4,24,44,.18)"/>
      <rect x="98" y="30" width="204" height="240" rx="22" fill="rgba(255,210,31,.14)" stroke="#ffd21f" stroke-width="3" stroke-dasharray="10 9"/>
      ${frame}${corners}
      <g opacity=".55">${figure(200, full ? 148 : 166, full ? 1.05 : 1.5, 'rgba(255,255,255,.28)', '#ffd21f', true, full)}</g>
      <g fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="5 7" opacity=".8">
        <ellipse cx="142" cy="104" rx="26" ry="22"/><ellipse cx="258" cy="104" rx="26" ry="22"/>
      </g>
      <rect x="132" y="262" width="136" height="26" rx="13" fill="#ffd21f"/>
      <text x="200" y="280" text-anchor="middle" font-family="Baloo 2, Nunito, Segoe UI, sans-serif" font-size="15" font-weight="900" fill="#06233d">${full ? 'Tot el cos' : "Posa't aquí"}</text>
      <text x="336" y="42" text-anchor="middle" font-family="Baloo 2, Nunito, Segoe UI, sans-serif" font-size="14" font-weight="800" fill="#fff" opacity=".9">mans</text>
      <text x="66" y="42" text-anchor="middle" font-family="Baloo 2, Nunito, Segoe UI, sans-serif" font-size="14" font-weight="800" fill="#fff" opacity=".9">cap</text>
    </svg>`;
  }
  return `<svg viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
    <rect x="10" y="10" width="190" height="280" rx="26" fill="rgba(255,210,31,.15)"/>
    <rect x="200" y="10" width="190" height="280" rx="26" fill="rgba(255,107,90,.17)"/>
    ${frame}${corners}
    <line x1="200" y1="16" x2="200" y2="284" stroke="#fff" stroke-width="4" stroke-dasharray="12 10" opacity=".9"/>
    <g opacity=".75">${figure(108, full ? 140 : 168, full ? 0.9 : 1.15, 'rgba(255,255,255,.3)', '#ffd21f', true, full)}</g>
    <g opacity=".75">${figure(292, full ? 140 : 168, full ? 0.9 : 1.15, 'rgba(255,255,255,.3)', '#ff8a76', true, full)}</g>
    <circle cx="42" cy="48" r="18" fill="#ffd21f"/>
    <text x="42" y="54" text-anchor="middle" font-family="Baloo 2, Nunito, Segoe UI, sans-serif" font-size="17" font-weight="900" fill="#06233d">J1</text>
    <circle cx="358" cy="48" r="18" fill="#ff6b5a"/>
    <text x="358" y="54" text-anchor="middle" font-family="Baloo 2, Nunito, Segoe UI, sans-serif" font-size="17" font-weight="900" fill="#fff">J2</text>
    <rect x="64" y="262" width="88" height="26" rx="13" fill="#ffd21f"/>
    <text x="108" y="280" text-anchor="middle" font-family="Baloo 2, Nunito, Segoe UI, sans-serif" font-size="14" font-weight="900" fill="#06233d">ESQUERRA</text>
    <rect x="248" y="262" width="86" height="26" rx="13" fill="#ff6b5a"/>
    <text x="291" y="280" text-anchor="middle" font-family="Baloo 2, Nunito, Segoe UI, sans-serif" font-size="14" font-weight="900" fill="#fff">DRETA</text>
  </svg>`;
}
