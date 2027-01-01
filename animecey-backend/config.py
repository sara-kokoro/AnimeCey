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
    DATABASE_URL: str = os.getenv("DATABASE_URL", "postgresql+asyncpg://neondb_owner:npg_PA2ZHWcl7SUe@ep-sweet-water-anqfx5fa.c-6.us-east-1.aws.neon.tech/neondb?ssl=require")

    # JWT
    SECRET_KEY: str = os.getenv(
        "SECRET_KEY",
        "IHUbWjz5614iPbdrHVbCnnO8mbSJzgOrwBJ4FjbgZYQm0UizUmi8OKvbExVxW3n5zi61U8Dc8b3FJhhq+PKwfQ==",
    )
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    # Bouton « Télécharger » du site pour TOUS les épisodes (mettre DOWNLOADS_FOR_ALL=false pour revenir au réglage /dl par titre)
    DOWNLOADS_FOR_ALL: bool = os.getenv("DOWNLOADS_FOR_ALL", "true").strip().lower() in ("1", "true", "yes", "on")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
        os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "10080")
    )

    # Telegram Bot
    TELEGRAM_API_ID: int = int(os.getenv("TELEGRAM_API_ID", "37641587"))
    TELEGRAM_API_HASH: str = os.getenv("TELEGRAM_API_HASH", "9bce1167e828939f39452795e56202a9")
    TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "8732815098:AAGwppoI115Z7Y7p5McnW2BN-LanwJpvsOY")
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
    BYSE_API_KEY: str = os.getenv("BYSE_API_KEY", "109610faqw0934hma3ggqz")
    BYSE_BASE_URL: str = os.getenv("BYSE_BASE_URL", "https://api.byse.sx/")

    # TMDB
    TMDB_API_KEY: str = os.getenv("TMDB_API_KEY", "f2bed62b5977bce26540055276d0046c")
    TMDB_BASE_URL: str = os.getenv(
        "TMDB_BASE_URL", "https://api.themoviedb.org/3"
    )

    # AniList
    ANILIST_BASE_URL: str = os.getenv(
        "ANILIST_BASE_URL", "https://graphql.anilist.co"
    )

    # Web Push VAPID
    VAPID_PUBLIC_KEY: str = os.getenv("VAPID_PUBLIC_KEY", "BI2pC9_yPeTU11_q-Cw-FNpxt2sXxGaTDHkAfqLhWuWVyweOrAlySohMPN492MlyI-3L41hp8W1w0Lgw3AHcNOI")
    VAPID_PRIVATE_KEY: str = os.getenv("VAPID_PRIVATE_KEY", "5snml5V9vp7jJNCC7oUivHz4mnA3G2PFphwla4LmEsw")
    VAPID_CLAIMS_EMAIL: str = os.getenv(
        "VAPID_CLAIMS_EMAIL", "admin@jessicanime.vercel.app"
    )

    # Adresse publique du site (liens dans les signalements et les messages aux demandeurs)
    SITE_URL: str = os.getenv("SITE_URL", "https://magi-stream.online").rstrip("/")

    # Plans payants de l'App (Pro / Mage). Tout est facultatif : sans ces variables, la commande est quand même
    # enregistrée et l'admin la valide dans le bot (/planvalider).
    #   PLAN_PAY_URL_TEMPLATE : page de paiement Mobile Money, avec {ref} {amount} {currency} {phone} {plan} {months} {email}
    #   PLAN_WEBHOOK_SECRET   : secret que ton service de paiement envoie à POST /api/plans/webhook
    #   PAYPAL_ME             : ton nom PayPal.me (paypal.me/magistream -> « magistream »)
    PLAN_PAY_URL_TEMPLATE: str = os.getenv("PLAN_PAY_URL_TEMPLATE", "").strip()
    PLAN_WEBHOOK_SECRET: str = os.getenv("PLAN_WEBHOOK_SECRET", "").strip()
    PAYPAL_ME: str = os.getenv("PAYPAL_ME", "").strip().strip("/")
    # Paiements automatiques Mobile Money : SasPay (SoftPay) d'abord, MoneyFusion si le réseau est indisponible.
    # Adresse de l'API SasPay : https://api.saspay.me/api/v1 (test : https://sandbox-api.saspay.me/api/v1)
    SASPAY_API_URL: str = (os.getenv("SASPAY_API_URL", "").strip() or "https://api.saspay.me/api/v1").rstrip("/")
    SASPAY_WEBHOOK_SECRET: str = os.getenv("SASPAY_WEBHOOK_SECRET", "").strip()  # « whsec_… » (tableau de bord SasPay)
    # JSON : FCFA pour 1 unité de la monnaie locale, ex. {"GHS":55,"NGN":0.4,"KES":4.4}. Sans taux, ce pays passe en manuel.
    PAY_RATES: str = os.getenv("PAY_RATES", "").strip()
    # JSON : corrige un code réseau SasPay, ex. {"TG:mixx":"mixx_tg"} (par défaut : réseau_pays, ex. mtn_bj)
    SASPAY_NETWORK_MAP: str = os.getenv("SASPAY_NETWORK_MAP", "").strip()
    # Madagascar : transfert international vers un numéro congolais, activé à la main
    MG_PAY_NUMBER: str = os.getenv("MG_PAY_NUMBER", "").strip()
    MG_PAY_NAME: str = os.getenv("MG_PAY_NAME", "").strip()
    MG_PAY_NETWORK: str = os.getenv("MG_PAY_NETWORK", "").strip()
    SASPAY_API_KEY: str = os.getenv("SASPAY_API_KEY", "").strip()
    MONEYFUSION_API_URL: str = os.getenv("MONEYFUSION_API_URL", "").strip()  # l'URL « API » de ton espace MoneyFusion
    MONEYFUSION_COUNTRIES: str = os.getenv("MONEYFUSION_COUNTRIES", "CI,SN,BJ,TG,BF,ML,NE,GN,TD")
    PUBLIC_BASE_URL: str = os.getenv("PUBLIC_BASE_URL", "").strip().rstrip("/")  # adresse publique de ce serveur (webhooks)
    # Paiements manuels (PayPal, crypto) : où l'utilisateur t'écrit avec sa capture d'écran
    PAYPAL_EMAIL: str = os.getenv("PAYPAL_EMAIL", "").strip()
    PAY_CONTACT_TELEGRAM: str = os.getenv("PAY_CONTACT_TELEGRAM", "https://t.me/zgatez").strip()
    PAY_CONTACT_WHATSAPP: str = os.getenv("PAY_CONTACT_WHATSAPP", "").strip()
    PAY_CONTACT_EMAIL: str = os.getenv("PAY_CONTACT_EMAIL", "").strip()
    # Films et séries : métadonnées IMDb via OMDb (omdbapi.com). Sans clé, TMDB reste la source.
    OMDB_API_KEY: str = os.getenv("OMDB_API_KEY", "").strip()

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


settings = _Settings()
