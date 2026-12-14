# API MagiStream

L'API MagiStream vous donne accès, en lecture seule, au **catalogue MagiStream** : les fiches des animés, films et séries, leurs **saisons**, leurs **épisodes** et les **résumés d'épisodes** et les **liens de lecture** (et, pour les clés autorisées, l'envoi de certains fichiers dans Telegram).

Si vous connaissez l'API de TMDB, le principe est le même : vous interrogez une adresse, vous recevez du JSON. La différence : les données ne sont pas celles d'un site tiers, ce sont **celles de MagiStream** : nos fichiers d'épisodes, nos saisons, nos langues (VF / VOSTFR) et nos fiches.

> L'API est **privée** : il faut une clé, fournie par MagiStream. Elle donne des informations sur le catalogue et le **lien de lecture** d'un épisode, mais **aucun lien de téléchargement**.

---

## 1. Démarrage rapide

Vous avez reçu deux choses :

| Élément | Exemple |
|---|---|
| **Adresse de l'API** (lien serveur + `/api/v1`) | `https://yumeflowerbot.apps.mistral.run/api/v1` |
| **Clé d'API** | `mgs_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` |

Premier appel, pour vérifier que votre clé fonctionne :

```bash
curl "https://yumeflowerbot.apps.mistral.run/api/v1/me" \
  -H "X-API-Key: mgs_VOTRE_CLE"
```

Réponse :

```json
{
  "name": "Jean",
  "prefix": "mgs_AbC123xY",
  "base_url": "https://yumeflowerbot.apps.mistral.run/api/v1",
  "rate_limit_per_min": 60,
  "expires_at": null
}
```

> **Le lien serveur peut changer.** Si MagiStream déménage son serveur, votre clé reste valable : on vous communique simplement la nouvelle adresse. Gardez l'adresse dans un seul endroit de votre code (une variable) pour la modifier facilement. L'adresse à jour est toujours dans le champ `base_url` de `/me`.

---

## 2. Authentification

Envoyez votre clé dans l'en-tête **`X-API-Key`** à chaque requête :

```
X-API-Key: mgs_VOTRE_CLE
```

L'en-tête `Authorization: Bearer mgs_VOTRE_CLE` est aussi accepté.

- Gardez la clé **secrète** : ne la mettez pas dans un site ou une application publique (n'importe qui pourrait la lire). Appelez l'API depuis votre serveur.
- Si votre clé est perdue ou compromise, demandez-en une nouvelle à MagiStream : l'ancienne est révoquée.

---

## 3. Limite de requêtes

Chaque clé a une limite de requêtes **par minute** (60 par défaut). Chaque réponse indique où vous en êtes :

| En-tête | Signification |
|---|---|
| `X-RateLimit-Limit` | Votre limite par minute |
| `X-RateLimit-Remaining` | Requêtes restantes dans la minute en cours |

Si vous dépassez la limite, l'API répond **`429`** avec un en-tête `Retry-After` (en secondes) : attendez ce délai avant de réessayer.

---

## 4. Les routes

Toutes les routes sont en **GET** et renvoient du JSON.

| Route | Description |
|---|---|
| `GET /me` | Informations sur votre clé |
| `GET /genres` | Liste des genres utilisables comme filtre |
| `GET /animes` | Liste et recherche dans le catalogue |
| `GET /animes/{id}` | Fiche complète d'un titre, avec ses saisons |
| `GET /animes/{id}/episodes` | Épisodes d'un titre (avec résumés) |
| `GET /episodes/{id}` | Un épisode précis |
| `GET /episodes/{id}/stream` | **Lien de lecture** d'un épisode |
| `POST /episodes/{id}/deliver` | **Envoyer le fichier dans Telegram** (clés autorisées uniquement) |

### `GET /animes` : liste et recherche

| Paramètre | Description | Exemple |
|---|---|---|
| `q` | Recherche dans le titre (français ou japonais) | `q=naruto` |
| `category` | `anime` (animation) ou `live` (films et séries avec acteurs) | `category=anime` |
| `type` | `serie` ou `film` | `type=film` |
| `status` | `ongoing` (en cours), `completed` (terminé), `upcoming` (à venir) | `status=ongoing` |
| `genre` | Un genre de la liste `/genres` | `genre=action` |
| `year` | Année de sortie | `year=2024` |
| `sort` | `recent` (défaut), `score`, `year`, `title` | `sort=score` |
| `page` | Numéro de page (défaut : 1) | `page=2` |
| `limit` | Résultats par page (défaut : 20, maximum : 50) | `limit=10` |

```bash
curl "https://yumeflowerbot.apps.mistral.run/api/v1/animes?q=naruto&sort=score&limit=5" \
  -H "X-API-Key: mgs_VOTRE_CLE"
```

Réponse (raccourcie) :

```json
{
  "data": [
    {
      "id": 16,
      "title": "Naruto",
      "title_jp": "ナルト",
      "type": "serie",
      "status": "completed",
      "synopsis": "Résumé du titre...",
      "poster_url": "https://.../poster.jpg",
      "banner_url": "https://.../banner.jpg",
      "logo_url": null,
      "genres": ["Action", "Aventure"],
      "score": 8.4,
      "year": 2002,
      "category": "anime",
      "languages_available": ["VF", "VOSTFR"],
      "seasons_count": 5,
      "episodes_count": 220
    }
  ],
  "page": 1,
  "limit": 5,
  "total": 1,
  "has_more": false
}
```

Pour lire la suite des résultats, augmentez `page` tant que `has_more` vaut `true`.

### `GET /animes/{id}` : la fiche

Renvoie les mêmes champs que ci-dessus, plus la liste détaillée des **saisons** (`name` est le nom affiché sur MagiStream : saga, saison ou film, par ex. « East Blue ») :

```json
{
  "id": 16,
  "title": "Naruto",
  "synopsis": "Résumé du titre...",
  "languages_available": ["VF", "VOSTFR"],
  "seasons_count": 2,
  "episodes_count": 40,
  "seasons": [
    { "season_number": 1, "name": "East Blue", "episodes_count": 20, "languages": ["VF", "VOSTFR"] },
    { "season_number": 2, "name": "Saison 2", "episodes_count": 20, "languages": ["VOSTFR"] }
  ]
}
```

### `GET /animes/{id}/episodes` : les épisodes et leurs résumés

| Paramètre | Description | Exemple |
|---|---|---|
| `season` | Numéro de saison | `season=1` |
| `language` | `VF` ou `VOSTFR` | `language=VOSTFR` |
| `page` | Numéro de page (défaut : 1) | `page=2` |
| `limit` | Résultats par page (défaut : 50, maximum : 200) | `limit=100` |

Les épisodes sont triés par saison, puis par numéro d'épisode.

```bash
curl "https://yumeflowerbot.apps.mistral.run/api/v1/animes/16/episodes?season=1&language=VOSTFR" \
  -H "X-API-Key: mgs_VOTRE_CLE"
```

```json
{
  "data": [
    {
      "id": 1042,
      "anime_id": 16,
      "season_number": 1,
      "episode_number": 1,
      "language": "VOSTFR",
      "title": "Titre de l'épisode",
      "overview": "Résumé de l'épisode...",
      "thumbnail_url": "https://.../vignette.jpg",
      "duration": 1440,
      "air_date": "2002-10-03T00:00:00Z",
      "likes_count": 12,
      "comments_count": 3,
      "stream_available": true,
      "created_at": "2026-01-15T10:30:00Z"
    }
  ],
  "page": 1,
  "limit": 50,
  "total": 20,
  "has_more": false
}
```

### `GET /episodes/{id}` : un épisode

Renvoie un seul objet épisode, au même format que dans la liste ci-dessus.

### `GET /episodes/{id}/stream` : le lien de lecture

Renvoie l'adresse à donner à votre lecteur vidéo.

| Paramètre | Description |
|---|---|
| `server` | Facultatif. Forcer un serveur de lecture : `tmcooper`, `servcey1` ou `servcey2`. Sans lui, MagiStream choisit le meilleur disponible. |

```bash
curl "https://yumeflowerbot.apps.mistral.run/api/v1/episodes/1042/stream" \
  -H "X-API-Key: mgs_VOTRE_CLE"
```

```json
{
  "episode_id": 1042,
  "url": "https://.../master.m3u8",
  "type": "m3u8",
  "server": "tmcooper"
}
```

| Champ | Description |
|---|---|
| `url` | Adresse à lire |
| `type` | `mp4` (fichier vidéo), `m3u8` (flux HLS) ou `embed` (page de lecteur à afficher dans une `<iframe>`) |
| `server` | Serveur qui fournit ce lien |

**Important :**
- **Les liens expirent** (de quelques dizaines de minutes à quelques heures selon le serveur). Demandez le lien **au moment où l'utilisateur appuie sur lecture** ; ne le stockez jamais.
- Si `stream_available` vaut `false` sur l'épisode, ou si aucune source n'existe, la route répond `404`.
- Pour `mp4`, la vidéo est servie par le serveur MagiStream lié à votre clé. Si MagiStream change de serveur, vos liens suivent automatiquement.
- Les lecteurs vidéo des navigateurs lisent `mp4` directement avec `<video src="...">`. Pour `m3u8`, utilisez un lecteur compatible HLS (par exemple hls.js). Pour `embed`, affichez l'adresse dans une `<iframe>`.

### `POST /episodes/{id}/deliver` : recevoir le fichier dans Telegram

Fait envoyer par **@AnimeCey_Bot** le fichier d'un épisode dans une conversation Telegram.

**Ce n'est pas ouvert à tout le monde :**
- Votre clé doit avoir l'**autorisation d'envoi** (à demander à MagiStream ; `GET /me` indique `"can_deliver": true` quand c'est le cas).
- Seuls les fichiers **hébergés par MagiStream** sont envoyables. Un épisode qui n'a pas de fichier chez MagiStream répond `403`.
- Il y a un quota par jour et par clé (100 par défaut).

```bash
curl -X POST "https://yumeflowerbot.apps.mistral.run/api/v1/episodes/1042/deliver" \
  -H "X-API-Key: mgs_VOTRE_CLE" \
  -H "Content-Type: application/json" \
  -d '{"chat_id": 123456789}'
```

```json
{ "ok": true, "episode_id": 1042, "chat_id": 123456789, "message_id": 5071 }
```

**Où envoyer (`chat_id`) :** dans une conversation où **@AnimeCey_Bot peut écrire** :
- **Un utilisateur** : il doit d'abord ouvrir @AnimeCey_Bot et appuyer sur *Démarrer*. Son `chat_id` est son identifiant Telegram.
- **Un groupe ou un canal** : ajoutez @AnimeCey_Bot comme administrateur. Le `chat_id` d'un canal ressemble à `-100...`.

**Et le bot de l'utilisateur ?** Telegram **interdit** à un bot d'écrire à un autre bot : @AnimeCey_Bot ne peut donc pas envoyer un fichier directement à votre bot. La solution : créez un canal privé, ajoutez-y @AnimeCey_Bot **et** votre bot comme administrateurs, puis envoyez les fichiers dans ce canal. Votre bot les reçoit comme publications du canal et peut les récupérer avec sa propre clé. Testez avec un épisode avant de l'automatiser.

Erreurs possibles : `403` (pas d'autorisation, ou pas de fichier hébergé par MagiStream), `422` (le bot ne peut pas écrire dans ce `chat_id`), `429` (quota ou patience demandée par Telegram), `503`/`502` (Telegram indisponible, réessayez).

---

## 5. Les champs

### Titre (fiche d'animé, film ou série)

| Champ | Description |
|---|---|
| `id` | Identifiant MagiStream du titre |
| `title` / `title_jp` | Titre et titre japonais (peut être `null`) |
| `type` | `serie` ou `film` |
| `status` | `ongoing`, `completed` ou `upcoming` |
| `category` | `anime` ou `live` |
| `synopsis` | Résumé du titre (peut être `null`) |
| `poster_url`, `banner_url`, `logo_url`, `posters` | Images : affiche, bannière, logo, affiches supplémentaires |
| `genres` | Liste de genres |
| `score` | Note du titre |
| `year` | Année de sortie |
| `trailer_url` | Bande-annonce (peut être `null`) |
| `languages_available` | Langues disponibles : `VF`, `VOSTFR` |
| `seasons_count`, `episodes_count` | Nombre de saisons et d'épisodes |

### Épisode

| Champ | Description |
|---|---|
| `id` | Identifiant MagiStream de l'épisode |
| `anime_id` | Titre auquel l'épisode appartient |
| `season_number`, `episode_number` | Saison et numéro |
| `language` | `VF` ou `VOSTFR` |
| `title` | Titre de l'épisode (peut être `null`) |
| `overview` | **Résumé de l'épisode** (peut être `null` si pas encore renseigné) |
| `thumbnail_url` | Vignette |
| `duration` | Durée (peut être `null`) |
| `air_date` | Date de diffusion (peut être `null`) |
| `likes_count`, `comments_count` | Mentions « j'aime » et commentaires sur MagiStream |
| `stream_available` | `true` si l'épisode a un lien de lecture (voir `/episodes/{id}/stream`) |

> Un champ à `null` signifie « information non disponible pour le moment », pas une erreur.

---

## 6. Erreurs

| Code | Signification |
|---|---|
| `200` | Tout va bien |
| `401` | Clé manquante, invalide, révoquée ou expirée |
| `403` | Clé sans l'autorisation demandée, ou fichier non disponible à l'envoi |
| `404` | Titre, épisode ou lien de lecture introuvable |
| `422` | Paramètre invalide (ex. `limit=500`, `language=EN`) |
| `502` / `503` | Serveur de lecture ou Telegram momentanément indisponible : réessayez |
| `429` | Trop de requêtes : voir `Retry-After` |

Les erreurs ont ce format :

```json
{ "detail": "Clé d'API invalide ou révoquée" }
```

---

## 7. Exemples de code

### Python

```python
import requests

BASE = "https://yumeflowerbot.apps.mistral.run/api/v1"   # à modifier si MagiStream change de serveur
HEADERS = {"X-API-Key": "mgs_VOTRE_CLE"}

# Chercher un titre
r = requests.get(f"{BASE}/animes", params={"q": "naruto", "limit": 5}, headers=HEADERS, timeout=30)
r.raise_for_status()
titre = r.json()["data"][0]

# Lire les épisodes de la saison 1 en VOSTFR, avec leurs résumés
r = requests.get(
    f"{BASE}/animes/{titre['id']}/episodes",
    params={"season": 1, "language": "VOSTFR"},
    headers=HEADERS,
    timeout=30,
)
episodes = r.json()["data"]
for ep in episodes:
    print(ep["episode_number"], ep["title"], "-", ep["overview"])

# Le lien de lecture se demande au moment de lire (il expire)
r = requests.get(f"{BASE}/episodes/{episodes[0]['id']}/stream", headers=HEADERS, timeout=30)
r.raise_for_status()
print(r.json()["url"], r.json()["type"])
```

### JavaScript (Node.js)

```js
const BASE = "https://yumeflowerbot.apps.mistral.run/api/v1"; // à modifier si MagiStream change de serveur
const headers = { "X-API-Key": process.env.MAGISTREAM_KEY };

const res = await fetch(`${BASE}/animes?q=naruto&limit=5`, { headers });
if (!res.ok) throw new Error(`Erreur ${res.status}`);
const { data } = await res.json();
console.log(data[0].title);
```

---

## 8. Bonnes pratiques

- **Ne bombardez pas l'API** : mettez les réponses en cache chez vous (les fiches changent rarement).
- Utilisez `limit` et `page` plutôt que de tout demander d'un coup.
- Surveillez `X-RateLimit-Remaining` et respectez `Retry-After` en cas de `429`.
- Stockez la clé dans une variable d'environnement, jamais dans le code publié.

---

## 9. Conditions d'utilisation

- L'API est réservée aux personnes à qui MagiStream a remis une clé. Ne partagez pas votre clé.
- Les liens de lecture sont réservés à un usage de lecture. Ne les republiez pas, ne les revendez pas et ne les redistribuez pas.
- L'API ne fournit pas de lien de téléchargement. L'envoi d'un fichier dans Telegram (`/deliver`) est un usage restreint : il n'est ouvert qu'aux clés autorisées, pour les contenus que MagiStream a choisi de proposer. Ne republiez pas, ne revendez pas et ne redistribuez pas les fichiers reçus.
- MagiStream peut limiter, modifier ou révoquer une clé à tout moment.

Une question ou un problème ? Contactez MagiStream.
