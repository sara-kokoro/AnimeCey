# MagiStream — frontend complet 3.0

Cette archive contient le frontend complet fourni, avec les améliorations Android 3.0 et la vidéo Kling embarquée. Ce n’est pas un correctif partiel, ni un APK.

## Copier dans ton projet
1. Sauvegarde ton dossier animecey-frontend actuel.
2. Décompresse le ZIP : il contient un dossier animecey-frontend.
3. Copie son contenu dans /sdcard/MagiStream/animecey-frontend, en autorisant le remplacement des fichiers. Ne crée pas un deuxième dossier animecey-frontend à l’intérieur.
4. Garde tes fichiers .env existants, tes clés de signature et le dossier .git de ton projet. Ne touche pas aux dossiers backend.
5. Utilise ton workflow GitHub build-apk.yml habituel pour créer l’APK.

Le ZIP conserve les sources du site et les services Android existants. Les modifications de présentation sont isolées dans src/mobile et vite.app.config.ts.

Sont exclus : dépendances node_modules, sorties de compilation (notamment app/www), historique Git et fichiers .env privés. Les dépendances et app/www seront recréés lors de la compilation. Le fichier .env.example n’est qu’un exemple : ne le substitue pas à tes réglages réels.

La vidéo est dans src/mobile/img/kling_20261229_VIDEO_Create_a_h_5703_0.mp4. Elle est affichée entièrement, en sourdine, et peut être passée par un toucher. Les mascottes actuelles sont conservées.

Les quotas sont contrôlés localement par l’interface ; une garantie entre appareils nécessite ton backend. Le clic publicitaire ne certifie pas le visionnage auprès de la régie. Les services Android restent en file de téléchargement. L’APK signé doit être vérifié sur ton téléphone.
