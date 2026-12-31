from __future__ import annotations

import os
from pathlib import Path
from typing import List

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")


def _csv_to_int_list(raw: str) -> List[int]:
    if not raw:
        return []
    return [int(x.strip()) for x in raw.split(",") if x.strip()]


class _Settings:
    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "")

    # Seul ce compte peut ajouter un titre (utilisé par auth.can_add_anime)
    ADD_ANIME_EMAIL: str = os.getenv("ADD_ANIME_EMAIL", "admin@animecey.app")

    # JWT
    SECRET_KEY: str = os.getenv("SECRET_KEY", "")
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    # Bouton « Télécharger » du site pour TOUS les épisodes (mettre DOWNLOADS_FOR_ALL=false pour revenir au réglage /dl par titre)
    DOWNLOADS_FOR_ALL: bool = os.getenv("DOWNLOADS_FOR_ALL", "true").strip().lower() in ("1", "true", "yes", "on")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
        os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "10080")
    )

    # Telegram Bot
    TELEGRAM_API_ID: int = int(os.getenv("TELEGRAM_API_ID", "37641587"))
    TELEGRAM_API_HASH: str = os.getenv("TELEGRAM_API_HASH", "")
    TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "")
    TELEGRAM_CHANNEL_ID: int = int(os.getenv("TELEGRAM_CHANNEL_ID", "-1003340962000"))
    # access_hash du canal (voir bot/channel_peer.py) : évite CHANNEL_INVALID après un redémarrage
    TELEGRAM_CHANNEL_ACCESS_HASH: str = os.getenv("TELEGRAM_CHANNEL_ACCESS_HASH", "")
    TELEGRAM_ADMIN_IDS: List[int] = _csv_to_int_list(
        os.getenv("TELEGRAM_ADMIN_IDS", "8467461906, 6120299142")
    )

    # Compte Telegram utilisateur (MTProto) : lit les canaux privés dont tu es membre, sans être admin.
    # Génère la valeur avec outils/3-session-mtproto.py (une seule fois). Vide = fonction désactivée.
    # Tolère les erreurs de copier-coller : « TELEGRAM_USER_SESSION=... » collé en entier, guillemets, espaces, retours à la ligne.
    TELEGRAM_USER_SESSION: str = "".join(
        os.getenv("TELEGRAM_USER_SESSION", "").replace("TELEGRAM_USER_SESSION=", "").split()
    ).strip("\"'")

    # Byse.sx
    BYSE_API_KEY: str = os.getenv("BYSE_API_KEY", "")
    BYSE_BASE_URL: str = os.getenv("BYSE_BASE_URL", "https://api.byse.sx/")

    # TMDB
    TMDB_API_KEY: str = os.getenv("TMDB_API_KEY", "")
    TMDB_BASE_URL: str = os.getenv(
        "TMDB_BASE_URL", "https://api.themoviedb.org/3"
    )

    # AniList
    ANILIST_BASE_URL: str = os.getenv(
        "ANILIST_BASE_URL", "https://graphql.anilist.co"
    )

    # Web Push VAPID
    VAPID_PUBLIC_KEY: str = os.getenv("VAPID_PUBLIC_KEY", "BI2pC9_yPeTU11_q-Cw-FNpxt2sXxGaTDHkAfqLhWuWVyweOrAlySohMPN492MlyI-3L41hp8W1w0Lgw3AHcNOI")
    VAPID_PRIVATE_KEY: str = os.getenv("VAPID_PRIVATE_KEY", "")
    VAPID_CLAIMS_EMAIL: str = os.getenv(
        "VAPID_CLAIMS_EMAIL", "admin@jessicanime.vercel.app"
    )

    # Adresse publique du site (liens dans les signalements et les messages aux demandeurs)
    SITE_URL: str = os.getenv("SITE_URL", "https://magi-stream.online").rstrip("/")

    # Cloudflare R2 : stockage des vignettes d'épisodes. Facultatif : sans ces variables, rien ne change.
    R2_ACCESS_KEY_ID: str = os.getenv("R2_ACCESS_KEY_ID", "")
    R2_SECRET_ACCESS_KEY: str = os.getenv("R2_SECRET_ACCESS_KEY", "")
    R2_BUCKET_NAME: str = os.getenv("R2_BUCKET_NAME", "")
    R2_ENDPOINT_URL: str = os.getenv("R2_ENDPOINT_URL", "")  # https://<ID_COMPTE>.r2.cloudflarestorage.com
    R2_PUBLIC_URL: str = os.getenv("R2_PUBLIC_URL", "").rstrip("/")  # ex. https://img.magi-stream.online

    # Lien serveur proposé par défaut aux nouvelles clés de l'API privée (modifiable clé par clé depuis le bot)
    API_PUBLIC_URL: str = os.getenv("API_PUBLIC_URL", "https://yumeflowerbot.cloud.mistral.run").rstrip("/")

    # Envois de fichiers Telegram par l'API privée : maximum par clé et par jour
    API_DELIVER_PER_DAY: int = int(os.getenv("API_DELIVER_PER_DAY", "100"))

    # CORS
    # Le domaine principal est https://www.magi-stream.online (l'apex redirige vers www) :
    # les deux doivent être autorisés, même si la variable CORS_ORIGINS de Koyeb est incomplète.
    CORS_ORIGINS: List[str] = list(dict.fromkeys(
        [
            o.strip().rstrip("/")
            for o in os.getenv(
                "CORS_ORIGINS",
                "http://localhost:5173,https://jessicanime.vercel.app,https://animecey.vercel.app,https://magi-stream.online,https://www.magi-stream.online,https://magi-episode-orbit.lovable.app",
            ).split(",")
            if o.strip()
        ]
        + ["https://magi-stream.online", "https://www.magi-stream.online", "https://localhost"]
    ))

    # TMCooper (AnimeSamaApi) — instance Flask déployée à part (ex. Koyeb)
    TMCOOPER_API_URL: str = os.getenv("TMCOOPER_API_URL", "http://127.0.0.1:5000").rstrip("/")
    TMCOOPER_TIMEOUT: float = float(os.getenv("TMCOOPER_TIMEOUT", "600"))
    TMCOOPER_SYNC_ENABLED: bool = os.getenv("TMCOOPER_SYNC_ENABLED", "true").lower() in ("true", "1", "yes")
    TMCOOPER_SYNC_INTERVAL_MIN: int = max(1, int(os.getenv("TMCOOPER_SYNC_INTERVAL_MIN", "60")))
    # Pause entre deux animés pendant la synchro (évite le blocage Cloudflare côté source)
    TMCOOPER_SYNC_DELAY_SEC: float = float(os.getenv("TMCOOPER_SYNC_DELAY_SEC", "1.5"))

    # Ancien système d'upload Telegram (désactivé par défaut)
    ENABLE_TELEGRAM_BOT: bool = os.getenv("ENABLE_TELEGRAM_BOT", "false").lower() in ("true", "1", "yes")

    # Debug — false by default in production
    DEBUG: bool = os.getenv("DEBUG", "false").lower() in ("true", "1", "yes")

    # Paiements : valeurs privées uniquement dans les variables Koyeb.
    SASPAY_API_KEY: str = os.getenv("SASPAY_API_KEY", "")
    SASPAY_BASE_URL: str = os.getenv("SASPAY_BASE_URL", "https://api.saspay.me/api/v1").rstrip("/")
    MONEYFUSION_API_URL: str = os.getenv("MONEYFUSION_API_URL", "")
    MONEYFUSION_FALLBACK_NETWORKS_JSON: str = os.getenv("MONEYFUSION_FALLBACK_NETWORKS_JSON", "{}")
    PAYPAL_RECEIVER_EMAIL: str = os.getenv("PAYPAL_RECEIVER_EMAIL", "")
    PLAN_PAYMENT_WHATSAPP: str = os.getenv("PLAN_PAYMENT_WHATSAPP", "")
    PLAN_PAYMENT_TELEGRAM: str = os.getenv("PLAN_PAYMENT_TELEGRAM", "")
    PLAN_PAYMENT_EMAIL: str = os.getenv("PLAN_PAYMENT_EMAIL", "")
    PLAN_PAYMENT_RETURN_URL: str = os.getenv("PLAN_PAYMENT_RETURN_URL", "https://www.magi-stream.online/profile")
    PLAN_PAYMENT_WEBHOOK_BASE: str = os.getenv("PLAN_PAYMENT_WEBHOOK_BASE", "https://legal-marilin-vianney-001f1b1c.koyeb.app").rstrip("/")
    PLAN_CRYPTO_ADDRESSES_JSON: str = os.getenv("PLAN_CRYPTO_ADDRESSES_JSON", "{}")

settings = _Settings()
