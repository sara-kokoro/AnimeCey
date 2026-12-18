/** API publique des dons (JessiKaPay). Aucun compte requis. */
const BASE = (import.meta.env.VITE_JKPAY_API_URL as string | undefined)?.replace(/\/+$/, "") || "https://preferred-antonia-youtub-c1a62de8.koyeb.app";

export type DonateCountry = {
  code: string;
  name: string;
  dial: string;
  currency: string;
  rate_fcfa?: number;
  min: number;
  max: number;
  presets: number[];
  operators: string[];
};
export type DonateConfig = { countries: DonateCountry[] };
export type DonationStatus = "awaiting_payment" | "paid" | "failed" | "expired";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = (data as { detail?: unknown })?.detail;
    throw new Error(typeof detail === "string" ? detail : "Une erreur est survenue. Réessaie dans un instant.");
  }
  return data as T;
}

/** Config des pays : on nettoie la réponse pour qu'une donnée manquante ne fasse jamais planter la page. */
export const fetchDonateConfig = async (): Promise<DonateConfig> => {
  const raw = await call<{ countries?: Partial<DonateCountry>[] }>("/donate/config");
  const countries = (Array.isArray(raw?.countries) ? raw.countries : [])
    .filter((c): c is Partial<DonateCountry> & { code: string } => !!c && typeof c.code === "string" && Array.isArray(c.operators) && c.operators.length > 0)
    .map((c) => ({
      code: c.code,
      name: c.name ?? c.code,
      dial: c.dial ?? "",
      currency: c.currency ?? "XOF",
      rate_fcfa: c.rate_fcfa,
      min: Number(c.min) || 0,
      max: Number(c.max) || 10_000_000,
      presets: Array.isArray(c.presets) ? c.presets.map(Number).filter((n) => n > 0) : [],
      operators: c.operators as string[],
    }));
  if (countries.length === 0) throw new Error("Configuration des dons indisponible.");
  return { countries };
};

export const createDonation = (body: { amount: number; country: string; operator: string; phone: string; donor_name?: string }) =>
  call<{ id: string; status: DonationStatus; payment_url: string }>("/donate/create", { method: "POST", body: JSON.stringify(body) });

export const fetchDonationStatus = (id: string) =>
  call<{ status: DonationStatus; amount: number; currency: string; donor_name: string | null }>(`/donate/status/${encodeURIComponent(id)}`);
