/** Règles de l’interface Android ; un quota inviolable nécessite une validation côté serveur. */
export type DownloadPlan = "free" | "pro" | "mage";
export const DAILY_LIMIT: Record<DownloadPlan, number> = { free: 10, pro: 30, mage: Infinity };
export const utcDay = (date = new Date()) => date.toISOString().slice(0, 10);
export const remainingDownloads = (plan: DownloadPlan, used: number) => Math.max(0, DAILY_LIMIT[plan] - Math.max(0, used));
export const canSelect = (plan: DownloadPlan, count: number) => plan !== "free" || count < 5;
export const requiresAd = (plan: DownloadPlan, offlineFile = false) => plan === "free" && !offlineFile;
export const displaySeason = (label?: string) => label?.trim() || "Saison 1";
