/* En Pop: el pop groc d'Esports Màgics, dibuixat en SVG. */
export function octopusSVG() {
  return `
<svg class="octo" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="octoG" cx="38%" cy="28%" r="85%">
      <stop offset="0" stop-color="#FFF07A"/>
      <stop offset=".5" stop-color="#FFD21F"/>
      <stop offset="1" stop-color="#F2A900"/>
    </radialGradient>
  </defs>
  <g class="octo-tents">
    <path class="t t1" d="M64 126 C 40 142 26 164 36 182"/>
    <path class="t t2" d="M82 138 C 66 158 60 176 68 190"/>
    <path class="t t3" d="M100 142 C 98 164 104 180 114 190"/>
    <path class="t t4" d="M118 138 C 134 158 142 176 134 190"/>
    <path class="t t5" d="M136 126 C 160 142 174 164 164 182"/>
  </g>
  <g class="octo-suckers" fill="#FFE066">
    <circle cx="37" cy="181" r="5"/><circle cx="69" cy="189" r="5"/><circle cx="113" cy="189" r="5"/>
    <circle cx="134" cy="189" r="5"/><circle cx="163" cy="181" r="5"/>
  </g>
  <path class="octo-head" d="M100 26 C 142 26 164 54 164 92 C 164 128 136 148 100 148 C 64 148 36 128 36 92 C 36 54 58 26 100 26 Z" fill="url(#octoG)"/>
  <ellipse cx="76" cy="60" rx="20" ry="11" fill="#fff" opacity=".35" transform="rotate(-18 76 60)"/>
  <path d="M 39 76 C 60 56 140 56 161 76 L 158 94 C 138 75 62 75 42 94 Z" fill="#1B86F5"/>
  <path d="M 42 85 C 62 66 138 66 158 85" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" opacity=".95"/>
  <path transform="translate(100 65)" d="M0 -9 L2.6 -2.8 L9.2 -2.4 L4.2 1.8 L5.8 8.2 L0 4.6 L-5.8 8.2 L-4.2 1.8 L-9.2 -2.4 L-2.6 -2.8 Z" fill="#FFD21F" stroke="#0B4A8F" stroke-width="1.6" stroke-linejoin="round"/>
  <ellipse cx="58" cy="122" rx="9" ry="5.5" fill="#FF8A5B" opacity=".55"/>
  <ellipse cx="142" cy="122" rx="9" ry="5.5" fill="#FF8A5B" opacity=".55"/>
  <g class="octo-eyes-open">
    <ellipse cx="77" cy="103" rx="15.5" ry="17.5" fill="#fff" stroke="#0B3B6B" stroke-width="2.5"/>
    <ellipse cx="123" cy="103" rx="15.5" ry="17.5" fill="#fff" stroke="#0B3B6B" stroke-width="2.5"/>
    <circle cx="79.5" cy="105" r="7.2" fill="#123055"/>
    <circle cx="125.5" cy="105" r="7.2" fill="#123055"/>
    <circle cx="81.5" cy="102" r="2.6" fill="#fff"/>
    <circle cx="127.5" cy="102" r="2.6" fill="#fff"/>
  </g>
  <g class="octo-eyes-happy">
    <path d="M 64 104 Q 77 89 90 104" fill="none" stroke="#123055" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M 110 104 Q 123 89 136 104" fill="none" stroke="#123055" stroke-width="5.5" stroke-linecap="round"/>
  </g>
  <path class="octo-mouth-smile" d="M 86 121 Q 100 135 114 121" fill="none" stroke="#123055" stroke-width="5" stroke-linecap="round"/>
  <g class="octo-mouth-open">
    <path d="M 84 118 Q 100 114 116 118 Q 114 142 100 142 Q 86 142 84 118 Z" fill="#123055"/>
    <ellipse cx="100" cy="136" rx="6.5" ry="4" fill="#FF6B81"/>
  </g>
  <g class="octo-mouth-o"><ellipse cx="100" cy="128" rx="6.5" ry="8" fill="#123055"/></g>
</svg>`;
}
