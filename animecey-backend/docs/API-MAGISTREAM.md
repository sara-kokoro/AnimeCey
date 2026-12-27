# API MagiStream

L'API MagiStream vous donne accès, en lecture seule, au **catalogue MagiStream** : les fiches des animés, films et séries, leurs **saisons**, leurs **épisodes** et les **résumés d'épisodes** et les **liens de lecture**. Une **recherche intelligente** retrouve un titre, un film ou un épisode même mal écrit, et, pour les clés autorisées, l'API **envoie le fichier directement dans Telegram**.

Si vous connaissez l'API de TMDB, le principe est le même : vous interrogez une adresse, vous recevez du JSON. La différence : les données ne sont pas celles d'un site tiers, ce sont **celles de MagiStream** : nos fichiers d'épisodes, nos saisons, nos langues (VF / VOSTFR) et nos fiches.

> L'API est **privée** : il faut une clé, fournie par MagiStream. Elle donne des informations sur le catalogue et le **lien de lecture** d'un épisode, mais **aucun lien de téléchargement**.

---

## 1. Démarrage rapide

Vous avez reçu deux choses :

| Élément | Exemple |
|---|---|
| **Adresse de l'API** (lien serveur + `/api/v1`) | `https://yumeflowerbot.cloud.mistral.run/api/v1` |
| **Clé d'API** | `mgs_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` |

Premier appel, pour vérifier que votre clé fonctionne (`can_deliver` et `extended_search` indiquent ce que votre clé a le droit de faire) :

```bash
curl "https://yumeflowerbot.cloud.mistral.run/api/v1/me" \
  -H "X-API-Key: mgs_VOTRE_CLE"
```

Réponse :

```json
{
  "name": "Jean",
  "prefix": "mgs_AbC123xY",
  "base_url": "https://yumeflowerbot.cloud.mistral.run/api/v1",
  "can_deliver": true,
  "extended_search": true,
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

Toutes les routes renvoient du JSON. Les routes `POST` sont indiquées.

| Route | Description |
|---|---|
| `GET /me` | Informations sur votre clé |
| `GET /genres` | Liste des genres utilisables comme filtre |
| `GET /animes` | Liste et recherche dans le catalogue |
| `GET /animes/{id}` | Fiche complète d'un titre, avec ses saisons |
| `GET /animes/{id}/episodes` | Épisodes d'un titre (avec résumés) |
| `GET /episodes/{id}` | Un épisode précis |
| `GET /episodes/{id}/stream` | **Lien de lecture** d'un épisode |
| `GET /search` | **Recherche intelligente** : titre, film, saison, épisode, langue |
| `POST /files/{id}/deliver` | **Envoyer un fichier trouvé par `/search` dans Telegram** (clés autorisées) |
| `POST /episodes/{id}/deliver` | **Envoyer le fichier d'un épisode du catalogue dans Telegram** (clés autorisées) |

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
curl "https://yumeflowerbot.cloud.mistral.run/api/v1/animes?q=naruto&sort=score&limit=5" \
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

> Si une recherche `q` ne donne **aucun résultat**, MagiStream en est informé et peut ajouter le titre au catalogue.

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
curl "https://yumeflowerbot.cloud.mistral.run/api/v1/animes/16/episodes?season=1&language=VOSTFR" \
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
curl "https://yumeflowerbot.cloud.mistral.run/api/v1/episodes/1042/stream" \
  -H "X-API-Key: mgs_VOTRE_CLE"
```

```json
{
  "episode_id": 1042,
  "url": "https://yumeflowerbot.cloud.mistral.run/api/episodes/1042/video?t=...",
  "type": "mp4",
  "server": "servcey1"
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

### `GET /search` : la recherche intelligente

C'est la route à utiliser pour répondre à une demande d'utilisateur (un bot, une application). Vous lui passez **la phrase telle que l'utilisateur l'a tapée**, et elle se débrouille :

- fautes de frappe, accents, majuscules : `atack on titan`, `demonslayer`, `narcoss`
- toutes les façons d'écrire un épisode : `s3e4`, `3x04`, `saison 3 episode 4`, `S03E04`, `ep 4`
- la langue dans la phrase : `narcos saison 3 episode 4 vf`
- un film avec son année : `Oppenheimer 2023`

| Paramètre | Description | Exemple |
|---|---|---|
| `q` | La demande, **obligatoire** | `q=narcos saison 3 episode 4 vf` |
| `type` | `anime`, `film`, `serie` ou `auto` (défaut). Si vous savez ce que cherche l'utilisateur, dites-le : c'est plus rapide et plus précis | `type=film` |
| `season`, `episode` | Facultatifs : sinon l'API les lit dans `q` | `season=3&episode=4` |
| `language` | `VF`, `VOSTFR`, `VO` ou `MULTI` | `language=VF` |
| `limit` | Nombre maximum de résultats (défaut : 10, maximum : 30) | `limit=5` |

```bash
curl "https://yumeflowerbot.cloud.mistral.run/api/v1/search?q=narcos%20saison%203%20episode%204%20vf&type=serie" \
  -H "X-API-Key: mgs_VOTRE_CLE"
```

**Comment elle cherche :** d'abord dans le **catalogue MagiStream** (lecture en ligne), puis, si votre clé a la recherche étendue (`extended_search: true` dans `/me`), dans une **bibliothèque de fichiers** plus large. Elle s'arrête dès qu'elle a trouvé exactement ce qui est demandé.

Réponse quand le fichier est trouvé :

```json
{
  "query": "narcos saison 3 episode 4 vf",
  "source": "files",
  "exact": true,
  "catalogue": [],
  "episodes": [],
  "files": [
    {
      "id": 812,
      "title": "Narcos",
      "season": 3,
      "episode": 4,
      "episode_end": null,
      "year": null,
      "kind": null,
      "language": "MULTI",
      "languages": ["MULTI"],
      "quality": "1080p",
      "size": 1480000000,
      "file_name": "Narcos.S03E04.MULTi.1080p.BluRay.mkv",
      "score": 96.4,
      "exact": true,
      "language_match": true,
      "note": null,
      "deliverable": true
    }
  ],
  "suggestions": [],
  "available": [],
  "reported": false
}
```

Réponse quand le titre est dans le catalogue (`source: "catalogue"`) : `catalogue` contient les fiches et `episodes` les épisodes correspondants, à lire avec `/episodes/{id}/stream`.

| Champ | Description |
|---|---|
| `source` | `catalogue` (lecture en ligne), `files` (fichier à envoyer) ou `null` (rien d'exact) |
| `exact` | `true` si c'est bien le titre **et** l'épisode demandés |
| `files` | Fichiers trouvés, du meilleur au moins bon. Utilisez `files[].id` avec `POST /files/{id}/deliver` |
| `files[].score` | Note de 0 à 100 : plus c'est haut, plus c'est sûr |
| `files[].language_match` | `false` si la langue demandée n'existe pas et qu'on vous propose une autre langue |
| `files[].note` | Précision éventuelle : `saison complète` (le fichier contient toute la saison) ou `épisode non précisé` |
| `files[].episode_end` | Si le fichier contient plusieurs épisodes d'un coup (ex. S01E01 à E03) |
| `suggestions` | Titres proches, « vous vouliez dire ? » : à proposer à l'utilisateur |
| `available` | Si le titre existe mais pas l'épisode demandé : les saisons/épisodes qui existent |
| `reported` | `true` : rien d'exact n'a été trouvé et **MagiStream en a été informé**, le contenu pourra être ajouté |

**Quand rien d'exact n'est trouvé** (`exact: false`), ne dites pas simplement « introuvable » à votre utilisateur :
- si `available` n'est pas vide : « Cet épisode n'existe pas, mais voici ce qu'on a : saison 3, épisodes 1 à 10 »
- si `suggestions` n'est pas vide : « Vous vouliez dire *Narcos: Mexico* ? »
- sinon : « On n'a pas encore ce titre, la demande est transmise ». C'est vrai : `reported` vaut `true`.

> Chaque demande sans résultat est transmise à MagiStream, qui ajoute régulièrement les titres les plus demandés. Une demande répétée plusieurs fois est prioritaire.

### `POST /files/{id}/deliver` : recevoir un fichier trouvé par `/search`

Fait envoyer par **@AnimeCey_Bot** le fichier dans une conversation Telegram. L'`id` est celui d'un élément de `files` (voir ci-dessus).

**Conditions :**
- Votre clé doit avoir l'**autorisation d'envoi** (`can_deliver: true`) **et** la recherche étendue (`extended_search: true`). À demander à MagiStream.
- Il y a un quota par jour et par clé (100 par défaut).

```bash
curl -X POST "https://yumeflowerbot.cloud.mistral.run/api/v1/files/812/deliver" \
  -H "X-API-Key: mgs_VOTRE_CLE" \
  -H "Content-Type: application/json" \
  -d '{"chat_id": 123456789}'
```

```json
{ "ok": true, "file_id": 812, "chat_id": 123456789, "message_id": 5072 }
```

Le fichier arrive dans Telegram avec une légende propre (titre, saison, épisode, langue).

**Où envoyer (`chat_id`)** : voir la section ci-dessous, c'est la même règle que pour `/episodes/{id}/deliver`.

### `POST /episodes/{id}/deliver` : recevoir le fichier d'un épisode du catalogue

Fait envoyer par **@AnimeCey_Bot** le fichier d'un épisode dans une conversation Telegram.

**Ce n'est pas ouvert à tout le monde :**
- Votre clé doit avoir l'**autorisation d'envoi** (à demander à MagiStream ; `GET /me` indique `"can_deliver": true` quand c'est le cas).
- Seuls les fichiers **hébergés par MagiStream** sont envoyables. Un épisode qui n'a pas de fichier chez MagiStream répond `403`.
- Il y a un quota par jour et par clé (100 par défaut).

```bash
curl -X POST "https://yumeflowerbot.cloud.mistral.run/api/v1/episodes/1042/deliver" \
  -H "X-API-Key: mgs_VOTRE_CLE" \
  -H "Content-Type: application/json" \
  -d '{"chat_id": 123456789}'
```

```json
{ "ok": true, "episode_id": 1042, "chat_id": 123456789, "message_id": 5071 }
```

### Où envoyer un fichier (`chat_id`)

Valable pour `/files/{id}/deliver` et `/episodes/{id}/deliver`. Dans une conversation où **@AnimeCey_Bot peut écrire** :
- **Un utilisateur** : il doit d'abord ouvrir @AnimeCey_Bot et appuyer sur *Démarrer*. Son `chat_id` est son identifiant Telegram.
- **Un groupe ou un canal** : ajoutez @AnimeCey_Bot comme administrateur. Le `chat_id` d'un canal ressemble à `-100...`.

**Et le bot de l'utilisateur ?** Telegram **interdit** à un bot d'écrire à un autre bot : @AnimeCey_Bot ne peut donc pas envoyer un fichier directement à votre bot. La solution : créez un canal privé, ajoutez-y @AnimeCey_Bot **et** votre bot comme administrateurs, puis envoyez les fichiers dans ce canal. Votre bot les reçoit comme publications du canal et peut les récupérer avec sa propre clé. Testez avec un épisode avant de l'automatiser.

Erreurs possibles : `403` (pas d'autorisation, ou fichier non disponible à l'envoi), `404` (fichier introuvable), `422` (le bot ne peut pas écrire dans ce `chat_id`, ou ce fichier ne peut pas être envoyé), `429` (quota ou patience demandée par Telegram), `504` (le fichier n'est pas arrivé à temps : réessayez), `503`/`502` (Telegram indisponible, réessayez).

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
| `502` / `503` / `504` | Serveur de lecture ou Telegram momentanément indisponible : réessayez |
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

BASE = "https://yumeflowerbot.cloud.mistral.run/api/v1"   # à modifier si MagiStream change de serveur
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

### Python : répondre à une demande d'utilisateur (recherche puis envoi)

```python
import requests

BASE = "https://yumeflowerbot.cloud.mistral.run/api/v1"
HEADERS = {"X-API-Key": "mgs_VOTRE_CLE"}


def repondre(demande: str, chat_id: int, type_: str = "auto") -> str:
    r = requests.get(f"{BASE}/search", params={"q": demande, "type": type_}, headers=HEADERS, timeout=30)
    r.raise_for_status()
    res = r.json()

    if res["exact"] and res["files"]:                       # fichier trouvé : on l'envoie
        f = res["files"][0]
        d = requests.post(f"{BASE}/files/{f['id']}/deliver", json={"chat_id": chat_id}, headers=HEADERS, timeout=120)
        if d.ok:
            return f"✅ {f['title']} envoyé"
        return f"Envoi impossible : {d.json().get('detail')}"

    if res["exact"] and res["episodes"]:                    # dans le catalogue : lien de lecture
        s = requests.get(f"{BASE}/episodes/{res['episodes'][0]['id']}/stream", headers=HEADERS, timeout=30)
        return s.json()["url"]

    if res["available"]:                                    # le titre existe, pas cet épisode
        saisons = sorted({a["season"] for a in res["available"] if a["season"] is not None})
        return f"Cet épisode n'existe pas. Saisons disponibles : {saisons}"
    if res["suggestions"]:
        return "Vous vouliez dire : " + " / ".join(res["suggestions"][:3]) + " ?"
    return "Pas encore disponible : votre demande a été transmise 👍"
```

### JavaScript (Node.js)

```js
const BASE = "https://yumeflowerbot.cloud.mistral.run/api/v1"; // à modifier si MagiStream change de serveur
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
- Pour `/search`, **ne mettez pas les réponses en cache trop longtemps** : un titre introuvable aujourd'hui peut être ajouté demain. Passez `type` quand vous le connaissez.
- N'affichez pas le champ `score` à vos utilisateurs : il sert à vous, pour décider (par exemple, proposer un choix quand le meilleur score est bas).
- Surveillez `X-RateLimit-Remaining` et respectez `Retry-After` en cas de `429`.
- Stockez la clé dans une variable d'environnement, jamais dans le code publié.

---

## 9. Conditions d'utilisation

- L'API est réservée aux personnes à qui MagiStream a remis une clé. Ne partagez pas votre clé.
- Les liens de lecture sont réservés à un usage de lecture. Ne les republiez pas, ne les revendez pas et ne les redistribuez pas.
- L'API ne fournit pas de lien de téléchargement. L'envoi d'un fichier dans Telegram (`/deliver`) est un usage restreint : il n'est ouvert qu'aux clés autorisées, pour les contenus que MagiStream a choisi de proposer. Ne republiez pas, ne revendez pas et ne redistribuez pas les fichiers reçus.
- MagiStream peut limiter, modifier ou révoquer une clé à tout moment.

Une question ou un problème ? Contactez MagiStream.
