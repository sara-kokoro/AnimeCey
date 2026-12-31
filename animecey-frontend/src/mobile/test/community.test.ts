import { describe, expect, it } from "vitest";
import { communityDue } from "../lib/community";
describe("communauté tous les deux jours", () => {
  it("ne réapparaît pas avant 48 heures", () => expect(communityDue(1000, 1000 + 2 * 86400000 - 1)).toBe(false));
  it("réapparaît à 48 heures", () => expect(communityDue(1000, 1000 + 2 * 86400000)).toBe(true));
});
