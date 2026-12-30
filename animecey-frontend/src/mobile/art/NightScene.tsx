/* Image : src/mobile/img/decor/nuit.png (remplace ce dessin quand elle existe). */
import { artUrl } from "./img";
/** Décor du profil : un drive-in la nuit, l'écran allumé derrière les collines. */
export function NightScene({ className }: { className?: string }) {
  const pic = artUrl("decor/nuit");
  if (pic) return <img src={pic} alt="" aria-hidden="true" draggable={false} className={`${className ?? ""} object-cover`} />;
  return (
    <svg viewBox="0 0 400 430" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ns" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d1020" /><stop offset=".55" stopColor="#3a1c33" /><stop offset="1" stopColor="#7a2f1d" /></linearGradient>
        <radialGradient id="nh" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#ff9a4d" stopOpacity=".65" /><stop offset="1" stopColor="#ff9a4d" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="400" height="430" fill="url(#ns)" />
      {[[30, 60, 1.6], [70, 110, 1], [110, 45, 1.2], [160, 88, 1], [205, 40, 1.7], [250, 100, 1.1], [300, 58, 1.4], [352, 96, 1.7], [376, 44, 1], [48, 160, 1.1], [330, 150, 1]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" className="magi-twinkle" style={{ animationDelay: `${i * 0.37}s` }} />)}
      <ellipse cx="200" cy="205" rx="210" ry="130" fill="url(#nh)" />
      <path d="M118 262 L106 330 M282 262 L294 330" stroke="#160d14" strokeWidth="9" />
      <rect x="86" y="132" width="228" height="132" rx="8" fill="#160d14" />
      <rect x="95" y="141" width="210" height="114" rx="4" fill="#ffd9a8" />
      <path d="M95 141 h210 v114 h-210 Z" fill="#ff8b3d" opacity=".55" />
      <path d="M95 255 V222 C130 196 160 232 196 206 C236 178 268 214 305 192 V255 Z" fill="#c4452a" />
      <circle cx="252" cy="172" r="15" fill="#fff1d6" />
      <path d="M0 300 C60 262 120 300 190 284 C270 266 330 300 400 268 V430 H0 Z" fill="#1c0f16" />
      <path d="M0 338 C80 308 160 344 240 326 C310 312 350 336 400 320 V430 H0 Z" fill="#100a0f" />
      {[46, 132, 262, 340].map((x, i) => <g key={x} transform={`translate(${x} ${318 + (i % 2) * 10})`}><path d="M-20 12 V4 C-20 0 -16 -1 -13 -2 L-8 -11 H9 L15 -2 C19 -1 21 1 21 5 V12 Z" fill="#050406" /><circle cx="-16" cy="4" r="2" fill="#e62b34" /><circle cx="17" cy="4" r="2" fill="#e62b34" /></g>)}
    </svg>
  );
}
