/**
 * Publicités de Magi-Stream : Monetag et RichAds (téléchargements). Adsterra a été retiré.
 * Une chaîne vide désactive le format : rien n'est chargé et aucun espace n'est réservé.
 * Chaque valeur peut aussi venir d'une variable d'environnement (VITE_...).
 */
const env = import.meta.env;

/**
 * RichAds : tag VAST éditeur pour les téléchargements hors ligne.
 * La zone doit autoriser ce placement et les demandes consécutives.
 * Sans tag, les téléchargements restent bloqués : aucune pub simulée.
 */
export const RICHADS = {
  /** Pré-roll vidéo (VAST) avant la lecture. Les macros [DEVICEIP] et [DEVICEUA] sont remplies par lib/richads.ts. */
  preroll:
    (env.VITE_RICHADS_PREROLL as string | undefined) ??
    "https://16793.rtb.adp3.net/pre-roll-rp?pubid=1001326&siteid=414143&ip=[DEVICEIP]&ua=[DEVICEUA]",
  directLink: (env.VITE_RICHADS_DIRECTLINK as string | undefined) ?? "",
  vastTag: (env.VITE_RICHADS_VAST as string | undefined) ?? "",
};

/**
 * Monetag (tableau de bord Monetag → Sites → magi-stream.online).
 * Chaque valeur peut être remplacée par une variable d'environnement (VITE_MONETAG_...).
 * Une zone vide désactive le format.
 */
export const MONETAG = {
  /** OnClick (Popunder) : pages « détails » et « lecture ». */
  onclick: {
    zone: (env.VITE_MONETAG_ONCLICK_ZONE as string | undefined) ?? "12139840",
    src: "https://al5sm.com/tag.min.js",
  },
  /** Notifications push (remplacent celles de HilltopAds) : code Monetag collé tel quel. */
  push: {
    code:
      (env.VITE_MONETAG_PUSH_CODE as string | undefined) ??
      String.raw`<script src="https://5gvci.com/act/files/tag.min.js?z=12007084" data-cfasync="false" async></script>`,
  },
  /** In-Page Push (bannière de notification dans la page, sans autorisation) : zone « Interesting tag ». */
  inPagePush: {
    zone: (env.VITE_MONETAG_INPAGE_ZONE as string | undefined) ?? "12006031",
    src: "https://nap5k.com/tag.min.js",
  },
};

/**
 * Pubs Monetag réservées à l'APPLICATION Android (jamais sur le site) :
 * Vignette (bannière plein écran) et In-Page Push, chargées une fois à l'ouverture de l'app.
 */
export const APP_ADS = {
  vignette: {
    zone: (env.VITE_APP_VIGNETTE_ZONE as string | undefined) ?? "11978346",
    src: "https://n6wxm.com/vignette.min.js",
  },
  inPagePush: {
    zone: (env.VITE_APP_INPAGE_ZONE as string | undefined) ?? "12006031",
    src: "https://nap5k.com/tag.min.js",
  },
};

// Legacy modules shipped in the archive remain importable. Removed networks stay disabled.
export const ADSTERRA = { native: { src: "" }, banner: { src: "", width: 320, height: 50 }, socialBar: { src: "" } };
export const HILLTOP = { banner: "", multitag: "" };
export const CLICKADILLA = { loader: "", bannerId: "" };
export const ONCLICKA = { loader: "", bannerId: "" };
export const VAST = { tag: "", minIntervalMin: 15 };
