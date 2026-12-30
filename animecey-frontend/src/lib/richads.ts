import api from "@/api/axios";

/** Remplit les macros de RichAds : le lecteur ne le fait pas tout seul. */
export async function fillRichAdsMacros(tag: string): Promise<string> {
  let ip = "";
  try {
    ip = (await api.get<{ ip: string }>("/ads/ip", { timeout: 3000 })).data.ip ?? "";
  } catch {
    /* IP inconnue : on demande quand même la pub */
  }
  return tag
    .replace("[DEVICEIP]", encodeURIComponent(ip))
    .replace("[DEVICEUA]", encodeURIComponent(navigator.userAgent));
}
