/**
 * Réseaux et dons de Magi-Stream.
 * - telegram : ta chaîne Telegram (peut être changée avec VITE_TELEGRAM_URL sur Vercel). Vide = bouton caché.
 * - wallets : adresses de dons (une par réseau). Les mêmes adresses sont dans app/www/offline.html.
 */
export const SOCIAL = {
  telegram: ((import.meta.env.VITE_TELEGRAM_URL as string | undefined) ?? "https://t.me/MagiStream").trim(),
  whatsapp: "https://whatsapp.com/channel/0029VbENnAH05MUZqTTOQp1t",
  facebook: "https://www.facebook.com/profile.php?id=61596306176125",
};

export interface Wallet {
  id: string;
  name: string;
  networks: string;
  address: string;
}

export const WALLETS: Wallet[] = [
  { id: "ton", name: "TON", networks: "Réseau TON (et jettons TON)", address: "UQB2AtUsv6XwSC-Rd7Kcgueay5GHW_04CbcaOXw77pzAlkCX" },
  {
    id: "evm",
    name: "Ethereum et réseaux compatibles",
    networks: "Ethereum, BNB Chain, Robinhood Chain, Arbitrum, Polygon, Base, Avalanche",
    address: "0x3dC527c09A3c7196348bFaABf1b6914E43273893",
  },
  { id: "sol", name: "Solana", networks: "Réseau Solana", address: "9t5phrrrxGBX2ETwKu4nawSxiBuL4ZzFzP2HvofHopuv" },
  { id: "tron", name: "Tron", networks: "Réseau Tron (TRC-20)", address: "TP7qK2vM83PJb6KuSyYbEMgtzp1EUFHyAM" },
  { id: "btc", name: "Bitcoin", networks: "Réseau Bitcoin", address: "bc1qcw0njn0vz05adqds33wzn8dk474lzyc0p57vdy" },
];
