# Clé de signature de l'APK (secrets GitHub)

L'APK doit être signé avec **toujours la même clé** : sinon Android refuse d'installer une mise à jour par-dessus l'ancienne version.
Ton dépôt est public : la clé ne doit **jamais** y être. Elle vit dans les secrets GitHub.

## 1. Créer la clé (une seule fois, dans Termux)

    pkg install openjdk-17
    keytool -genkeypair -v -keystore magi-release.jks -alias magi -keyalg RSA -keysize 2048 -validity 10000

Choisis un mot de passe solide (le même pour le fichier et pour la clé, c'est plus simple) et note-le.
**Sauvegarde magi-release.jks hors du dépôt** (cloud privé, clé USB). Si tu le perds, plus aucune mise à jour ne pourra s'installer : tout le monde devrait désinstaller puis réinstaller.

## 2. Mettre le fichier dans un secret

    base64 -w0 magi-release.jks

Copie tout le texte affiché.

## 3. Créer 4 secrets

GitHub, ton dépôt, Settings, Secrets and variables, Actions, New repository secret :

| Nom | Valeur |
|---|---|
| ANDROID_KEYSTORE_BASE64 | le texte de l'étape 2 |
| ANDROID_KEYSTORE_PASSWORD | le mot de passe |
| ANDROID_KEY_ALIAS | magi |
| ANDROID_KEY_PASSWORD | le mot de passe de la clé |

## 4. Nettoyer le dépôt

    git rm --cached app/debug.keystore
    git commit -m "Retire l'ancienne clé de signature"

(L'ancienne clé reste dans l'historique : considère-la comme publique et ne t'en sers plus.)

## Une fois, pour tout le monde

Les APK déjà installés étaient signés avec l'ancienne clé de debug : ils ne peuvent pas être mis à jour vers l'APK signé avec la nouvelle.
Il faut **désinstaller l'ancienne MagiStream une fois**, puis installer la nouvelle. Ensuite, les mises à jour passent normalement.

Le workflow affiche l'empreinte (SHA-256) du certificat à chaque construction : elle doit rester identique.
