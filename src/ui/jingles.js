// Jingles the naughty elf as inline SVG: jingles(mood, pose) -> markup string.
// mood: smug | wink | grumpy | shocked | laugh | sulk; pose: head | peek (fingers gripping the edge below him)

const FACES = {
  smug: `<path d="M88,121 L110,125" fill="none" stroke-width="4"/><path d="M130,119 Q142,109 155,116" fill="none" stroke-width="4"/>
    <path d="M93,132 A8,8 0 0 0 109,132 Z" fill="#3a2014"/><path d="M132,131 A8,8 0 0 0 148,131 Z" fill="#3a2014"/>
    <path d="M103,162 Q124,172 143,156" fill="none" stroke-width="3.5"/><path d="M143,156 L147,153" fill="none"/>`,
  wink: `<path d="M89,118 Q100,110 112,117" fill="none" stroke-width="4"/><path d="M129,120 Q140,114 152,121" fill="none" stroke-width="4"/>
    <ellipse cx="101" cy="133" rx="5.5" ry="7.5" fill="#3a2014"/><circle cx="103" cy="130" r="2" fill="#fff" stroke="none"/>
    <path d="M133,135 Q141,127 149,135" fill="none" stroke-width="3.5"/>
    <path d="M100,157 Q121,180 143,157 Z" fill="#7a1f1a"/><path d="M104,158 L139,158 L137,164 L106,164 Z" fill="#fff" stroke="none"/>
    <path d="M121,158 L121,164" fill="none" stroke-width="2"/>`,
  grumpy: `<path d="M86,117 L111,127" fill="none" stroke-width="5"/><path d="M154,117 L129,127" fill="none" stroke-width="5"/>
    <ellipse cx="101" cy="135" rx="5" ry="4.5" fill="#3a2014"/><ellipse cx="139" cy="135" rx="5" ry="4.5" fill="#3a2014"/>
    <path d="M105,166 Q120,155 135,166" fill="none" stroke-width="3.5"/>`,
  shocked: `<path d="M87,114 Q99,104 112,112" fill="none" stroke-width="4"/><path d="M128,112 Q141,104 153,114" fill="none" stroke-width="4"/>
    <circle cx="100" cy="132" r="9.5" fill="#fff"/><circle cx="140" cy="132" r="9.5" fill="#fff"/>
    <circle cx="100" cy="133" r="4" fill="#3a2014" stroke="none"/><circle cx="140" cy="133" r="4" fill="#3a2014" stroke="none"/>
    <ellipse cx="120" cy="165" rx="7" ry="9" fill="#7a1f1a"/>`,
  laugh: `<path d="M88,116 Q100,108 112,115" fill="none" stroke-width="4"/><path d="M128,115 Q140,108 152,116" fill="none" stroke-width="4"/>
    <path d="M92,135 Q101,125 110,135" fill="none" stroke-width="3.5"/><path d="M130,135 Q139,125 148,135" fill="none" stroke-width="3.5"/>
    <path d="M97,154 L145,154 Q143,180 121,180 Q99,180 97,154 Z" fill="#7a1f1a"/>
    <ellipse cx="121" cy="173" rx="10" ry="5" fill="#e0607a" stroke="none"/><path d="M100,155 L142,155 L141,161 L101,161 Z" fill="#fff" stroke="none"/>`,
  sulk: `<path d="M89,125 L111,118" fill="none" stroke-width="4"/><path d="M151,125 L129,118" fill="none" stroke-width="4"/>
    <ellipse cx="101" cy="137" rx="5" ry="6.5" fill="#3a2014"/><ellipse cx="139" cy="137" rx="5" ry="6.5" fill="#3a2014"/>
    <circle cx="102" cy="140" r="1.8" fill="#fff" stroke="none"/><circle cx="140" cy="140" r="1.8" fill="#fff" stroke="none"/>
    <path d="M107,165 Q113,159 120,164 Q127,169 133,162" fill="none" stroke-width="3.5"/>`,
};

const HEAD = `<path d="M64,98 C70,40 120,8 178,20 C200,24 210,42 206,56 C192,44 176,46 172,62 C170,74 174,88 178,98 Z" fill="#2f7d4a"/>
  <path d="M112,40 L134,36 L138,58 L116,62 Z" fill="#c9a06a" stroke-width="2.5"/>
  <path d="M117,45 L132,42 M118,56 L134,53" fill="none" stroke-width="1.5" stroke-dasharray="3 3"/>
  <circle cx="206" cy="60" r="9" fill="#e8b04a"/><path d="M202,63 L210,63" fill="none" stroke-width="2"/>
  <path d="M76,122 L16,94 Q28,142 80,148 Z" fill="#f6cba5"/><path d="M72,127 L32,106 Q40,135 76,141 Z" fill="#e9a487" stroke="none"/>
  <path d="M164,122 L224,94 Q212,142 160,148 Z" fill="#f6cba5"/><path d="M168,127 L208,106 Q200,135 164,141 Z" fill="#e9a487" stroke="none"/>
  <ellipse cx="120" cy="132" rx="50" ry="46" fill="#f6cba5"/>
  <path d="M70,104 Q74,128 86,114 Q94,130 104,116 Q114,130 124,116 Q134,130 142,114 Q152,128 158,112 Q168,126 170,104 Z" fill="#d8662a"/>
  <rect x="58" y="88" width="124" height="22" rx="11" fill="#c8423b"/>
  <g fill="#fff4e3" stroke="none">${[74, 92, 110, 128, 146, 164].map((x) => `<circle cx="${x}" cy="99" r="3"/>`).join('')}</g>
  <g fill="#f0897a" opacity=".55" stroke="none"><circle cx="92" cy="150" r="10"/><circle cx="148" cy="150" r="10"/></g>
  <g fill="#b9683f" stroke="none"><circle cx="86" cy="146" r="1.6"/><circle cx="92" cy="143" r="1.6"/><circle cx="96" cy="148" r="1.6"/><circle cx="144" cy="146" r="1.6"/><circle cx="150" cy="143" r="1.6"/><circle cx="154" cy="148" r="1.6"/></g>
  <ellipse cx="120" cy="146" rx="9" ry="7" fill="#eda183"/>`;

const FINGERS = `<g fill="#f6cba5" stroke-width="2.5">${[[56, 194, 9], [68, 190, 10], [80, 190, 10], [92, 194, 9], [148, 194, 9], [160, 190, 10], [172, 190, 10], [184, 194, 9]]
  .map(([x, y, ry]) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="${ry}"/>`).join('')}</g>`;

export function jingles(mood = 'smug', pose = 'head') {
  const peek = pose === 'peek';
  return `<svg class="jingles ${pose}" data-mood="${mood}" viewBox="0 0 240 ${peek ? 204 : 188}" aria-hidden="true">`
    + `<g stroke="#3a2014" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${HEAD}${FACES[mood] ?? FACES.smug}${peek ? FINGERS : ''}</g></svg>`;
}
