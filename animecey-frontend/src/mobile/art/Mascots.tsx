/**
 * Les deux mascottes de MagiStream, dessinées en SVG : rien à télécharger, nettes à toutes les tailles.
 *  - Maki, le renard : le guide.
 *  - Bouh, le fantôme : son accompagnateur farceur, coiffé d'un seau de pop-corn.
 */
import { useId, type CSSProperties } from "react";
import { artUrl } from "./img";

export type Eyes = "open" | "happy" | "wink" | "sad" | "sleep";

interface Props {
  size?: number;
  eyes?: Eyes;
  className?: string;
  style?: CSSProperties;
  /** petits mouvements (respiration, queue, bras) */
  animated?: boolean;
}

const INK = "#1b1210";

function Eye({ x, y, kind, side, r = 1 }: { x: number; y: number; kind: Eyes; side: "l" | "r"; r?: number }) {
  const k = kind === "wink" ? (side === "r" ? "happy" : "open") : kind;
  if (k === "happy")
    return <path d={`M${x - 9 * r} ${y + 3} Q${x} ${y - 9 * r} ${x + 9 * r} ${y + 3}`} fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />;
  if (k === "sleep")
    return <path d={`M${x - 9 * r} ${y} Q${x} ${y + 7 * r} ${x + 9 * r} ${y}`} fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />;
  return (
    <g className="magi-blink" style={{ transformOrigin: `${x}px ${y}px` }}>
      <ellipse cx={x} cy={y} rx={8.5 * r} ry={11 * r} fill={INK} />
      <circle cx={x + 3} cy={y - 4.5} r={3.4 * r} fill="#fff" />
      <circle cx={x - 3} cy={y + 4.5} r={1.7 * r} fill="#fff" opacity={0.8} />
      {k === "sad" && (
        <path
          d={side === "l" ? `M${x - 11} ${y - 13} L${x + 7} ${y - 19}` : `M${x + 11} ${y - 13} L${x - 7} ${y - 19}`}
          stroke={INK}
          strokeWidth={4}
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

/** Tête du renard seule (repère 200×160) : réutilisée par les avatars. */
export function FoxHead({ eyes = "open" }: { eyes?: Eyes }) {
  return (
    <g>
      <path d="M43 86 C27 54 27 20 38 10 C54 14 78 34 90 56 Z" fill="#ff8433" />
      <path d="M157 86 C173 54 173 20 162 10 C146 14 122 34 110 56 Z" fill="#ff8433" />
      <path d="M48 68 C40 46 38 30 42 22 C54 28 68 42 76 56 Z" fill="#3a1d14" />
      <path d="M152 68 C160 46 162 30 158 22 C146 28 132 42 124 56 Z" fill="#3a1d14" />
      <path
        d="M100 42 C142 42 168 66 171 94 C173 106 184 112 180 118 C168 122 156 124 146 131 C130 142 114 153 100 153 C86 153 70 142 54 131 C44 124 32 122 20 118 C16 112 27 106 29 94 C32 66 58 42 100 42 Z"
        fill="#ff8433"
      />
      <path
        d="M29 96 C48 88 78 92 92 120 C95 128 97 132 100 132 C103 132 105 128 108 120 C122 92 152 88 171 96 C173 107 184 112 180 118 C168 122 156 124 146 131 C130 142 114 153 100 153 C86 153 70 142 54 131 C44 124 32 122 20 118 C16 112 27 107 29 96 Z"
        fill="#fff1e2"
      />
      <path d="M92 44 C93 32 99 27 106 24 C103 31 105 34 113 31 C110 37 110 40 111 45 Z" fill="#ff9a55" />
      <path d="M94 46 C96 60 104 60 106 46 Z" fill="#ffb27d" opacity=".7" />
      <ellipse cx="46" cy="114" rx="9" ry="5" fill="#ff9d7a" opacity=".75" />
      <ellipse cx="154" cy="114" rx="9" ry="5" fill="#ff9d7a" opacity=".75" />
      <Eye x={68} y={98} kind={eyes} side="l" />
      <Eye x={132} y={98} kind={eyes} side="r" />
      <path d="M92 123 C95 119 105 119 108 123 C108 129 103 132 100 132 C97 132 92 129 92 123 Z" fill={INK} />
      {eyes === "sad" ? (
        <path d="M92 143 Q100 137 108 143" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      ) : (
        <path d="M88 136 Q94 143 100 136 Q106 143 112 136" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      )}
    </g>
  );
}

function FoxSvg({
  size = 180,
  eyes = "open",
  pose = "wave",
  className,
  style,
  animated = true,
}: Props & { pose?: "wave" | "sit" | "box" }) {
  return (
    <svg viewBox="0 0 220 250" width={size} height={(size * 250) / 220} className={`${animated ? "magi-alive" : ""} ${className ?? ""}`} style={style} role="img" aria-label="Maki le renard">
      <ellipse cx="108" cy="240" rx="62" ry="7" fill="#000" opacity=".35" />
      <g className="magi-tail" style={{ transformOrigin: "134px 222px" }}>
        <path d="M126 226 C172 236 212 208 206 160 C204 142 188 128 174 136 C184 160 170 188 128 196 Z" fill="#f2701f" />
        <path d="M206 160 C204 142 188 128 174 136 C178 146 178 156 175 164 C186 160 192 172 203 176 C206 171 207 166 206 160 Z" fill="#fff1e2" />
      </g>
      <path d="M66 226 C56 184 74 150 108 150 C142 150 160 184 150 226 C148 240 68 240 66 226 Z" fill="#ff8433" />
      <path d="M84 230 C76 196 88 168 108 168 C128 168 140 196 132 230 C124 238 92 238 84 230 Z" fill="#fff1e2" />
      <ellipse cx="82" cy="234" rx="19" ry="9" fill="#3a1d14" />
      <ellipse cx="134" cy="234" rx="19" ry="9" fill="#3a1d14" />
      {pose === "sit" && (
        <>
          <path d="M78 176 C70 194 72 212 82 224" stroke="#e8661a" strokeWidth="15" strokeLinecap="round" fill="none" />
          <path d="M138 176 C146 194 144 212 134 224" stroke="#e8661a" strokeWidth="15" strokeLinecap="round" fill="none" />
        </>
      )}
      {pose === "wave" && (
        <>
          <path d="M140 178 C148 194 146 208 136 218" stroke="#e8661a" strokeWidth="15" strokeLinecap="round" fill="none" />
          <g className="magi-wave" style={{ transformOrigin: "74px 180px" }}>
            <path d="M74 180 C54 178 38 168 28 150" stroke="#e8661a" strokeWidth="15" strokeLinecap="round" fill="none" />
            <circle cx="27" cy="148" r="11" fill="#3a1d14" />
          </g>
        </>
      )}
      <path d="M66 158 C88 172 128 172 150 158 C156 164 156 172 151 177 C128 190 88 190 65 177 C60 172 60 164 66 158 Z" fill="#e62b34" />
      <path d="M74 178 C66 190 60 202 50 208 C60 214 76 212 86 204 C90 196 90 190 92 184 Z" fill="#c41f29" />
      <g transform="translate(8 6)">
        <FoxHead eyes={eyes} />
      </g>
      {pose === "box" && (
        <g>
          <rect x="70" y="180" width="76" height="48" rx="9" fill="#24262c" stroke="#3b3e47" strokeWidth="2" />
          <path d="M108 190 V212 M98 203 L108 213 L118 203" stroke="var(--primary)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <circle cx="69" cy="205" r="10" fill="#3a1d14" />
          <circle cx="147" cy="205" r="10" fill="#3a1d14" />
        </g>
      )}
    </svg>
  );
}

/** Corps du fantôme (repère 200×210), sans ombre : réutilisé par les avatars. */
export function GhostShape({ eyes = "happy", hat = true }: { eyes?: Eyes; hat?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <g>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d5d9ea" />
        </linearGradient>
      </defs>
      <path d="M36 128 C22 126 10 134 8 146 C18 156 34 154 42 146 Z" fill="#e6e9f4" />
      <path d="M164 128 C178 126 190 134 192 146 C182 156 166 154 158 146 Z" fill="#d5d9ea" />
      <path
        d="M100 40 C144 40 166 72 166 114 C166 146 174 172 162 196 C155 208 145 194 134 193 C122 192 121 210 108 210 C95 210 95 193 82 193 C70 193 66 212 52 205 C34 196 34 150 34 114 C34 72 56 40 100 40 Z"
        fill={`url(#g${id})`}
      />
      <ellipse cx="58" cy="126" rx="10" ry="6" fill="#ffb3a0" opacity=".85" />
      <ellipse cx="142" cy="126" rx="10" ry="6" fill="#ffb3a0" opacity=".85" />
      <Eye x={74} y={106} kind={eyes} side="l" />
      <Eye x={126} y={106} kind={eyes} side="r" />
      {eyes === "sad" ? (
        <path d="M90 140 Q100 130 110 140" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      ) : eyes === "sleep" ? (
        <ellipse cx="100" cy="134" rx="6" ry="7" fill={INK} />
      ) : (
        <>
          <path d="M80 126 Q100 134 120 126 C120 150 108 158 100 158 C92 158 80 150 80 126 Z" fill={INK} />
          <path d="M91 148 C94 142 106 142 109 148 C108 155 104 158 100 158 C96 158 92 155 91 148 Z" fill="#e62b34" />
          <path d="M86 128 L91 137 L96 130 Z" fill="#fff" />
        </>
      )}
      {hat && (
        <g transform="rotate(13 116 40)">
          <circle cx="96" cy="8" r="10" fill="#ffe9b8" /><circle cx="112" cy="2" r="11" fill="#fff4d6" />
          <circle cx="130" cy="5" r="11" fill="#ffe2a0" /><circle cx="142" cy="13" r="9" fill="#fff4d6" /><circle cx="120" cy="12" r="10" fill="#ffecc2" />
          <path d="M84 14 L150 14 L142 54 L92 54 Z" fill="#fff" />
          <path d="M84 14 L97 14 L102 54 L92 54 Z M110 14 L124 14 L122 54 L112 54 Z M137 14 L150 14 L142 54 L132 54 Z" fill="#e62b34" />
          <path d="M82 14 H152" stroke="#c41f29" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
    </g>
  );
}

function GhostSvg({ size = 170, eyes = "happy", className, style, animated = true }: Props) {
  return (
    <svg viewBox="0 -12 200 240" width={size} height={(size * 240) / 200} className={className} style={style} role="img" aria-label="Bouh le fantôme">
      <ellipse cx="100" cy="222" rx="42" ry="5" fill="#000" opacity=".3" />
      <g className={animated ? "magi-float" : ""}>
        <GhostShape eyes={eyes} />
      </g>
    </svg>
  );
}

/** Le renard en plein bond, de profil (intro). */
function FoxLeapSvg({ size = 220, className, style }: Props) {
  return (
    <svg viewBox="0 0 300 170" width={size} height={(size * 170) / 300} className={className} style={style} aria-hidden="true">
      <path d="M92 98 C60 112 26 112 6 86 C-2 72 8 58 22 64 C40 78 62 74 96 64 Z" fill="#f2701f" />
      <path d="M6 86 C-2 72 8 58 22 64 C29 70 36 73 43 74 C34 82 34 92 38 103 C24 101 13 96 6 86 Z" fill="#fff1e2" />
      <path d="M104 100 C88 118 70 132 48 142" stroke="#d95d15" strokeWidth="15" strokeLinecap="round" fill="none" />
      <path d="M118 104 C106 124 92 140 74 152" stroke="#ff8433" strokeWidth="15" strokeLinecap="round" fill="none" />
      <circle cx="47" cy="143" r="9" fill="#3a1d14" /><circle cx="72" cy="153" r="9" fill="#3a1d14" />
      <path d="M86 78 C100 56 150 50 192 60 C206 66 206 92 192 102 C160 116 108 118 90 106 C82 98 82 86 86 78 Z" fill="#ff8433" />
      <path d="M100 108 C128 118 166 114 192 102 C200 94 202 88 201 80 C172 100 128 104 100 108 Z" fill="#fff1e2" />
      <path d="M190 98 C212 108 232 112 254 104" stroke="#d95d15" strokeWidth="14" strokeLinecap="round" fill="none" />
      <path d="M184 104 C202 120 222 128 244 124" stroke="#ff8433" strokeWidth="14" strokeLinecap="round" fill="none" />
      <circle cx="256" cy="103" r="8.5" fill="#3a1d14" /><circle cx="247" cy="124" r="8.5" fill="#3a1d14" />
      <path d="M176 58 C182 74 184 90 180 104 C188 108 198 106 204 100 C210 84 206 68 198 56 Z" fill="#e62b34" />
      <path d="M180 62 C160 44 138 42 118 48 C130 54 134 60 130 68 C148 64 164 66 180 76 Z" fill="#c41f29" />
      <path d="M200 34 C194 16 198 4 206 0 C216 6 224 18 226 30 Z" fill="#ff8433" />
      <path d="M218 34 C216 16 222 4 232 2 C240 10 244 22 242 34 Z" fill="#ff8433" /><path d="M224 28 C223 18 227 12 231 11 C235 16 237 22 236 29 Z" fill="#3a1d14" />
      <path d="M190 62 C188 38 206 24 230 26 C250 28 260 42 270 52 C284 58 292 62 290 68 C284 78 262 80 244 84 C220 90 192 86 190 62 Z" fill="#ff8433" />
      <path d="M290 68 C284 78 262 80 244 84 C226 88 206 87 196 78 C216 76 232 66 246 60 C262 56 282 60 290 68 Z" fill="#fff1e2" />
      <ellipse cx="289" cy="65" rx="6" ry="5" fill={INK} />
      <ellipse cx="243" cy="50" rx="5.5" ry="7.5" fill={INK} /><circle cx="245" cy="47" r="2.2" fill="#fff" />
    </svg>
  );
}

/* ── Versions PNG : si l'image existe dans src/mobile/img/, elle remplace le dessin ci-dessus ─────────────── */

/** Poses de Maki. wave, sit et box existaient déjà ; les autres ont leur propre image. */
export type MakiPose = "wave" | "sit" | "box" | "reflechit" | "cherche" | "hors-ligne" | "victoire" | "cle" | "couronne" | "saute" | "court" | "montre";
/** Poses de Bouh. Sans pose, l'image suit l'expression des yeux. */
export type BouhPose = "coucou" | "rit" | "surpris" | "fait-peur" | "popcorn" | "signe" | "triche" | "boude";

const MAKI_AUTRES: Record<string, string> = { reflechit: "reflechit", cherche: "cherche", "hors-ligne": "hors-ligne", victoire: "victoire", cle: "cle", couronne: "couronne", saute: "saute", court: "court", montre: "montre" };

/** Nom du fichier maki/<nom>.png pour une pose et une expression. */
function makiFile(pose: MakiPose, eyes: Eyes): string {
  if (pose === "box") return "telecharge";
  if (pose !== "wave" && pose !== "sit") return MAKI_AUTRES[pose];
  if (eyes === "sad") return "triste";
  if (eyes === "sleep") return "dodo";
  if (eyes === "wink") return "clin-doeil";
  if (pose === "sit") return eyes === "happy" ? "content" : "assis";
  return "salut";
}

/** Nom du fichier bouh/<nom>.png. */
function bouhFile(eyes: Eyes, pose?: BouhPose): string {
  if (pose) return pose;
  return eyes === "sad" ? "triste" : eyes === "sleep" ? "dodo" : eyes === "wink" ? "clin-doeil" : "content";
}

/** Pose du dessin SVG quand l'image n'est pas encore là. */
function svgPose(pose: MakiPose): "wave" | "sit" | "box" {
  if (pose === "wave" || pose === "sit" || pose === "box") return pose;
  return pose === "victoire" || pose === "montre" || pose === "saute" || pose === "court" ? "wave" : "sit";
}

function Picture({ url, alt, size, className, style, animated }: { url: string; alt: string; size: number; className?: string; style?: CSSProperties; animated: boolean }) {
  return <img src={url} alt={alt} draggable={false} className={`${animated ? "magi-float" : ""} ${className ?? ""}`} style={{ width: size, height: "auto", ...style }} />;
}

export function Fox({ pose = "wave", ...rest }: Props & { pose?: MakiPose }) {
  const eyes = rest.eyes ?? "open";
  const url = artUrl(`maki/${makiFile(pose, eyes)}`);
  if (!url) return <FoxSvg {...rest} eyes={eyes} pose={svgPose(pose)} />;
  return <Picture url={url} alt="Maki le renard" size={rest.size ?? 180} className={rest.className} style={rest.style} animated={rest.animated ?? true} />;
}

export function Ghost({ pose, ...rest }: Props & { pose?: BouhPose }) {
  const eyes = rest.eyes ?? "happy";
  const url = artUrl(`bouh/${bouhFile(eyes, pose)}`);
  if (!url) return <GhostSvg {...rest} eyes={eyes} />;
  return <Picture url={url} alt="Bouh le fantôme" size={rest.size ?? 170} className={rest.className} style={rest.style} animated={rest.animated ?? true} />;
}

/** Le renard en plein bond (intro). Image : maki/saute.png, plus large que haute. */
export function FoxLeap(props: Props) {
  const url = artUrl("maki/saute");
  if (!url) return <FoxLeapSvg {...props} />;
  return <Picture url={url} alt="" size={props.size ?? 220} className={props.className} style={props.style} animated={false} />;
}

/** Image de groupe (duo/<nom>.png) ; sans fichier, rend le repli donné. */
export function Pair({ name, size = 300, className, children }: { name: string; size?: number; className?: string; children?: React.ReactNode }) {
  const url = artUrl(`duo/${name}`);
  if (!url) return <>{children}</>;
  return <img src={url} alt="" draggable={false} className={className} style={{ width: size, height: "auto" }} />;
}
