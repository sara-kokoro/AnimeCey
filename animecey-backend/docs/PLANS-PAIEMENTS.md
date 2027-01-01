# Plans de l'App : paiements (API)

Tout passe par `/api/plans` (connexion requise sauf `payment-options` et `prices`).

| Route | Rôle |
|---|---|
| `GET /payment-options` | pays + réseaux Mobile Money (`provider` : saspay ou moneyfusion), PayPal et crypto manuels, contacts |
| `POST /checkout` | crée la commande. Corps : `plan`, `months`, `method` (`mobile_money`, `paypal`, `crypto`), et pour Mobile Money `country`, `operator`, `phone` |
| `GET /orders/{ref}` | statut (`pending`, `paid`, `cancelled`) + compte à jour. À appeler toutes les 4 s après un paiement |
| `POST /redeem` | active un code `MAGI-XXXX-XXXX-XXXX` |
| `POST /webhook/moneyfusion`, `/webhook/saspay` | retours des fournisseurs (le statut est toujours revérifié chez eux) |

## Réponse de `/checkout`
`ref`, `amount`, `currency`, `pay_url` (à ouvrir si présent), `provider`, `method`, `manual` (true : la personne doit nous écrire), `message` (texte à afficher),
`contact` (telegram, whatsapp, email), `paypal_email` (PayPal), `coins` et `usdt_networks` (crypto).

## Choix du fournisseur (Mobile Money)
1. réseau SasPay : SoftPay (la personne valide sur son téléphone, `pay_url` vide) ;
2. SasPay indisponible ou pas configuré : MoneyFusion (page de paiement dans `pay_url`) si le pays le permet ;
3. sinon `manual: true` : l'admin reçoit la carte dans le bot et active avec « Paiement reçu : activer » ou /planvalider.

## Manuel (PayPal et crypto)
La personne paie, puis écrit avec sa capture. L'admin vérifie et active la commande (ou crée un code avec `/code`). Pour la crypto, l'admin lui envoie lui-même l'adresse du réseau choisi.
Prix crypto et PayPal : les prix USD / EUR de l'App. Un plan se paie aussi par code : `/code pro 3`.

## SasPay (SoftPay)
- Adresse de l'API : `https://api.saspay.me/api/v1` (essais : `https://sandbox-api.saspay.me/api/v1`). La clé secrète `sk_…` se crée sur app.saspay.me, section Développeur.
- Le serveur appelle `POST /payments/softpay/` (en-tête `Idempotency-Key` stable par commande : jamais de double débit) et vérifie par `GET /payments/{id}/verify/`.
- Wave, Orange Money, Djamo et la carte renvoient `checkout_url` : l'App doit l'ouvrir (c'est le `pay_url` du checkout).
- Code réseau : `réseau_pays` en minuscules (`mtn_bj`, `orange_ci`). Si SasPay en utilise un autre (par exemple pour Mixx by Yas), corrige-le avec `SASPAY_NETWORK_MAP`.
- Pays sans FCFA (Ghana, Guinée, Kenya, Nigeria, Ouganda, RDC, Tanzanie, Rwanda, Sierra Leone) : le montant est converti avec `PAY_RATES`. Sans taux, le pays passe en validation manuelle.
- Webhook : signature `X-Webhook-Signature` (HMAC-SHA256 de `horodatage.corps` avec `whsec_…`). Le statut est de toute façon revérifié auprès de SasPay.

## Madagascar
Paiement manuel : prix en dollars, la personne envoie l'argent en international vers le numéro congolais (`MG_PAY_NUMBER`), puis écrit avec sa capture. La réponse du checkout contient `pay_to` (pays, numéro, nom, réseau) et `manual: true`.
