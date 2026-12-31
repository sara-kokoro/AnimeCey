/** Pays du paiement. Afrique : Mobile Money avec indicatif. Ailleurs : PayPal. */
export type Zone = "afrique" | "europe" | "amerique" | "asie" | "oceanie";
export interface Country { code: string; name: string; zone: Zone; dial?: string }

const AFRICA =
  "BJ229 BF226 BI257 CM237 CV238 CF236 KM269 CG242 CD243 CI225 DJ253 DZ213 EG20 ER291 SZ268 ET251 GA241 GM220 GH233 GN224 GW245 GQ240 KE254 LS266 LR231 LY218 MG261 MW265 ML223 MA212 MU230 MR222 MZ258 NA264 NE227 NG234 UG256 RW250 ST239 SN221 SC248 SL232 SO252 SD249 SS211 ZA27 TZ255 TD235 TG228 TN216 ZM260 ZW263 AO244 BW267";
const REST: [Zone, string][] = [
  ["europe", "AL AD AT BY BE BA BG HR CY DK EE FI FR DE GR HU IS IE IT LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA"],
  ["amerique", "AG AR BS BB BZ BO BR CA CL CO CR CU DM DO EC SV GD GT GY HT HN JM MX NI PA PY PE KN LC VC SR TT US UY VE GF GP MQ"],
  ["asie", "AF AM AZ BH BD BT BN KH CN GE IN ID IR IQ IL JP JO KZ KW KG LA LB MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE HK MO"],
  ["oceanie", "AU FJ KI MH FM NR NZ PW PG WS SB TO TV VU NC PF RE YT"],
];
export const ZONES: { id: Zone; label: string }[] = [
  { id: "afrique", label: "Afrique" },
  { id: "europe", label: "Europe" },
  { id: "amerique", label: "Amérique" },
  { id: "asie", label: "Asie" },
  { id: "oceanie", label: "Océanie et îles" },
];

const names = (() => {
  try { return new Intl.DisplayNames(["fr"], { type: "region" }); } catch { return null; }
})();
const nameOf = (code: string) => names?.of(code) ?? code;
const byName = (a: Country, b: Country) => a.name.localeCompare(b.name, "fr");

export const COUNTRIES: Country[] = [
  ...AFRICA.split(" ").map((x): Country => ({ code: x.slice(0, 2), dial: `+${x.slice(2)}`, name: nameOf(x.slice(0, 2)), zone: "afrique" })).sort(byName),
  ...REST.flatMap(([zone, list]) => list.split(" ").map((code): Country => ({ code, name: nameOf(code), zone })).sort(byName)),
];
export const countryOf = (code: string) => COUNTRIES.find((c) => c.code === code);

export type PayMethod = "mobile_money" | "paypal" | "crypto";
export const MOBILE_COUNTRIES = new Set("TG BJ BF CI ML NE CM CG GA GH GN KE NG UG CD SN SL TZ RW TD".split(" "));
export const methodFor = (c: Country): PayMethod => (MOBILE_COUNTRIES.has(c.code) ? "mobile_money" : "paypal");
/** Europe en euros, le reste du monde (hors Afrique) en dollars. */
export const currencyFor = (c: Country): "XOF" | "EUR" | "USD" => (MOBILE_COUNTRIES.has(c.code) ? "XOF" : c.zone === "europe" || ["GF", "GP", "MQ", "RE", "YT"].includes(c.code) ? "EUR" : "USD");
