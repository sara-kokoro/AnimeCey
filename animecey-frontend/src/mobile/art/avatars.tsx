/** Avatars de profil, embarqués dans l'app. La clé est ce qui est enregistré sur le serveur. */
import { FoxHead, GhostShape, type Eyes } from "./Mascots";
import { artUrl } from "./img";

type Extra = "casque" | "lunettes" | "couronne" | "ninja";
interface Def { who: "fox" | "ghost" | "mark"; bg: string; eyes?: Eyes; extra?: Extra; fg?: string }

export const AVATARS: Record<string, Def> = {
  renard: { who: "fox", bg: "#7c1d22", eyes: "open" },
  "renard-clin": { who: "fox", bg: "#1f5c63", eyes: "wink" },
  "renard-casque": { who: "fox", bg: "#38315f", eyes: "happy", extra: "casque" },
  "renard-lunettes": { who: "fox", bg: "#c99a2e", eyes: "open", extra: "lunettes" },
  "renard-ninja": { who: "fox", bg: "#23262d", eyes: "open", extra: "ninja" },
  "renard-dodo": { who: "fox", bg: "#27405f", eyes: "sleep" },
  fantome: { who: "ghost", bg: "#4a2a6b", eyes: "happy" },
  "fantome-clin": { who: "ghost", bg: "#b8462b", eyes: "wink" },
  "fantome-casque": { who: "ghost", bg: "#1d6b52", eyes: "open", extra: "casque" },
  "fantome-lunettes": { who: "ghost", bg: "#a33a5e", eyes: "open", extra: "lunettes" },
  "fantome-roi": { who: "ghost", bg: "#23262d", eyes: "happy", extra: "couronne" },
  "fantome-dodo": { who: "ghost", bg: "#27405f", eyes: "sleep" },
  "magi-orange": { who: "mark", bg: "oklch(0.73 0.19 43)", fg: "#0c0c0d" },
  "magi-nuit": { who: "mark", bg: "#15161a", fg: "oklch(0.73 0.19 43)" },
  "magi-ivoire": { who: "mark", bg: "#f3ead9", fg: "#c2410c" },
};

export const AVATAR_GROUPS: { title: string; hint: string; keys: string[] }[] = [
  { title: "Maki, le renard", hint: "Le guide. Il connaît tous les raccourcis.", keys: Object.keys(AVATARS).filter((k) => k.startsWith("renard")) },
  { title: "Bouh, le fantôme", hint: "Le farceur. Il a caché tes popcorns.", keys: Object.keys(AVATARS).filter((k) => k.startsWith("fantome")) },
  { title: "MagiStream", hint: "Pour les fidèles.", keys: Object.keys(AVATARS).filter((k) => k.startsWith("magi")) },
];

function Extras({ kind, ghost }: { kind: Extra; ghost: boolean }) {
  const y = ghost ? 106 : 98;
  const [l, r] = ghost ? [74, 126] : [68, 132];
  if (kind === "lunettes")
    return (
      <g fill="none" stroke="#14151a" strokeWidth="6">
        <circle cx={l} cy={y} r="20" fill="#fff" fillOpacity=".18" /><circle cx={r} cy={y} r="20" fill="#fff" fillOpacity=".18" />
        <path d={`M${l + 20} ${y - 3} Q100 ${y - 11} ${r - 20} ${y - 3}`} />
      </g>
    );
  if (kind === "casque") {
    const [a, b, top] = ghost ? [32, 168, 30] : [26, 174, 34];
    return (
      <g>
        <path d={`M${a + 4} ${y} C${a} ${top} ${b} ${top} ${b - 4} ${y}`} fill="none" stroke="#14151a" strokeWidth="11" strokeLinecap="round" />
        <rect x={a - 10} y={y - 18} width="26" height="42" rx="12" fill="#14151a" /><rect x={b - 16} y={y - 18} width="26" height="42" rx="12" fill="#14151a" />
        <rect x={a - 4} y={y - 8} width="7" height="22" rx="3.5" fill="#e62b34" /><rect x={b - 3} y={y - 8} width="7" height="22" rx="3.5" fill="#e62b34" />
      </g>
    );
  }
  if (kind === "couronne") return <path d="M66 50 L60 12 L82 30 L100 6 L118 30 L140 12 L134 50 Q100 38 66 50 Z" fill="#f2b51d" stroke="#c98a0b" strokeWidth="3" strokeLinejoin="round" />;
  return (
    <g>
      <path d="M30 78 C60 62 140 62 170 78 L170 64 C140 46 60 46 30 64 Z" fill="#e62b34" />
      <path d="M168 66 L196 54 L188 70 L198 82 L168 78 Z" fill="#c41f29" />
    </g>
  );
}

/** Le « M » lecture de MagiStream. */
export function MagiMark({ color = "currentColor" }: { color?: string }) {
  return (
    <g fill="none" stroke={color} strokeWidth="23" strokeLinecap="round" strokeLinejoin="round">
      <path d="M47 148 V60 L100 114 L153 60 V148" />
    </g>
  );
}

export function ProfileAvatar({ id, size = 96, className = "" }: { id?: string; size?: number; className?: string }) {
  const def = AVATARS[id ?? ""] ?? AVATARS.renard;
  const ghost = def.who === "ghost";
  const pic = artUrl(`avatars/${AVATARS[id ?? ""] ? id : "renard"}`);
  if (pic)
    return (
      <span className={`inline-block shrink-0 rounded-full overflow-hidden ${className}`} style={{ width: size, height: size, background: def.bg }}>
        <img src={pic} alt="" draggable={false} className="w-full h-full object-cover" />
      </span>
    );
  return (
    <span className={`inline-block shrink-0 rounded-full overflow-hidden ${className}`} style={{ width: size, height: size, background: def.bg }}>
      <svg viewBox={def.who === "mark" ? "0 0 200 200" : ghost ? "0 0 200 200" : "0 -8 200 200"} width={size} height={size} aria-hidden="true">
        {def.who === "mark" ? (
          <MagiMark color={def.fg} />
        ) : ghost ? (
          <g transform="translate(16 26) scale(.84)">
            <GhostShape eyes={def.eyes} hat={!def.extra} />
            {def.extra && <Extras kind={def.extra} ghost />}
          </g>
        ) : (
          <g>
            <path d="M46 200 C46 156 70 142 100 142 C130 142 154 156 154 200 Z" fill="#e8661a" />
            <path d="M58 158 C80 170 120 170 142 158 L148 176 C124 188 76 188 52 176 Z" fill="#e62b34" />
            <g transform="translate(10 12) scale(.9)">
              <FoxHead eyes={def.eyes} />
              {def.extra && <Extras kind={def.extra} ghost={false} />}
            </g>
          </g>
        )}
      </svg>
    </span>
  );
}
