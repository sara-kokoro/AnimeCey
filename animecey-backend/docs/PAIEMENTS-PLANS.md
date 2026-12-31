# Paiements des plans MagiStream

## Plans / tarifs utilisés par le backend

- Pro : 600 XOF / mois ; 1 EUR ou 1 USD / mois.
- Mage : 1 200 XOF / mois ; 2 EUR ou 2 USD / mois.
- Durées disponibles : 1, 3 et 12 mois ; réduction de 17 % sur 3 et 12 mois.
- L'échéance ajoutée est calculée à 30 jours par mois, en prolongeant la date existante si le compte a déjà un plan actif.

Ces tarifs reprennent ceux du frontend livré. Vérifier la grille commerciale avant la mise en production.

## Variables d'environnement

```env
SASPAY_API_KEY=sk_live_...
SASPAY_BASE_URL=https://api.saspay.me/api/v1
MONEYFUSION_API_URL=https://... # URL privée exacte fournie par le tableau de bord MoneyFusion
PAYPAL_RECEIVER_EMAIL=payments@example.com
PLAN_PAYMENT_WHATSAPP=+...
PLAN_PAYMENT_TELEGRAM=https://t.me/...
PLAN_PAYMENT_EMAIL=payments@example.com
PLAN_PAYMENT_RETURN_URL=https://magi-stream.online/paiement/retour
PLAN_CRYPTO_ADDRESSES_JSON={}
```

Ne jamais exposer `SASPAY_API_KEY` ou `MONEYFUSION_API_URL` au frontend.

## API

- `GET /api/plans/catalog` : plans, opérateurs et méthodes disponibles.
- `POST /api/plans/checkout` (authentifié) : démarre un paiement mobile money SasPay / MoneyFusion ou crée une demande manuelle PayPal / crypto.
- `GET /api/plans/orders/{reference}` (authentifié) : statut de la commande et vérification du paiement auprès du fournisseur.
- `POST /api/plans/manual-proof` (authentifié) : rattache l'adresse PayPal expéditrice / référence de transaction à une commande manuelle.
- `POST /api/plans/redeem` (authentifié) : active un code à usage unique.
- `POST /api/plans/webhooks/saspay` et `/api/plans/webhooks/moneyfusion` : webhooks ; le backend revérifie le statut chez le fournisseur avant d'activer le plan.
- `GET /api/plans/admin/orders` et `POST /api/plans/admin/orders/{reference}/approve` : validation admin.

Le backend n'active jamais un plan à partir d'une simple redirection navigateur ou d'une capture d'écran. SasPay et MoneyFusion sont interrogés côté serveur avant activation. PayPal et crypto sont validés manuellement.

## Bot Telegram

- `/plans` : affiche les plans et renvoie vers la page des plans.
- `/pendingplans` : liste les paiements manuels en attente (admin).
- `/approveplan MAGI-XXXXXXXXXX` : après vérification manuelle, génère un code unique à transmettre au client (admin).
- `/newplancode <pro|mage> <1|3|12>` : génère un code de plan à usage unique (admin).
- `/grantplan <user_id> <pro|mage> <1|3|12>` : accorde un plan manuellement (admin).

## Réseaux opérateurs

La liste d'opérateurs est configurée à partir de la demande produit. Les codes réseau SasPay ne sont pas codés en dur : le backend les résout depuis l'endpoint officiel `/networks/` et ne propose que les réseaux actifs. Pour MoneyFusion, renseigner l'URL API privée fournie dans le dashboard. Le fallback SasPay vers MoneyFusion ne doit être activé que lorsqu'un même réseau est effectivement disponible chez les deux fournisseurs.

## À terminer côté frontend

L'écran `AppPay` livré attend actuellement un `pay_url`. En SasPay Softpay, `checkout_url` est parfois vide car la demande est poussée directement sur le téléphone. Le frontend devra alors conserver la référence retournée et interroger `GET /api/plans/orders/{reference}` jusqu'au statut `paid` ou `failed`. Les méthodes PayPal et crypto doivent afficher `details` et `contact` renvoyés par le backend, puis laisser l'utilisateur communiquer sa preuve à l'équipe.

## Migration

Au démarrage, `database.init_db()` ajoute `users.plan`, `users.plan_expires_at` et crée `plan_orders` et `plan_codes`. Vérifier les logs de démarrage de la base avant d'ouvrir les paiements en production.
