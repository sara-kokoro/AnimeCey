# Application Android MagiStream

Toute l'interface est **dans l'APK** : écrans, images, polices, intro, mascottes et avatars. Le réseau ne sert plus
qu'aux données (fiches, calendrier, journal) et aux vidéos autorisées. L'app s'ouvre donc aussi sans connexion.

Conséquence : pour changer un écran de l'app, il faut refaire un APK. Le site, lui, se met à jour à part.

## Obtenir l'APK
1. Dépose ce projet dans ton dépôt GitHub (le dossier `.github/workflows/` à la racine).
2. GitHub, onglet **Actions**, « Construire l'APK Android », **Run workflow**.
3. Le lien stable reste `https://github.com/<compte>/<dépôt>/releases/download/apk-latest/magi-stream.apk`.

Le serveur est choisi au moment de la construction : `VITE_API_URL` (sinon la valeur par défaut de `src/api/axios.ts`).

## Où se trouve quoi
- `../src/mobile/` : les écrans de l'app. `art/` contient les mascottes (Maki le renard, Bouh le fantôme) et les avatars.
- `../vite.app.config.ts` : construction (`npm run build:app`), sortie dans `www/`.
- `native/` : téléchargements en arrière-plan et notifications (Java), copiés par `scripts/prepare-android.py`.
- La clé de signature n'est **pas** dans le dépôt : elle vient des secrets GitHub (voir SIGNATURE.md), c'est ta clé actuelle.
- Clé de signature, secrets GitHub et icônes à débloquer : voir SIGNATURE.md et src/mobile/img/LISTE-DES-IMAGES.md.
