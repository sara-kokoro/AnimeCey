# Signature de l'APK : ta clé actuelle (secrets GitHub)

L'APK doit être signé avec **toujours la même clé** : sinon Android refuse d'installer une mise à jour par-dessus l'ancienne version.
Ton dépôt est public : la clé ne doit **jamais** y être. Elle vit dans les secrets GitHub, et **tu gardes celle que tu as déjà**.
Rien à créer, rien à changer.

## Les secrets lus par la construction

GitHub, ton dépôt, Settings, Secrets and variables, Actions :

| Secret | Obligatoire | Contenu |
|---|---|---|
| ANDROID_KEYSTORE_BASE64 | oui | ta clé actuelle (le fichier .keystore ou .jks) encodée en base64 |
| ANDROID_KEYSTORE_PASSWORD | non | son mot de passe (par défaut : `android`, celui de l'ancienne clé de debug) |
| ANDROID_KEY_ALIAS | non | son alias (par défaut : `androiddebugkey`) |
| ANDROID_KEY_PASSWORD | non | le mot de passe de la clé (par défaut : le même que le fichier) |

Si ta clé a un autre mot de passe ou un autre alias, crée les trois derniers secrets avec les bonnes valeurs.

## Vérifier que c'est bien la même clé

Au début de la construction, le journal affiche l'empreinte de la clé et la compare à celle de `public/.well-known/assetlinks.json` :
- « C'est bien l'ancienne signature » : tout est bon, les mises à jour s'installent par-dessus.
- un avertissement « ne correspond pas » : la clé des secrets n'est pas celle de l'APK installé, ou `assetlinks.json` est resté à l'ancienne valeur.

## Si le secret ANDROID_KEYSTORE_BASE64 doit être recréé

Dans Termux, avec ton ancien fichier de clé :

    base64 -w0 debug.keystore

Copie tout le texte affiché dans le secret ANDROID_KEYSTORE_BASE64.
Garde le fichier de clé en lieu sûr hors du dépôt : sans lui, plus aucune mise à jour ne peut s'installer.
