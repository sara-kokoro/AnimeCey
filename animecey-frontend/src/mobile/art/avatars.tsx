/**
 * Photos de profil : les images de public/img/(anime, cartoon, film), embarquées dans l'app.
 * La clé enregistrée sur le serveur est courte et stable (« anime-00489e79e0 ») : dossier + début du nom du fichier.
 */
import { useState } from "react";

declare const __MAGI_AVATARS__: string[] | undefined;

export interface AvatarPic { key: string; group: string; url: string }

const keyOf = (file: string) => {
  const [dir, name] = file.split("/");
  return `${dir}-${name.replace(/\.[^.]+$/, "").replace(/[^a-z0-9]/gi, "").slice(0, 10).toLowerCase()}`;
};
const FILES: string[] = typeof __MAGI_AVATARS__ === "undefined" ? [] : __MAGI_AVATARS__;
export const AVATARS: AvatarPic[] = FILES.map((f) => ({ key: keyOf(f), group: f.split("/")[0], url: `/img/${f.split("/").map(encodeURIComponent).join("/")}` }));
const BY_KEY = new Map(AVATARS.map((a) => [a.key, a]));

export const AVATAR_GROUPS = [
  { id: "anime", title: "Animés" },
  { id: "cartoon", title: "Cartoons" },
  { id: "film", title: "Films" },
].map((g) => ({ ...g, pics: AVATARS.filter((a) => a.group === g.id) }));

export const isAvatar = (id?: string | null): id is string => !!id && BY_KEY.has(id);
export const randomAvatar = () => AVATARS[Math.floor(Math.random() * AVATARS.length)]?.key ?? "";

/** Ancien avatar dessiné ou inconnu : toujours la même photo pour la même personne. */
function pictureFor(id?: string, seed?: string): AvatarPic | undefined {
  const known = BY_KEY.get(id ?? "");
  if (known || !AVATARS.length) return known;
  let h = 7;
  for (const c of `${seed ?? ""}${id ?? ""}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATARS[h % AVATARS.length];
}
export const avatarUrl = (id?: string, seed?: string) => pictureFor(id, seed)?.url;

export function ProfileAvatar({ id, seed, size = 96, className = "" }: { id?: string; seed?: string; size?: number; className?: string }) {
  const url = avatarUrl(id, seed);
  const [ready, setReady] = useState(false);
  return (
    <span className={`${className.includes("block") ? "" : "inline-block"} shrink-0 rounded-full overflow-hidden bg-surface-2 ${className}`} style={{ width: size, height: size }}>
      {url && <img key={url} src={url} alt="" draggable={false} loading="lazy" decoding="async" onLoad={() => setReady(true)} className={`w-full h-full object-cover transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`} />}
    </span>
  );
}
