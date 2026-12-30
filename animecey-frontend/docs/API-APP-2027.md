# Ce que l'app attend du backend (refonte 2027)

L'app est prête côté écran. Chaque point ci-dessous est déjà appelé par l'app ; tant que le serveur ne le propose pas,
l'app reste sur le plan Gratuit et affiche un message gentil au lieu de planter.

## 1. Le plan dans le compte
`POST /auth/login` et `GET /auth/me` renvoient en plus : `plan` ("free", "pro" ou "mage") et `plan_expires_at` (date ISO en UTC, ou null).
Un plan dont la date est passée vaut "free" (l'app le recalcule aussi toute seule).

## 2. Appareils et sessions (1, 2 ou 6 écrans)
- Toutes les requêtes de l'app portent `X-Device-Id` (identifiant stable de l'appareil) et `X-Device-Name` (ex. « Pixel 7 »).
- Le serveur tient une table des sessions : utilisateur, appareil, nom, dernière activité.
- Quand un nouvel appareil se connecte et que la limite du plan est atteinte (1, 2 ou 6), le serveur révoque la session **la plus ancienne**.
- Une requête d'un appareil révoqué reçoit `401` avec `{"detail": {"code": "session_replaced"}}` ; un jeton périmé reçoit `session_expired`.
  L'app déconnecte alors la personne et affiche « Quelqu'un a pris ta place ».

## 3. Profils
Limite 1 (Gratuit), 2 (Pro), 6 (Mage). Au-delà, `POST /profiles` répond `403` avec un `detail` lisible
(« Ton plan permet 2 profils. »). Les profils déjà créés restent.

## Photos de profil
Les photos viennent de `public/img/(anime, cartoon, film)` et sont embarquées dans l'app. Le serveur garde seulement une clé courte
(ex. `anime-00489e79e0`) dans `avatar` d'un profil (`/profiles`), ou dans `avatar_url` du compte (`PUT /auth/me`) tant que `/profiles` n'existe pas.
Pour ajouter une photo : dépose l'image dans l'un des trois dossiers puis reconstruis l'app. Ne renomme pas une image déjà utilisée.

## 4. Acheter et activer
`POST /plans/checkout` reçoit maintenant aussi : `method` ("mobile_money" en Afrique, "paypal" ailleurs), `country` (code à 2 lettres),
`currency` ("XOF", "EUR" ou "USD") et `phone` (Mobile Money seulement, ex. "+22890123456"). Les anciens champs ne changent pas.
Pour PayPal, `pay_url` doit être une adresse `paypal.com` : l'app refuse d'ouvrir une page Mobile Money pour un pays PayPal.
Sans réponse PayPal du serveur, l'app utilise ton lien PayPal.me s'il est rempli dans `src/config/payment.ts` (ou `VITE_PAYPAL_ME`).
Hors zone franc : Pro 1 € ou 1 $ par mois, Mage 2 € ou 2 $ par mois (mêmes remises sur 3 mois et 1 an).

`POST /plans/checkout` avec `{"plan": "pro" | "mage", "months": 1 | 3 | 12}` répond `{"pay_url": "https://…"}` (page Mobile Money).
La confirmation de paiement (webhook de ton service de paiement) active le plan sur le compte ; l'app relit le compte à son retour.

Prix (3 mois et 1 an : -17 %, arrondi à 10 F) :

| | 1 mois | 3 mois | 1 an |
|---|---|---|---|
| Pro | 600 F | 1 490 F | 5 980 F |
| Mage | 1 200 F | 2 990 F | 11 950 F |

`POST /plans/redeem` avec `{"code": "…"}` répond le compte à jour (ou `{"user": {…}}`).
Erreurs : `404` code inconnu, `400` ou `409` code déjà utilisé, avec un `detail` en français.
Règles annoncées dans l'app : un code ne sert qu'une fois ; s'il reste du temps sur le plan, la durée **s'ajoute**.
**À décider** : un code Mage sur un compte Pro encore actif (le plan passe à Mage, et le temps Pro restant ?).
Les codes sont créés par toi (bot ou admin) : plan, durée en mois, usage unique.

## 5. Téléchargements plus rapides
Le ticket de téléchargement renvoie un niveau de vitesse selon le plan : 0 (Gratuit), 1 (Pro, plus rapide), 2 (Mage, extrêmement rapide).
Idée : Gratuit passe par le serveur actuel avec l'attente ; Pro et Mage reçoivent un lien direct vers le stockage de fichiers, sans attente.

## 6. Demandes de titres
5 par jour (Gratuit), 15 (Pro), illimité (Mage). Au-delà : `429` avec un `detail` lisible.

## 7. Journal : commentaires
- `GET /blog/{slug}/comments` : liste `[{id, content, created_at, user_id, username, avatar}]`, du plus récent au plus ancien.
- `POST /blog/{slug}/comments` avec `{"content": "…"}` (compte obligatoire) : renvoie le commentaire créé.
- `DELETE /blog/comments/{id}` : l'auteur ou un admin.
Les likes existent déjà.

## 8. Reste à faire ensemble
Métadonnées AniList (animés) et fm-db (films et séries), notifications (Firebase ou OneSignal), « Suivre » un titre,
blog actualisé par l'admin, tableau de bord admin (téléchargements du jour, plus de suppression de contenu, broadcast en notifications avec image temporaire).
