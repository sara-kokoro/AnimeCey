import { afterEach, describe, expect, it, vi } from "vitest";
import { COUNTRIES, countryOf, currencyFor, methodFor } from "../lib/countries";
import { PLAN_CARDS, priceLabel } from "../lib/plans";
import { readQuery } from "../lib/query";
import { announceLimit, handledLimit, LimitError, onLimit } from "@/lib/limits";

const flat = (s: string) => s.replace(/\s/g, " ");
describe("prix des plans", () => {
  it("Pro : 600 F, 1 € et 1 $ par mois", () => expect((["XOF", "EUR", "USD"] as const).map((c) => flat(priceLabel("pro", 1, c)))).toEqual(["600 F", "1 €", "1 $"]));
  it("Mage : 1 200 F, 2 € et 2 $ par mois", () => expect((["XOF", "EUR", "USD"] as const).map((c) => flat(priceLabel("mage", 1, c)))).toEqual(["1 200 F", "2 €", "2 $"]));
  it("chaque avantage a son icône", () => PLAN_CARDS.forEach((c) => c.features.forEach((f) => expect(f.icon).toBeTruthy())));
});
describe("méthode de paiement selon le pays", () => {
  it("Afrique : Mobile Money, avec un indicatif partout", () => {
    expect(methodFor(countryOf("TG")!)).toBe("mobile_money");
    expect(COUNTRIES.filter((c) => c.zone === "afrique" && !/^\+\d{2,3}$/.test(c.dial ?? ""))).toEqual([]);
  });
  it("Hors des réseaux configurés : PayPal par défaut", () => expect(COUNTRIES.filter((c) => c.zone !== "afrique" && methodFor(c) !== "paypal")).toEqual([]));
  it("euros en Europe, dollars en Amérique et en Asie", () => expect(["FR", "US", "JP"].map((c) => currencyFor(countryOf(c)!))).toEqual(["EUR", "USD", "USD"]));
  it("un pays africain non configuré reste en paiement manuel", () => expect(methodFor(countryOf("DZ")!)).toBe("paypal"));
  it("aucun pays en double", () => expect(new Set(COUNTRIES.map((c) => c.code)).size).toBe(COUNTRIES.length));
});
describe("adresse", () => {
  it("la durée choisie survit aux guillemets du routeur", () => { expect(readQuery(new URLSearchParams("months=%2212%22&plan=mage"))("months")).toBe("12"); expect(readQuery(new URLSearchParams("plan=mage"))("plan")).toBe("mage"); });
});
describe("pop-up des limites", () => {
  afterEach(() => onLimit(null));
  it("une limite ouvre le pop-up dans l'app", () => { const open = vi.fn(); onLimit(open); expect(handledLimit(new LimitError("downloads", "x"))).toBe(true); expect(open).toHaveBeenCalledWith("downloads"); });
  it("sans pop-up (site), le message habituel reste", () => expect(announceLimit("downloads")).toBe(false));
  it("une autre erreur n'ouvre pas le pop-up", () => { const open = vi.fn(); onLimit(open); expect(handledLimit(new Error("réseau"))).toBe(false); expect(open).not.toHaveBeenCalled(); });
});
