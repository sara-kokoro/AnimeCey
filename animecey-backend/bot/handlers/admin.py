"""Admin commands: /start, /help, /status, /cancel, /list, /ep."""

from __future__ import annotations

import asyncio
import logging

from pyrogram import Client, filters
from pyrogram.types import Message
from sqlalchemy import func, select

from config import settings
from database import async_session
from models import Anime, BotSession, Episode, Folder, FolderType, User

logger = logging.getLogger(__name__)


def is_admin(user_id: int) -> bool:
    return user_id in settings.TELEGRAM_ADMIN_IDS


HELP_TEXT = (
    "Bienvenue sur le bot Magi-Stream 👋\n"
    "\n"
    "📤 AJOUTER UN ÉPISODE\n"
    "Envoie ou transfère la vidéo avec une légende. Elle peut être libre, elle doit contenir :\n"
    "• le titre de l'animé\n"
    "• la langue : VF ou VOSTFR (Multi = VOSTFR)\n"
    "• le numéro de l'épisode\n"
    "• la saison, la saga, le film ou l'OAV (sans rien : Saison 1). Une partie se note juste après la saison : "
    "« Saison 2 Partie 1 », « S02 Part 1 », « S2 P1 », « S02P1E05 » (Cour aussi, après une saison)\n"
    "\n"
    "Exemples :\n"
    "Naruto S01E05 VF\n"
    "Black Clover Saison 2 Épisode 12 VOSTFR\n"
    "One Piece Saga 1 (East Blue) — Épisode 6 [VF]\n"
    "Demon Slayer Film 1 VF\n"
    "\n"
    "Films : écris Film (ex. Jujutsu Kaisen Film 0 VOSTFR) ; « Titre 0 » est aussi compris comme film 0.\n"
    "MP4 : copié tel quel. MKV et FLV : convertis en MP4, un à la fois (patiente).\n"
    "Si Telegram demande d'attendre (flood), le bot attend tout seul et continue.\n"
    "Les sous-titres VOSTFR doivent être incrustés dans la vidéo.\n"
    "\n"
    "♻️ DOUBLONS\n"
    "Si l'épisode existe déjà, le bot répond « Déjà existant » et ne change rien.\n"
    "Pour le remplacer, ajoute le mot REMPLACER dans la légende.\n"
    "\n"
    "🎯 /anime <n° ou titre> [langue] [emplacement]\n"
    "Fixe l'animé pendant 3 h, quand la légende n'a pas le même titre que sur le site "
    "(ex. « Kage no Jitsuryokusha » pour « The Eminence in Shadow »).\n"
    "La langue et l'emplacement sont facultatifs, dans n'importe quel ordre :\n"
    "• /anime 16 → langue et emplacement lus dans la légende\n"
    "• /anime 16 VF → tout est rangé en VF, même si la légende dit VOSTFR ou rien\n"
    "• /anime 16 S01 → rangé en Saison 1, la langue est lue dans la légende\n"
    "• /anime 16 VF S01 → VF et Saison 1 forcés\n"
    "• /anime 16 VOSTFR Saga 2 / Film 1 / OAV → pareil pour les sagas, films et OAV\n"
    "Pour changer seulement les options en gardant l'animé : /anime VF S02. "
    "/anime tout seul affiche l'état actuel. Un nouveau /anime remet les options à zéro.\n"
    "\n"
    "➕ /ajouter <titre>\n"
    "Ajoute un animé absent du catalogue (ex. /ajouter Punchline) : tu choisis la bonne fiche TMDB, "
    "le bot crée l'animé et ses saisons. Ensuite tu envoies les épisodes.\n"
    "Si TMDB n'a pas la fiche (ex. une saison 2 récente), le bouton « Chercher sur AniList » sous les résultats "
    "relance la recherche sur AniList ; /ajouter al <titre> cherche directement là-bas, "
    "/ajouter al:<n° AniList> ajoute une fiche précise. TMDB reste utilisé en premier. "
    "Une fiche AniList a son synopsis en anglais.\n"
    "\n"
    "📅 CALENDRIER DES SORTIES (lu sur AniList, affiché VOSTFR sur le site)\n"
    "• /vf : liste les animés de la semaine avec leur n° AniList et leur heure VF\n"
    "• /vf <n° AniList> <HH:MM> : fixe l'heure de la VF (ex. /vf 154587 18:30, heure UTC = Lomé). "
    "Les jours sont ceux de la VO ; la sortie apparaît aussi en VF sur le calendrier\n"
    "• /vf <n° AniList> off : retire la VF de cet animé\n"
    "• /calsync : relit AniList tout de suite · /check : sorties des dernières 24 h et si l'épisode est déjà publié, /check <n° animé> pour un seul animé\n"
    "\n"
    "🎬 Films et séries avec de vrais acteurs (Deadpool, The Boys, Squid Game...)\n"
    "• /add <titre> : cherche sur TMDB (le live-action en premier) et te laisse choisir. TMDB sait si c'est "
    "un film ou une série ; la fiche est créée avec l'affiche, le synopsis, la note, la bande-annonce et les saisons. "
    "(/add tv:ID ou /add movie:ID pour une fiche précise.)\n"
    "• /movie <n°> [VF|VOSTFR] : comme /anime, pour envoyer les fichiers. Un film : envoie la vidéo, "
    "elle est rangée toute seule (une vidéo par langue, la légende peut être vide). Une série : légendes "
    "« The Boys S01E03 VF » comme pour les animés (S01, Part 2, etc. marchent pareil).\n"
    "• Les animés d'animation restent avec /ajouter. /supprimer, /delsaison et /alias marchent pour tout.\n"
    "\n"
    "🔎 /alias <n°> [nom1 | nom2]\n"
    "Autres noms d'un animé pour la recherche du site (ex. « Shingeki no Kyojin » pour "
    "« Attack des Titans »). Sans nom : liste. « /alias 16 - SNK » retire un nom, "
    "« /alias 16 auto » relance la récupération automatique (les noms sont déjà cherchés "
    "tout seuls à l'ajout d'un animé).\n"
    "\n"
    "✂️ /delsaison <n°> <saison>\n"
    "Supprime UNE seule saison d'un animé, sans toucher aux autres. Exemples : "
    "« /delsaison 16 S02 » supprime « Saison 2 » mais garde « Saison 2 Partie 1 » ; "
    "« /delsaison 16 S02 P1 » supprime la partie 1 ; marche aussi avec Saga 2, Film 1, OAV. "
    "Sans n°, l'animé fixé avec /anime est utilisé. Confirmation par boutons avant de supprimer.\n"
    "\n"
    "🗑 /supprimer <n°>\n"
    "Supprime un animé (saisons, épisodes, likes, commentaires). Le bot résume ce qui va disparaître, "
    "puis tu choisis avec les boutons : avec les fichiers du canal, site seulement, ou annuler.\n"
    "\n"
    "🖼 /fiche <n°> [recherche]\n"
    "Choisis la bonne fiche TMDB (affiche, synopsis, genres…). "
    "Ex. /fiche 16 Kimetsu no Yaiba\n"
    "\n"
    "🎞 /vignettes <n°> [verif] [force]\n"
    "Remplit les titres des épisodes depuis TMDB, saisons ET sagas (One Piece : les sagas sont alignées sur les saisons TMDB "
    "par numéro d'épisode). « verif » montre la correspondance sans rien écrire. Fais /fiche avant si la fiche est fausse.\n"
    "\n"
    "🖼 AFFICHES, LOGOS ET BACKDROPS\n"
    "• /poster <n°> : liste les affiches. Avec une image (légende « /poster 16 », ou en réponse à l'image, ou un lien https) : "
    "ajoute une 2e, 3e affiche. /delposter <n°> <rang> en retire une.\n"
    "• /setposter <n°> : remplace l'affiche principale (image, lien https, ou « tmdb » ; « garder » conserve l'ancienne en supplément).\n"
    "• /setlogo <n°> : remplace le logo (envoie l'image EN FICHIER pour garder la transparence ; « tmdb » ou « aucun » aussi).\n"
    "• /setbackdrop <n°> : remplace le backdrop (celui qui sert de vignette aux épisodes).\n"
    "• /logos <n°> relit le logo TMDB d'un titre ; /logos all les relit tous (les anciens titres se mettent aussi à jour "
    "tout seuls à leur première ouverture sur le site).\n"
    "\n"
    "🔔 /sorties — ALERTES DE SORTIES TMDB (films et séries)\n"
    "Le bot relève TMDB tous les 3 jours (peu d'appels), enregistre les sorties à venir en base, et prévient les admins "
    "LE JOUR de la sortie (ex. Batman le 1er décembre → alerte le 1er décembre).\n"
    "• /sorties : les prochaines sorties · /sorties 30 : sur 30 jours · /sorties etat : dernier relevé, prochain relevé, alertes\n"
    "• /sorties maj : relève TMDB tout de suite (« maj force » même si le dernier relevé est récent)\n"
    "Réglages (variables Koyeb) : TMDB_ALERT_HOUR_UTC (heure de l'alerte), TMDB_RELEASES_MIN_POPULARITY (filtre).\n"
    "\n"
    "🎥 FILM RANGÉ DANS UNE SÉRIE (One Piece Film Red, Chainsaw Man Reze…)\n"
    "Une légende « One Piece Film Red VOSTFR » range le fichier dans la série (Film 15…) ET le montre aussi sur la fiche "
    "du film « One Piece Film - Red » si elle existe : même fichier du canal, rien n'est renvoyé. "
    "Le message du canal n'est supprimé que si plus aucune fiche ne l'utilise.\n"
    "• /lierfilm <n° fiche film> <n° série> <emplacement> : fait la même chose pour un film déjà envoyé "
    "(ex. /lierfilm 52 10 film15).\n"
    "• Un même titre sur deux fiches différentes est maintenant accepté par /add et /ajouter : la 2e devient « Titre (année) » "
    "(ex. One Piece animé 1999 et One Piece série Netflix 2023).\n"
    "\n"
    "📊 /bilan <n°>\n"
    "Montre ce qui est en ligne pour un animé : saisons, langues, numéros d'épisodes.\n"
    "\n"
    "⬇️ TÉLÉCHARGEMENT (site web uniquement, pas dans l'app qui a déjà son téléchargement hors ligne)\n"
    "Tous les épisodes (anciens et nouveaux) ont le bouton « Télécharger » sur le site. Pour revenir au choix titre par titre : "
    "variable Koyeb DOWNLOADS_FOR_ALL=false, puis /dl ci-dessous.\n"
    "⬇️ /dl <n°> on|off\n"
    "Autorise ou retire le téléchargement des épisodes d'un titre (à n'activer que pour ce dont tu détiens la licence). "
    "/dl <n°> montre l'état, /dl seul liste les titres activés.\n"
    "\n"
    "📣 PUBS ET NOTIFICATIONS\n"
    "• /pub : crée une pub vendue à la main (image ou GIF, lien, texte et bouton facultatifs, emplacements, durée en jours) ; "
    "elle s'affiche tout de suite sur le site et l'app. /pubs : la liste avec vues et clics, boutons Arrêter / Supprimer.\n"
    "• /notification : envoie une notification à tous les utilisateurs de l'app (image facultative, titre, texte, page ouverte au clic).\n"
    "• /stats [jours|tout] : personnes sur l'app et le site, lectures, titres les plus vus, pubs.\n"
    "\n"
    "🔎 DEMANDES SANS RÉSULTAT\n"
    "Quand quelqu'un cherche un titre introuvable (site, appli ou API), tu reçois une notification ici. "
    "Pour la recherche intelligente de l'API, elle précise les canaux fouillés et les titres proches trouvés.\n"
    "Nouveau : sur le site (recherche et catalogue), sous les résultats, le visiteur voit les titres TMDB proches de sa "
    "recherche (fautes d'orthographe tolérées) avec « Faire la demande » : affiche, résumé, année, genres, puis il choisit "
    "comment être prévenu : Telegram (@pseudo) ou e-mail (WhatsApp bientôt).\n"
    "Chaque demande arrive ici sous forme de CARTE : l'affiche, les infos clés, le nombre de personnes et leurs contacts, avec les boutons :\n"
    "• ➕ Créer le contenu : crée la fiche depuis TMDB et fixe tout de suite la cible, tu envoies ensuite tes épisodes. "
    "Le type vient de TMDB : série d'animation japonaise = 🎌 Anime → /anime ; tout film 🎬 (même d'animation) et série live 📺 → /movie (deux commandes différentes) ; la carte affiche ensuite le n° de fiche et la bonne commande\n"
    "• 🎯 Envoyer les épisodes : refixe la cible (fiche déjà créée) ; 👥 Tous les contacts : la liste complète\n"
    "• ✅ Approuver / 🚫 Refuser : prévient les personnes (confirmation si le titre n'est pas encore au catalogue)\n"
    "• 🔄 Actualiser : met la carte à jour ; ↩️ Rouvrir : remet une demande traitée en attente\n"
    "• /demandes : la liste (touche un numéro pour ouvrir la carte) ; /demande <n°> : la carte d'une demande\n"
    "• /demandefait <n°> [<n°> …] : APPROUVE plusieurs demandes d'un coup : /demandefait 12 15 18-20 (ou 12,15)\n"
    "• /demandefait revoque <n°> … : RÉVOQUE (refus) ; /demandefait revoque! <n°> … : sans prévenir personne\n"
    "Pour prévenir : Telegram = ton compte MTProto écrit directement à la personne avec l'affiche ; "
    "E-mail = le bot te donne les adresses (à copier d'un tap) et le message à envoyer toi-même.\n"
    "Clôture automatique : quand un titre demandé arrive au catalogue (même fiche TMDB), sa demande est approuvée toute seule "
    "avec le même compte rendu. Il faut TELEGRAM_USER_SESSION pour l'envoi Telegram ; "
    "sans lui, le bot te donne les @pseudos à contacter à la main.\n"
    "\n"
    "🎭 GENRES : animés = AniList, puis MyAnimeList si AniList ne trouve pas ; films et séries = IMDb (OMDb, variable OMDB_API_KEY). "
    "Sinon les genres TMDB restent. Noms traduits en français.\n"
    "• /genres : les titres pas encore traités (mets-le après chaque ajout) · /genres tout : tous les titres · /genres <n°> : un seul\n"
    "\n"
    "💎 PLANS DE L'APP (Pro 600 F/mois, Mage 1 200 F/mois ; 3 mois et 1 an : -17 %)\n"
    "• /code <pro|mage> <1|3|12> [nombre] : crée des codes d'activation à usage unique (tap pour copier). La personne les tape dans l'App : Compte → J'ai un code. "
    "Si elle a déjà un plan, le temps s'additionne (1 jour de Mage = 2 jours de Pro)\n"
    "• /codes : les derniers codes (disponibles ou utilisés)\n"
    "• /commandes : les commandes en attente ; chaque nouvelle commande arrive en carte avec « Paiement reçu : activer » / « Annuler »\n"
    "• /planvalider <réf> : active une commande (PayPal ou crypto : la personne t'écrit avec sa capture, tu vérifies, tu actives)\n"
    "• /plan <email|n°> <pro|mage|free> [mois] : donne un plan à la main (0 mois = sans fin, free = remet en Gratuit)\n"
    "Paiement Mobile Money automatique : SasPay (SoftPay) d'abord, MoneyFusion si le réseau est indisponible, sinon validation manuelle. "
    "Variables du serveur : SASPAY_API_KEY (+ SASPAY_WEBHOOK_SECRET, PAY_RATES), MONEYFUSION_API_URL, PUBLIC_BASE_URL, PAYPAL_EMAIL, PAY_CONTACT_WHATSAPP, PAY_CONTACT_EMAIL. Madagascar : transfert international vers un numéro congolais (MG_PAY_NUMBER), activé à la main. "
    "Le broadcast du site part aussi sur les téléphones (avec l'image) ; la suppression d'un contenu ne se fait plus que dans le bot.\n"
    "\n"
    "🏷 NOMS DES SAISONS / SAGAS / FILMS\n"
    "Ce qui s'affiche sur les boutons de saison du site (ex. « East Blue » au lieu de « Saga 1 »).\n"
    "• /saisons <n° animé> : liste les saisons avec leur nom\n"
    "• /nomsaison <n° animé> <n° saison> <nom> : donne un nom (ex. /nomsaison 10 1 East Blue). Le mot reset à la place du nom remet le nom d'origine\n"
    "• /nomauto <n° animé> : propose les noms exacts depuis TMDB (aperçu) ; /nomauto <n° animé> ok les applique. Ne touche jamais aux noms que tu as mis toi-même ; ne traite pas les films\n"
    "\n"
    "🔑 API PRIVÉE MAGISTREAM\n"
    "Une API en lecture seule (animés, saisons, épisodes, résumés, liens de lecture) que tu donnes à d'autres personnes. "
    "Chaque API a sa clé et est connectée à un lien serveur dès sa création ; ce lien peut être changé à tout moment : les vidéos servies par MagiStream passent par lui.\n"
    "• /newapi <nom> [lien serveur] [limite par minute] : crée une API. Sans lien, celui par défaut est utilisé. "
    "La clé n'est affichée qu'UNE fois : copie-la tout de suite. Ex. /newapi Jean https://mon-serveur.koyeb.app 120\n"
    "• /apis : la liste (n°, nom, lien, limite, dernière utilisation, envoi de fichiers, canaux)\n"
    "• /apilien <n°> <nouveau lien> : change le lien serveur d'une API (la clé reste la même)\n"
    "• /apifichiers <n°> on|off : autorise une API à envoyer des fichiers dans Telegram (ceux hébergés par MagiStream, et ceux trouvés par la recherche dans les canaux ; désactivé par défaut)\n"
    "• /apicanaux <n°> : active la recherche dans les canaux pour cette API et choisit, avec des boutons, ceux qu'elle peut lire (voir plus bas)\n"
    "• /apidel <n°> : révoque une API (la clé ne marche plus)\n"
    "La doc à envoyer aux gens : API-MAGISTREAM.md (elle explique aussi la recherche intelligente /search et l'envoi de fichiers).\n"
    "\n"
    "📡 CANAUX PRIVÉS LUS PAR L'API (compte MTProto)\n"
    "Quand un titre n'est pas dans le catalogue, l'API peut le chercher dans tes canaux Telegram privés (films, kdrama, cartoon, animes…) et envoyer le fichier trouvé. "
    "Ces canaux ne servent JAMAIS au site ni à l'appli. C'est ton compte, abonné aux canaux, qui les lit : le bot n'a pas besoin d'y être admin (limite des 50 admins contournée).\n"
    "Mise en place, une seule fois : lance « python outils/3-session-mtproto.py » dans Termux, mets le résultat dans la variable Koyeb TELEGRAM_USER_SESSION, redéploie. "
    "Puis, avec ton compte personnel, ouvre ce bot et envoie /start (nécessaire pour que les fichiers soient envoyés).\n"
    "• /addcanal <lien, @nom ou id> : enregistre un canal dont ton compte est membre, puis des boutons te font choisir sa catégorie : "
    "Films, Kdrama, Cartoons, Séries, Animes mainstream, Animes, Animés film, Autre\n"
    "• /canaux : liste des canaux, état du compte MTProto, fichiers indexés et dernier scan de chacun\n"
    "• /scancanaux [n°] [full] : lit tous les fichiers d'un canal (ou de tous) et les enregistre. Sans « full » : seulement les nouveaux messages depuis le dernier scan. "
    "Une fois scanné, les nouveaux fichiers postés dans le canal sont ajoutés tout seuls\n"
    "• /apicanaux <n° API> : boutons pour activer la recherche dans les canaux et cocher les canaux que cette API peut lire (désactivé par défaut)\n"
    "• /delcanal <n°> : retire un canal et ses fichiers indexés (le canal Telegram n'est pas touché)\n"
    "\n"
    "🧠 RECHERCHE EN CASCADE ET FILTRE INTELLIGENT\n"
    "La demande d'un utilisateur de l'API (GET /search) est cherchée dans cet ordre : 1) le catalogue MagiStream, 2) les canaux cochés pour sa clé : "
    "film → Films, Kdrama, Cartoons ; animé → Animes mainstream, Animes, Animés film ; série → Séries, Kdrama, Cartoons. "
    "On s'arrête au premier canal qui a exactement le titre (et l'épisode) demandé.\n"
    "Le bot lit d'abord les légendes puis les noms de fichiers. Il comprend 148 formats (S03E01, 3x04, Saison 3 Épisode 4, 2ème saison, 第12話, 16화, VF / VOSTFR / MULTI / TRUEFRENCH, "
    "1080p, BluRay, x265, polices Unicode décoratives, @canaux…) : liste complète dans docs/FORMATS-LEGENDES.md. "
    "Il tolère les fautes de frappe et les mots collés, retrouve un titre écrit seulement dans la légende, accepte un fichier qui contient plusieurs épisodes ou une saison complète, "
    "préfère la langue demandée (VF accepte MULTI) et propose des titres proches et les épisodes qui existent quand le bon n'y est pas.\n"
    "Si rien d'exact n'est trouvé : tu reçois la notification, tu ajoutes le contenu avec /animes ou /movie, puis /demandefait <n°>. "
    "Pour que l'API envoie les fichiers trouvés, la clé doit avoir /apifichiers on ET /apicanaux activé.\n"
    "\n"
    "🗑 /delep <n° animé> <n° épisode> [VF|VOSTFR] [saison] — supprimer UN épisode (ex. /delep 16 5 VF, /delep 16 12 S02)\n"
    "🚩 /signalements — problèmes signalés par les visiteurs (les nouveaux arrivent tout seuls ici)\n"
    "🖼 /thumbsr2 — envoyer les vignettes vers Cloudflare R2 (/thumbsr2 etat pour suivre, /thumbsr2 stop)\n"
    "🔎 /list <titre> — trouver le n° d'un animé\n"
    "📂 /ep <n° dossier> — épisodes d'un dossier\n"
    "📊 /status — statistiques\n"
    "❓ /help — afficher ce message\n"
    "\n"
    "Le n° d'un animé est son ID affiché par /list."
)


def split_message(text: str, limit: int = 3500) -> list[str]:
    """Découpe un long texte en messages Telegram (max 4096 caractères), aux sauts de paragraphe."""
    parts, cur = [], ""
    for block in text.split("\n\n"):
        while len(block) > limit:  # paragraphe géant : coupe à la dernière ligne
            cut = block.rfind("\n", 0, limit) or limit
            piece, block = block[:cut], block[cut:].lstrip("\n")
            if cur:
                parts.append(cur)
                cur = ""
            parts.append(piece)
        if len(cur) + len(block) + 2 > limit and cur:
            parts.append(cur)
            cur = block
        else:
            cur = f"{cur}\n\n{block}" if cur else block
    if cur:
        parts.append(cur)
    return parts


def register(bot: Client):

    @bot.on_message(filters.command(["start", "help"]) & filters.private)
    async def cmd_start(client: Client, message: Message):
        uid = message.from_user.id if message.from_user else None
        if not message.from_user or not is_admin(message.from_user.id):
            logger.info("/start refusé : %s n'est pas admin (TELEGRAM_ADMIN_IDS)", uid)
            return await message.reply("Accès non autorisé.")
        parts = split_message(HELP_TEXT)
        logger.info("/start reçu de %s : envoi de %d messages", uid, len(parts))
        for i, part in enumerate(parts, 1):
            try:
                await message.reply(part)
            except Exception:  # noqa: BLE001 — on voit enfin dans les logs pourquoi une réponse manque
                logger.exception("/start : envoi du message %d/%d impossible", i, len(parts))
                break
            await asyncio.sleep(0.5)   # évite la limite d'envoi de Telegram quand on appuie plusieurs fois sur /start

    @bot.on_message(filters.command("status") & filters.private)
    async def cmd_status(client: Client, message: Message):
        if not is_admin(message.from_user.id):
            return await message.reply("Accès non autorisé.")
        async with async_session() as db:
            animes_count = (await db.execute(select(func.count()).select_from(Anime))).scalar() or 0
            episodes_count = (await db.execute(select(func.count()).select_from(Episode))).scalar() or 0
            users_count = (await db.execute(select(func.count()).select_from(User))).scalar() or 0
        await message.reply(
            f"📊 Statistiques Magi-Stream\n\n"
            f"Animés : {animes_count}\n"
            f"Épisodes : {episodes_count}\n"
            f"Utilisateurs : {users_count}"
        )

    @bot.on_message(filters.command("cancel") & filters.private)
    async def cmd_cancel(client: Client, message: Message):
        if not is_admin(message.from_user.id):
            return await message.reply("Accès non autorisé.")
        async with async_session() as db:
            result = await db.execute(
                select(BotSession).where(BotSession.telegram_user_id == message.from_user.id)
            )
            session = result.scalar_one_or_none()
            if session:
                session.current_state = None
                session.selected_folder_id = None
                session.selected_language = None
                session.selected_season = None
                await db.commit()
        # Arrête réellement les envois en cours (téléchargement, conversion, envoi) ou en attente
        from bot.handlers.quick_upload import cancel_jobs

        stopped = cancel_jobs(message.from_user.id)
        if stopped:
            await message.reply(
                f"🛑 {stopped} envoi{'s' if stopped > 1 else ''} arrêté{'s' if stopped > 1 else ''} "
                "(téléchargement, conversion ou envoi). Les fichiers temporaires sont effacés."
            )
        else:
            await message.reply("Aucun envoi en cours. Opération annulée.")

    @bot.on_message(filters.command("dl") & filters.private)
    async def cmd_dl(client: Client, message: Message):
        """/dl <n°> on|off : bouton « Télécharger » pour tous les épisodes d'un titre (anciens et futurs)."""
        if not is_admin(message.from_user.id):
            return await message.reply("Accès non autorisé.")
        from services import downloads

        usage = "Usage : /dl <n°> on|off  (/dl <n°> pour voir l'état, /dl seul pour la liste)"
        args = message.command[1:]
        async with async_session() as db:
            if not args:
                rows = (
                    await db.execute(
                        select(Anime.id, Anime.title).where(Anime.downloadable.is_(True)).order_by(Anime.title).limit(60)
                    )
                ).all()
                if not rows:
                    return await message.reply("Aucun titre n'est téléchargeable pour l'instant.\n" + usage)
                lines = [f"⬇️ Téléchargement activé ({len(rows)}) :"] + [f"• {title} (n°{aid})" for aid, title in rows]
                return await message.reply("\n".join(lines))

            if not args[0].isdigit():
                return await message.reply(usage)
            anime = await db.get(Anime, int(args[0]))
            if not anime:
                return await message.reply(f"Aucun animé n°{args[0]}. Trouve le n° avec /list <titre>.")

            if len(args) == 1:
                state = "activé ✅" if anime.downloadable else "désactivé ⛔"
                return await message.reply(f"{anime.title} (n°{anime.id}) : téléchargement {state}")

            action = args[1].lower()
            if action not in ("on", "off"):
                return await message.reply(usage)
            anime.downloadable = action == "on"
            await db.commit()
            if anime.downloadable:
                return await message.reply(
                    f"✅ Téléchargement activé : {anime.title} (n°{anime.id}).\n"
                    f"Tous ses épisodes (anciens et futurs) ont le bouton « Télécharger ». "
                    f"Compte obligatoire, {downloads.DAILY_LIMIT} téléchargements par 24 h et par utilisateur.\n"
                    "⚠️ À garder uniquement pour les contenus dont tu détiens la licence."
                )
            return await message.reply(f"⛔ Téléchargement désactivé : {anime.title} (n°{anime.id}).")

    @bot.on_message(filters.command("list") & filters.private)
    async def cmd_list(client: Client, message: Message):
        if not is_admin(message.from_user.id):
            return await message.reply("Accès non autorisé.")
        parts = message.text.split(maxsplit=1)
        if len(parts) < 2:
            return await message.reply("Usage : /list {titre}")
        query = parts[1].strip()
        async with async_session() as db:
            result = await db.execute(
                select(Anime).where(Anime.title.ilike(f"%{query}%")).limit(10)
            )
            animes = result.scalars().all()
        if not animes:
            return await message.reply(f"Aucun animé trouvé pour « {query} »")
        lines = []
        for a in animes:
            folders_text = ""
            async with async_session() as db:
                folders = await db.execute(
                    select(Folder).where(Folder.anime_id == a.id)
                )
                for f in folders.scalars().all():
                    folders_text += f"\n  📁 {f.name} (ID: {f.id}, type: {f.folder_type.value})"
            lines.append(f"🎬 {a.title} (ID: {a.id}){folders_text}")
        await message.reply("\n\n".join(lines))

    @bot.on_message(filters.command("ep") & filters.private)
    async def cmd_ep(client: Client, message: Message):
        if not is_admin(message.from_user.id):
            return await message.reply("Accès non autorisé.")
        parts = message.text.split()
        if len(parts) < 2 or not parts[1].isdigit():
            return await message.reply("Usage : /ep {folder_id}")
        folder_id = int(parts[1])
        async with async_session() as db:
            folder = await db.execute(select(Folder).where(Folder.id == folder_id))
            f = folder.scalar_one_or_none()
            if not f:
                return await message.reply(f"Dossier {folder_id} introuvable.")
            episodes = await db.execute(
                select(Episode)
                .where(Episode.folder_id == folder_id)
                .order_by(Episode.episode_number)
            )
            eps = episodes.scalars().all()
        if not eps:
            return await message.reply(f"Aucun épisode dans le dossier « {f.name} ».")
        lines = [f"📂 {f.name}\n"]
        for ep in eps:
            s1 = "✓" if ep.servcey1_available else "✗"
            s2 = "✓" if ep.servcey2_available else "✗"
            lines.append(f"  Ep. {ep.episode_number} — S1:{s1} S2:{s2}")
        await message.reply("\n".join(lines))
