# Liste des images de l'app MagiStream

Tout se dépose dans **src/mobile/img/**, au nom exact indiqué (minuscules, tirets, extension `.png`).
Elles sont intégrées à l'APK à la construction : aucun appel au serveur.
**Une image absente ne casse rien** : l'app affiche le dessin d'origine à la place.

Conseils : fond **transparent** pour les mascottes, personnage centré avec 5 % de marge, 600 à 700 px de côté suffisent,
et passe chaque fichier dans un compresseur (TinyPNG, oxipng) : visez moins de 150 Ko par mascotte pour garder l'APK léger.

## 1. Maki, le renard : `src/mobile/img/maki/`  (carré, 640 x 640)

| Fichier | Pose | Où il apparaît |
|---|---|---|
| salut.png | patte levée, sourire | écran « Montre ta carte », pose par défaut |
| assis.png | assis, calme | états vides (par défaut) |
| content.png | assis, grand sourire | fiche d'un titre, pages heureuses |
| triste.png | oreilles basses | erreurs, listes vides, session perdue |
| dodo.png | endormi | jour de repos du calendrier, journal vide |
| clin-doeil.png | clin d'œil | présentations |
| telecharge.png | porte le carton de téléchargement | page Hors ligne, anneaux de progression |
| hors-ligne.png | câble débranché | accueil quand le réseau a disparu |
| victoire.png | poing levé, confettis | code activé |
| cle.png | tient une clé ou un ticket | page « J'ai un code » |
| couronne.png | porte une couronne | carte du plan Mage |
| saute.png | en plein bond, de profil, tourné vers la droite. **900 x 510**, plus large que haut | intro |
| reflechit.png | main au menton | réserve (pas encore affichée) |
| cherche.png | tient une loupe | réserve |
| montre.png | pointe du doigt | réserve |
| court.png | en pleine course, 900 x 510 | réserve |

## 2. Bouh, le fantôme : `src/mobile/img/bouh/`  (carré, 640 x 640)

| Fichier | Pose | Où il apparaît |
|---|---|---|
| content.png | sourire | défaut, états vides |
| clin-doeil.png | clin d'œil | présentations |
| triste.png | triste | erreurs (« Là, j'ai rien fait ») |
| dodo.png | endormi | affiche manquante d'un titre |
| coucou.png | passe la tête sur le côté | blagues de Bouh (il apparaît) |
| rit.png | rit aux éclats | blagues de Bouh (la blague est dite) |
| signe.png | signe son nom, plume ou stylo | intro |
| surpris.png | bouche en O | réserve |
| fait-peur.png | bras levés, « Bouh ! » | réserve |
| popcorn.png | mange du popcorn | réserve |
| triche.png | tient des dés ou des cartes | réserve (Surprends-moi) |
| boude.png | bras croisés | réserve (blagues désactivées) |

## 3. Les deux ensemble : `src/mobile/img/duo/`  (900 x 600, fond transparent)

| Fichier | Scène | Où |
|---|---|---|
| bienvenue.png | Maki et Bouh se présentent | première ouverture |
| canape.png | côte à côte devant un écran, popcorn | haut de la page des plans |
| cadeau.png | Maki tient un cadeau, Bouh farceur derrière | page « J'ai un code » |

## 4. Avatars de profil : `src/mobile/img/avatars/`  (carré, 512 x 512, **fond de couleur inclus**)

L'app les recoupe en rond : garde le visage dans le cercle central (80 %).
Les noms correspondent aux clés enregistrées sur le serveur, ne les change pas.

| Fichier | Contenu | Couleur de fond d'origine |
|---|---|---|
| renard.png | Maki, yeux ouverts | rouge sombre #7c1d22 |
| renard-clin.png | Maki, clin d'œil | bleu-vert #1f5c63 |
| renard-casque.png | Maki, casque audio | violet #38315f |
| renard-lunettes.png | Maki, lunettes | or #c99a2e |
| renard-ninja.png | Maki, bandeau de ninja | noir #23262d |
| renard-dodo.png | Maki endormi | bleu nuit #27405f |
| fantome.png | Bouh, sourire | violet #4a2a6b |
| fantome-clin.png | Bouh, clin d'œil | rouille #b8462b |
| fantome-casque.png | Bouh, casque | vert #1d6b52 |
| fantome-lunettes.png | Bouh, lunettes | rose #a33a5e |
| fantome-roi.png | Bouh, couronne | noir #23262d |
| fantome-dodo.png | Bouh endormi | bleu nuit #27405f |
| magi-orange.png | le « M » de MagiStream sur orange | orange |
| magi-nuit.png | le « M » orange sur noir | noir #15161a |
| magi-ivoire.png | le « M » sur ivoire | ivoire #f3ead9 |

Pour ajouter un avatar plus tard : dépose le PNG ici ET ajoute sa clé dans `src/mobile/art/avatars.tsx` (liste AVATARS et AVATAR_GROUPS).

## 5. Page des plans : `src/mobile/img/paywall/`  (affiches 400 x 600, format 2:3)

`affiche-01.png` à `affiche-08.png` : huit affiches de tes animés et films, qui forment le mur incliné derrière le titre.
Sans elles, l'app affiche Maki et Bouh devant la nuit (ou `duo/canape.png` si elle existe).

## 6. Décor : `src/mobile/img/decor/`

| Fichier | Taille | Où |
|---|---|---|
| nuit.png | 1080 x 1200 | en-tête de l'écran Moi et haut de la page des plans (sans affiches) |

## 7. Icônes de l'app à débloquer (plan Pro) : `src/mobile/img/icons/`  (512 x 512, **carré plein, sans transparence**)

| Fichier | Icône |
|---|---|
| maki.png | Maki |
| bouh.png | Bouh |
| nuit.png | « M » sur la nuit étoilée |

Android les recoupe lui-même : garde le sujet dans le carré central (66 %).
Ces trois fichiers servent à la fois à l'écran Moi (aperçu) et à la construction de l'APK (icône du lanceur).
Sans fichier, la section « Icône de l'app » n'apparaît pas.
L'icône d'origine reste `public/icon-512.png`.

## 8. Vidéo d'intro (optionnelle) : `src/mobile/img/intro/intro.mp4`

Quand ta vidéo du renard et du fantôme sera prête : `intro.mp4` (ou `intro.webm`), 1080 x 1920, H.264, 4 à 7 secondes, moins de 3 Mo, **sans le son** (elle est lancée en sourdine).
Elle remplace l'intro dessinée. Toucher l'écran la passe.

## Total à fournir

Indispensables : 12 Maki + 7 Bouh + 3 duos + 15 avatars + 8 affiches + 1 décor + 3 icônes = 49 images.
Réserve (pour la suite) : 4 Maki + 5 Bouh = 9 images.
