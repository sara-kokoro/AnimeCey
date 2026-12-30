/** Icônes des avantages Premium : trait plein + aplat orange, dessinées pour l'app. */
import type { ReactNode } from "react";

export type PerkId = "noads" | "download" | "bolt" | "select" | "screens" | "profiles" | "resume" | "request" | "icons" | "crown" | "infinity" | "theme";

const T = "var(--primary)";
const fill = { fill: T, fillOpacity: 0.22, stroke: "none" };
const PATHS: Record<PerkId, ReactNode> = {
  noads: <><rect {...fill} x="3" y="6" width="26" height="18" rx="5" /><path d="M9 6H24a5 5 0 0 1 5 5v8a5 5 0 0 1-1.6 3.7M23 24H8a5 5 0 0 1-5-5v-8a5 5 0 0 1 1.8-3.8" /><path d="M13.5 12v6l5-3z" fill={T} stroke={T} /><path d="M4 3.5 28.5 28" stroke={T} /></>,
  download: <><path {...fill} d="M4 18h24v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" /><path d="M4 19v4a5 5 0 0 0 5 5h14a5 5 0 0 0 5-5v-4" /><path d="M16 4v15m-6-5.5 6 6 6-6" stroke={T} /></>,
  bolt: <><circle {...fill} cx="16" cy="18" r="11" /><path d="M6.5 23.500A11 11 0 1 1 25.5 23.5" /><path d="M16 18l5.5-6" stroke={T} /><circle cx="16" cy="18" r="2.2" fill={T} stroke={T} /><path d="M12 3.500h8M9 28h14" /></>,
  select: <><rect {...fill} x="9" y="9" width="19" height="19" rx="5" /><rect x="9" y="9" width="19" height="19" rx="5" /><path d="M4 21V9a5 5 0 0 1 5-5h12" /><path d="M14 18.500l3.2 3.300L23 15.5" stroke={T} /></>,
  screens: <><rect {...fill} x="3" y="5" width="21" height="15" rx="4" /><path d="M17 20H7a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4h13a4 4 0 0 1 4 4v1M8 26h8" /><rect x="20" y="13" width="9" height="15" rx="2.8" stroke={T} /><path d="M24.5 24.500v.1" stroke={T} /></>,
  profiles: <><path {...fill} d="M2.5 27c0-6 4-9 9.5-9s9.5 3 9.5 9z" /><circle cx="12" cy="10.5" r="5.5" /><path d="M2.5 27c0-6 4-9 9.5-9s9.5 3 9.5 9" /><path d="M20.5 5.500a5.3 5.3 0 0 1 0 10M24.5 19c3 1.2 5 4 5 8" stroke={T} /></>,
  resume: <><circle {...fill} cx="16" cy="17" r="11" /><path d="M7.5 10A11 11 0 1 1 5 17" /><path d="M7 4v6.500h6.5" /><path d="M13.5 12.500v9l7-4.500z" fill={T} stroke={T} /></>,
  request: <><path {...fill} d="M4 10a5 5 0 0 1 5-5h14a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5h-7l-7 5v-5a5 5 0 0 1-5-5z" /><path d="M4 10a5 5 0 0 1 5-5h14a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5h-7l-7 5v-5a5 5 0 0 1-5-5z" /><path d="M16 10v8m-4-4h8" stroke={T} /></>,
  icons: <><rect {...fill} x="17" y="17" width="11" height="11" rx="3.5" /><rect x="4" y="4" width="10" height="10" rx="3.2" /><rect x="18" y="4" width="10" height="10" rx="3.2" /><rect x="4" y="18" width="10" height="10" rx="3.2" /><path d="M23 17.500l1.7 3.6 3.8.5-2.8 2.7.7 3.9-3.4-1.9-3.4 1.9.7-3.9-2.8-2.7 3.8-.5z" fill={T} stroke={T} strokeWidth="1" /></>,
  crown: <><path {...fill} d="M4 10l6.5 5L16 5l5.5 10L28 10l-2.5 14h-19z" /><path d="M4 10l6.5 5L16 5l5.5 10L28 10l-2.5 14h-19z" /><path d="M7.5 28h17" stroke={T} /></>,
  infinity: <><path {...fill} d="M9 9.500a6.5 6.5 0 1 0 0 13c4 0 5.5-3.5 7-6.5 1.5 3 3 6.5 7 6.500a6.5 6.5 0 1 0 0-13c-4 0-5.5 3.5-7 6.5-1.5-3-3-6.5-7-6.500z" /><path d="M16 16c-1.5-3-3-6.5-7-6.500a6.5 6.5 0 1 0 0 13c4 0 5.5-3.5 7-6.500z" /><path d="M16 16c1.5-3 3-6.5 7-6.500a6.5 6.5 0 1 1 0 13c-4 0-5.5-3.5-7-6.500z" stroke={T} /></>,
  theme: <><path {...fill} d="M16 4a12 12 0 0 1 0 24z" /><circle cx="16" cy="16" r="12" /><path d="M16 4v24M16 10h10M16 16h12M16 22h10" stroke={T} /></>,
};

export function PerkIcon({ id, size = 28, className }: { id: PerkId; size?: number; className?: string }) {
  return <svg viewBox="0 0 32 32" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{PATHS[id]}</svg>;
}
