import { describe, it, expect } from "vitest";
import { canSelect, displaySeason, remainingDownloads, requiresAd, utcDay } from "../lib/downloadRules";
describe("règles Android MagiStream", () => {
  it("gratuit : 10 téléchargements par jour", () => { expect(remainingDownloads("free", 9)).toBe(1); expect(remainingDownloads("free", 10)).toBe(0); });
  it("Pro : 30 téléchargements par jour", () => { expect(remainingDownloads("pro", 29)).toBe(1); expect(remainingDownloads("pro", 30)).toBe(0); });
  it("Mage : illimité", () => expect(remainingDownloads("mage", 9999)).toBe(Infinity));
  it("jour change exactement à minuit UTC", () => { expect(utcDay(new Date("2026-12-30T23:59:59Z"))).toBe("2026-12-30"); expect(utcDay(new Date("2026-12-31T00:00:00Z"))).toBe("2026-12-31"); expect(utcDay(new Date("2026-12-31T01:00:00+02:00"))).toBe("2026-12-30"); });
  it("gratuit : le sixième épisode ne peut pas être sélectionné", () => { expect(canSelect("free", 4)).toBe(true); expect(canSelect("free", 5)).toBe(false); });
  it("Pro et Mage : sélection illimitée", () => { expect(canSelect("pro", 1000)).toBe(true); expect(canSelect("mage", 1000)).toBe(true); });
  it("aucune publicité pour un fichier téléchargé", () => { expect(requiresAd("free", true)).toBe(false); expect(requiresAd("pro", true)).toBe(false); });
  it("publicité avant une lecture en ligne gratuite, pas Premium", () => { expect(requiresAd("free")).toBe(true); expect(requiresAd("pro")).toBe(false); expect(requiresAd("mage")).toBe(false); });
  it("la saison est toujours affichée", () => { expect(displaySeason("")).toBe("Saison 1"); expect(displaySeason("Saison 2")).toBe("Saison 2"); });
});
