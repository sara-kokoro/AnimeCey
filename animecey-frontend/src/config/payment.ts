/**
 * Paiement des plans hors d'Afrique.
 * paypalMe : ton nom PayPal.me (ex. « magistream » pour paypal.me/magistream), ou VITE_PAYPAL_ME.
 * Vide : l'app demande le lien au serveur (POST /plans/checkout avec method: "paypal"), et propose Telegram s'il n'en a pas.
 */
export const PAYMENT = {
  paypalMe: ((import.meta.env.VITE_PAYPAL_ME as string | undefined) ?? "").trim(),
};
