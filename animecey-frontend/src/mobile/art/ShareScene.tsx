/** Illustration vectorielle originale embarquée ; aucun chargement réseau. */
export function ShareScene() {
  return <svg viewBox="0 0 340 190" className="w-full max-w-[340px] mx-auto" fill="none" aria-hidden="true">
    <defs><linearGradient id="share-light" x1="50" y1="25" x2="300" y2="180" gradientUnits="userSpaceOnUse"><stop stopColor="#ffb06a" /><stop offset="1" stopColor="#ff742b" /></linearGradient></defs>
    <circle cx="170" cy="95" r="83" stroke="var(--primary)" strokeOpacity=".18" /><circle cx="170" cy="95" r="66" stroke="var(--primary)" strokeOpacity=".13" />
    <path d="M45 128 Q165 172 292 62" stroke="var(--primary)" strokeWidth="2" strokeDasharray="5 7" strokeOpacity=".65" />
    <g transform="rotate(-12 126 88)"><rect x="93" y="23" width="67" height="130" rx="15" fill="#111116" stroke="#ff975b" strokeWidth="2" /><rect x="100" y="34" width="53" height="104" rx="9" fill="url(#share-light)" /><path d="m118 71 23 15-23 15Z" fill="#161318" /><path d="M120 28h13" stroke="#ff975b" strokeWidth="3" strokeLinecap="round" /></g>
    <g transform="rotate(12 221 111)"><rect x="191" y="45" width="64" height="125" rx="15" fill="#111116" stroke="#b791ff" strokeWidth="2" /><rect x="198" y="56" width="50" height="98" rx="9" fill="#342342" /><path d="m211 88 23 15-23 15Z" fill="#ff975b" /><path d="M215 50h15" stroke="#b791ff" strokeWidth="3" strokeLinecap="round" /></g>
    <path d="m267 24 34 9-18 25-2-15-14-19Z" fill="url(#share-light)" /><path d="m267 24 14 19 20-10" stroke="#151019" strokeWidth="1.5" />
    <path d="M57 40v16m-8-8h16M289 143v14m-7-7h14" stroke="#ffaf71" strokeWidth="3" strokeLinecap="round" /><circle cx="72" cy="149" r="5" fill="#a57cdd" /><circle cx="269" cy="83" r="3" fill="#ff975b" />
    <rect x="136" y="142" width="68" height="29" rx="14.5" fill="var(--primary)" /><text x="170" y="161" textAnchor="middle" fontSize="12" fontWeight="800" fill="#171112">Magi ♡</text>
  </svg>;
}
