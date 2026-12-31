# MagiStream — application Android, lot de connexion

## Refaire l’APK
1. Copier les sources du frontend dans le dépôt frontend existant, à sa racine.
2. GitHub → Settings → Secrets and variables → Actions → Variables : VITE_API_URL = adresse Koyeb suivie de /api. Sans valeur, l’adresse déjà présente est conservée : https://legal-marilin-vianney-001f1b1c.koyeb.app/api.
3. Conserver la clé de signature de l’APK installé, dans les secrets GitHub ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD. Ne jamais remplacer la clé par une nouvelle : Android refuserait la mise à jour par-dessus l’app existante.
4. Pour Firebase : GOOGLE_SERVICES_JSON dans les secrets GitHub ; FIREBASE_CREDENTIALS_JSON côté serveur. Aucun secret n’est livré dans ces archives.
5. GitHub → Actions → Construire l’APK Android → Run workflow. Le script manquant app/scripts/prepare-android.py a été ajouté.

## Inclus dans l’application uniquement
Nouveau mage dans la barre d’application et la communauté ; trois variantes d’icône dérivées de ton logo. Communauté tous les deux jours. Bouh intervient selon l’écran, aussi pendant recherche et lecture, sans spoilers. Deux collections animées paysage pour les arrivées et prochaines séries. Intro MP4 verticale 720×1280 embarquée, fond étendu pour conserver les deux personnages ; poster local avant lecture, contrôles natifs masqués. Couleur principale conservée.
Paiement avec choix du pays et opérateur, suivi par référence ; PayPal/crypto manuels et contacts fournis par le serveur. Profils connectés au serveur. Présentation des plans recentrée sur tes avantages ; aucun nouvel avantage suggéré n’est ajouté.
L’administration Android dispose d’un écran broadcast avec image temporaire. Le site n’est pas modifié par ces écrans ; les remplacements partagés passent par la configuration Android.

## Contrôles
bun install --ignore-scripts
bunx tsc -p tsconfig.mobile.json
bun run build:app
bun run test --maxWorkers=2

## Transparence
Ceci est un lot complet de sources pour la connexion, pas la fin de toutes les idées 2027. Paiement vérifié dans le navigateur avec prestataire simulé ; les transactions réelles et notifications nécessitent tes services. Pas d’APK signé vérifié sur téléphone. Logo paysage absent. Bouh n’est pas un assistant IA : ses conseils sont contextuels. Les affiches de catalogue restent dynamiques ; illustrations et décor statiques sont embarqués. Les noms des variantes d’icône sont hérités de l’app, leurs images sont dérivées du mage reçu.
Voir docs/DEPLOIEMENT-2027.md dans le backend pour les réglages et les éléments restant hors de ce lot.
