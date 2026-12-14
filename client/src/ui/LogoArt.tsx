// The Goofy Kitchen wordmark: chunky yellow "GOOFY" with a chef hat, "KITCHEN" on a nailed wooden
// sign, whisk + spatula behind it, a tomato, a pan with a flame and a red "BETA". Pure SVG, so it is
// sharp at any size and needs no image file.
const INK = '#3a2518';

function Whisk() {
  const loops = [26, 19, 12, 5];
  return (
    <g transform="translate(118 168) rotate(-38)">
      <rect x="-9" y="0" width="18" height="78" rx="9" fill="#4b4f55" stroke={INK} strokeWidth="6" />
      <rect x="-4" y="8" width="5" height="60" rx="2.5" fill="#8c939a" />
      {loops.map((r) => <ellipse key={'o' + r} cx="0" cy="-52" rx={r} ry="54" fill="none" stroke={INK} strokeWidth="10" />)}
      {loops.map((r) => <ellipse key={'i' + r} cx="0" cy="-52" rx={r} ry="54" fill="none" stroke="#c9ced3" strokeWidth="4" />)}
    </g>
  );
}

function Spatula() {
  return (
    <g transform="translate(492 172) rotate(36)">
      <rect x="-9" y="-6" width="18" height="96" rx="9" fill="#8a5129" stroke={INK} strokeWidth="6" />
      <rect x="-5" y="40" width="10" height="4" rx="2" fill="#c58a52" />
      <rect x="-34" y="-92" width="68" height="84" rx="14" fill="#7d858d" stroke={INK} strokeWidth="6" />
      <rect x="-27" y="-86" width="54" height="10" rx="5" fill="#b9c0c6" opacity=".8" />
      {[-16, -2, 12].map((x) => <rect key={x} x={x} y="-72" width="7" height="50" rx="3.5" fill={INK} />)}
    </g>
  );
}

function Tomato() {
  return (
    <g transform="translate(120 268)">
      <ellipse cx="0" cy="4" rx="40" ry="35" fill="url(#lgTom)" stroke={INK} strokeWidth="6" />
      <ellipse cx="-14" cy="-10" rx="10" ry="6" fill="#fff" opacity=".55" transform="rotate(-25)" />
      <path d="M0 -30 l-16 -6 l10 10 l-14 6 l18 -2 l2 12 l4 -12 l16 4 l-12 -10 l12 -10 z" fill="#3e9b46" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      {/* basil */}
      <path d="M-30 -36 q-24 -20 -6 -40 q20 16 6 40 z" fill="#4caf50" stroke={INK} strokeWidth="4" />
    </g>
  );
}

function Pan() {
  return (
    <g transform="translate(470 290)">
      <rect x="40" y="-6" width="64" height="16" rx="8" fill="#2c2f33" stroke={INK} strokeWidth="5" transform="rotate(18)" />
      <ellipse cx="0" cy="6" rx="52" ry="22" fill="#2c2f33" stroke={INK} strokeWidth="6" />
      <ellipse cx="0" cy="2" rx="42" ry="14" fill="#4a4f55" />
      <path d="M-24 0 C-34 -26 -14 -40 -10 -66 C2 -48 6 -42 10 -54 C22 -36 34 -22 24 0 Z" fill="url(#lgFire)" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <path d="M-10 -2 C-16 -18 -4 -26 -2 -40 C6 -28 16 -18 10 -2 Z" fill="#fff4b0" />
    </g>
  );
}

function ChefHat() {
  return (
    <g transform="translate(150 22) rotate(-18) scale(.82)">
      <rect x="-40" y="10" width="80" height="30" rx="8" fill="#fff" stroke={INK} strokeWidth="6" />
      <path d="M-40 18 C-70 14 -66 -34 -34 -28 C-30 -62 14 -64 20 -36 C48 -50 74 -16 40 18 Z" fill="#fff" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <path d="M-26 -8 q6 -12 18 -10 M6 -18 q10 -6 18 4" fill="none" stroke="#d9d2c6" strokeWidth="4" strokeLinecap="round" />
      <rect x="-36" y="26" width="72" height="5" rx="2.5" fill="#e6ded0" />
    </g>
  );
}

export function LogoArt({ beta = true, className }: { beta?: boolean; className?: string }) {
  const word = (txt: string, y: number, size: number, fill: string, rotate: string, stroke = 15) => (
    <>
      <text x="300" y={y + 9} textAnchor="middle" fontSize={size} rotate={rotate} fill={INK} stroke={INK} strokeWidth={stroke} strokeLinejoin="round">{txt}</text>
      <text x="300" y={y} textAnchor="middle" fontSize={size} rotate={rotate} fill={fill} stroke={INK} strokeWidth={stroke} strokeLinejoin="round" style={{ paintOrder: 'stroke fill' }}>{txt}</text>
    </>
  );
  return (
    <svg className={'logo-art ' + (className ?? '')} viewBox="0 -34 600 384" role="img" aria-label="Goofy Kitchen Beta">
      <defs>
        <linearGradient id="lgGoofy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe36e" /><stop offset=".55" stopColor="#ffbf2e" /><stop offset="1" stopColor="#f39a17" /></linearGradient>
        <linearGradient id="lgKitchen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fffdf6" /><stop offset="1" stopColor="#f1ddb4" /></linearGradient>
        <linearGradient id="lgBeta" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff7a55" /><stop offset="1" stopColor="#d6301f" /></linearGradient>
        <linearGradient id="lgWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c27a40" /><stop offset="1" stopColor="#87491f" /></linearGradient>
        <radialGradient id="lgTom" cx=".38" cy=".3" r=".8"><stop offset="0" stopColor="#ff7b5c" /><stop offset="1" stopColor="#d42a1c" /></radialGradient>
        <linearGradient id="lgFire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffd23f" /><stop offset="1" stopColor="#ff5a1f" /></linearGradient>
      </defs>
      <g fontFamily="var(--font-h), 'Fredoka', sans-serif" fontWeight="700">
        <Whisk />
        <Spatula />
        {/* sparks */}
        <g fill="#ffc23d" stroke={INK} strokeWidth="5" strokeLinejoin="round">
          <rect x="500" y="34" width="16" height="44" rx="7" transform="rotate(30 508 56)" />
          <rect x="522" y="84" width="40" height="15" rx="7" transform="rotate(-16 542 92)" />
        </g>
        {/* wooden sign */}
        <g transform="rotate(-2 300 180)">
          <rect x="88" y="124" width="424" height="118" rx="16" fill="url(#lgWood)" stroke={INK} strokeWidth="7" />
          <path d="M104 160 h120 M300 150 h150 M120 214 h90 M330 222 h140" stroke="#6e3a18" strokeWidth="4" strokeLinecap="round" opacity=".55" />
          <rect x="98" y="132" width="404" height="9" rx="4.5" fill="#e0a56a" opacity=".5" />
          {[[108, 142], [492, 142], [108, 224], [492, 224]].map(([x, y]) => <circle key={x + '-' + y} cx={x} cy={y} r="5" fill="#d9d4cc" stroke={INK} strokeWidth="3" />)}
          {word('KITCHEN', 222, 84, 'url(#lgKitchen)', '-4 3 -3 2 -2 3 -3', 13)}
        </g>
        <Tomato />
        <Pan />
        {/* sauce drops */}
        <g fill="#e8432f" stroke={INK} strokeWidth="4">
          <circle cx="60" cy="214" r="10" /><circle cx="74" cy="190" r="5" /><circle cx="548" cy="232" r="8" />
        </g>
        {word('GOOFY', 128, 124, 'url(#lgGoofy)', '-9 5 -4 7 -6', 17)}
        <ChefHat />
        {beta && word('BETA', 326, 74, 'url(#lgBeta)', '-6 4 -3 5', 13)}
      </g>
    </svg>
  );
}
