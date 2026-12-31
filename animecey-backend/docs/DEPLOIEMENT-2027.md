# MagiStream — lot de connexion 2027

## Avant de remplacer tes fichiers
1. Fais une sauvegarde privée de ton serveur et de ses variables Koyeb.
2. Les sources livrées ne contiennent pas tes clés privées. Ton archive originale est inchangée. Les valeurs privées autrefois inscrites dans config.py doivent être présentes dans les variables Koyeb avant déploiement. Ne publie pas ton ancien config.py.
3. Conserve la même base de données : aucune suppression ni import de données existantes n’est demandé.

## Déployer sur Koyeb
- Utiliser le Dockerfile existant et la commande start.sh. Le serveur écoute PORT (défaut 8000).
- Conserver DATABASE_URL, SECRET_KEY, TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL_ID, TELEGRAM_ADMIN_IDS, BYSE_API_KEY, TMDB_API_KEY et les autres réglages actuellement utilisés.
- SECRET_KEY doit conserver sa valeur actuelle, sinon les sessions existantes seront invalidées.
- Ajouter SASPAY_API_KEY (clé PAYIN ou BOTH), SASPAY_BASE_URL (https://api.saspay.me/api/v1), MONEYFUSION_API_URL (URL personnelle du tableau de bord).
- Ajouter PLAN_PAYMENT_WEBHOOK_BASE avec l’adresse HTTPS publique Koyeb, sans /api.
- Ajouter PLAN_PAYMENT_RETURN_URL, PAYPAL_RECEIVER_EMAIL, PLAN_PAYMENT_WHATSAPP, PLAN_PAYMENT_TELEGRAM, PLAN_PAYMENT_EMAIL.
- MONEYFUSION_FALLBACK_NETWORKS_JSON contient uniquement les réseaux que ton contrat MoneyFusion prend effectivement en charge, par exemple {"TG":["Moov Money"]}. Ce fichier n’est pas une garantie de couverture.
- CORS_ORIGINS doit inclure les domaines existants et https://localhost (origine Capacitor Android). Les requêtes ajoutent X-Device-Id et X-Device-Name.
- Vérifier GET /api/health puis GET /api/plans/catalog.
- Webhooks : /api/plans/webhooks/saspay et /api/plans/webhooks/moneyfusion. Aucune activation ne repose sur le seul statut déclaré par le webhook ; le serveur vérifie transaction et montant chez le prestataire.

## Ce qui est inclus
- Choix opérateur envoyé par l’application ; tous pays : PayPal/crypto manuels ; pays configurés : Mobile Money.
- Suivi des commandes par référence et activation serveur des paiements automatiques confirmés.
- Prix mensuels Pro 600 F / Mage 1200 F ; arrondi des offres existantes longues identique à l’application (remise existante 17 %, à conserver ou réviser ensemble).
- Profils privés GET/POST/PUT/DELETE /api/profiles ; premier profil automatique.
- Sessions Android actives sur une fenêtre de deux minutes : gratuit 1, Pro 2, Mage 6. Les anciennes sessions sont révoquées et exigent une nouvelle connexion. Heartbeat toutes les minutes.
- Demandes Android par jour UTC : gratuit 5, Pro 15, Mage sans plafond ; compteur persistant. Le site conserve ses appels existants.
- Téléchargements du jour dans /api/admin/stats. Ce sont les téléchargements de contenus journalisés, PAS le nombre d’installations d’APK.
- Suppression de titres/épisodes désactivée dans les endpoints admin ; utiliser les commandes existantes du bot.
- POST /api/admin/app-broadcast (formulaire titre, texte, page interne, image optionnelle <= 2 Mo). L’image expire après sept jours ; le texte reste.

## Notifications
- Conserve Firebase : FIREBASE_CREDENTIALS_JSON sur Koyeb et GOOGLE_SERVICES_JSON dans les secrets GitHub pour l’APK, issus du même projet Firebase.
- Sans Firebase configuré, le service natif existant vérifie /api/app-notifications environ toutes les quinze minutes ; Android peut différer cette vérification. Ce n’est pas du push instantané.
- Le blog avec packs publiés, likes et calendrier films/séries existait déjà et est conservé.

## Vérifications et limites de cette livraison
Tests locaux Python et profils HTTP, application compilée et paiement simulé dans le navigateur. Aucun débit réel ni accès à la base de production. L’APK signé n’a pas été compilé avec ton compte Android, et les notifications n’ont pas été réceptionnées sur un vrai téléphone.
Le logo paysage n’a pas été fourni. La vidéo verticale conserve la scène originale au centre et étend le fond : ce n’est pas un nouveau tournage vertical. Les illustrations statiques sont locales ; les affiches des titres évolutifs restent téléchargées. Bouh utilise des textes contextuels, pas une compréhension IA.
Restent hors de ce premier lot : remplacement global des métadonnées films/séries par IMDb (accès officiel nécessaire), notification personnelle à chaque nouvel épisode avec ciblage d’abonné, isolement de l’historique par profil, téléchargement embarqué de toutes les affiches évolutives, refonte complète des paramètres et du profil.
Les opérateurs demandés sont affichés selon la configuration produit, mais leur disponibilité réelle dépend du compte prestataire et de ses réseaux actifs. Aucune conversion tarifaire locale non validée n’est inventée : Mobile Money en XOF et conversion éventuelle gérée par le prestataire.

## Tester
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
