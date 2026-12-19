"""Articles d'exemple du blog (bouton « Ajouter 3 articles d'exemple » dans l'admin, blog vide seulement).

Contenu en Markdown simplifié : titres ## et ###, listes - et 1., citations >, **gras**, *italique*, [liens](/page).
"""

SEED_POSTS: list[dict] = [
    {
        "title": "VF ou VOSTFR : comment choisir la version de ton animé",
        "content": """Quand on lance un animé, la première question est toujours la même : en français ou en version originale sous-titrée ? Les deux versions ont leurs défenseurs. Voici de quoi choisir en connaissance de cause.

## Ce que veulent dire VF et VOSTFR

**VF** signifie version française : les voix japonaises sont remplacées par un doublage en français. **VOSTFR** signifie version originale sous-titrée en français : tu entends les voix japonaises d'origine et tu lis les dialogues à l'écran.

## Les avantages de la VOSTFR

- **Les voix d'origine.** Les comédiens japonais ont créé les personnages, et leur interprétation donne souvent le ton voulu par les auteurs.
- **Des sorties plus rapides.** Les épisodes sous-titrés arrivent en général peu après leur diffusion au Japon, alors que le doublage demande des semaines, voire des mois.
- **Un choix plus large.** Beaucoup de séries ne sont jamais doublées, surtout celles qui visent un public de niche.

## Les avantages de la VF

- **Un confort de visionnage.** Tu peux regarder sans quitter l'image des yeux, ce qui aide sur les scènes d'action ou quand tu fais autre chose en même temps.
- **Une bonne porte d'entrée.** Pour initier un enfant ou un proche qui n'aime pas lire des sous-titres, le doublage est souvent plus accessible.
- **Une écoute plus simple sur mobile.** Dans le bus ou en voyage, suivre une VF demande moins d'attention.

## Comment choisir

1. Si tu veux suivre une série en cours de diffusion, la VOSTFR est souvent la seule option disponible au début.
2. Si tu découvres un genre, essaie le premier épisode dans les deux versions, puis garde celle qui te convient.
3. Pour une série longue, pense à la cohérence : changer de version en route peut surprendre, car les voix ne sont plus les mêmes.

Il n'y a pas de mauvais choix. Sur Magi-Stream, la fiche de chaque titre indique les langues disponibles, et tu peux parcourir le [catalogue](/catalogue) pour trouver ton prochain animé en VF comme en VOSTFR.""",
    },
    {
        "title": "Shonen, seinen, shojo, isekai : les genres d'animés expliqués",
        "content": """Les termes japonais qui reviennent dans les fiches d'animés peuvent dérouter au début. Certains décrivent le public visé, d'autres l'histoire. Voici un guide rapide pour t'y retrouver.

## Les catégories selon le public visé

Au Japon, les séries sont d'abord classées selon le public auquel elles s'adressent :

- **Shonen** : visé vers les garçons adolescents. Action, amitié, dépassement de soi. Exemples : *One Piece*, *Naruto*.
- **Shojo** : visé vers les filles adolescentes. Romance, vie scolaire, émotions. Exemples : *Fruits Basket*, *Ouran High School Host Club*.
- **Seinen** : visé vers de jeunes hommes adultes. Thèmes plus sombres ou plus réalistes. Exemples : *Berserk*, *Vinland Saga*.
- **Josei** : visé vers des femmes adultes. Relations, travail, vie quotidienne. Exemple : *Nana*.

Ces étiquettes sont des repères, pas des règles : beaucoup d'adultes adorent les shonen, et les seinen touchent un public large.

## Les genres selon l'histoire

- **Isekai** : le héros est transporté dans un autre monde, souvent un univers de fantasy. *Mushoku Tensei* et *Re:Zero* en sont deux exemples connus.
- **Slice of life** : des tranches de vie, sans grand enjeu dramatique, centrées sur l'ambiance et les personnages.
- **Mecha** : des robots géants pilotés par des humains.
- **Sport** : un club, un tournoi, un dépassement collectif.
- **Thriller et horreur** : tension, mystère et suspense.

## Comment trouver ton prochain animé

1. Choisis d'abord un genre qui t'attire, par exemple l'action ou la romance.
2. Regarde les notes et le synopsis sur la fiche du titre.
3. Teste le premier épisode : trois épisodes suffisent généralement pour savoir si la série te plaît.

Tu peux aussi explorer la page [genres](/genres) de Magi-Stream pour parcourir le catalogue par thème et repérer facilement les isekai, les films d'animation ou les séries d'action.""",
    },
    {
        "title": "Ne rater aucune sortie : suivre le calendrier des animés de la saison",
        "content": """Chaque année, de nouveaux animés arrivent au rythme des saisons. Quand on suit plusieurs séries à la fois, il devient vite difficile de savoir quel épisode sort quand. Voici comment t'organiser.

## Comprendre les saisons d'animés

La production japonaise se répartit en quatre grandes saisons : hiver, printemps, été et automne. Une série démarre généralement au début d'une saison et dure une douzaine d'épisodes, soit environ trois mois. Certaines séries se poursuivent sur plusieurs saisons de suite, et d'autres reprennent après une pause.

## Les épisodes ne sortent pas tous le même jour

Chaque série a son jour de diffusion au Japon, et la version sous-titrée en français suit peu après. Les différences de fuseau horaire et le temps de traduction expliquent pourquoi un épisode apparaît parfois le lendemain plutôt que le jour même.

## Une méthode simple pour tout suivre

1. **Choisis tes séries en début de saison.** Trois ou quatre titres suffisent pour ne pas te sentir débordé.
2. **Note leur jour de sortie.** Un calendrier te donne cette information d'un coup d'œil.
3. **Active les notifications.** Elles t'évitent de revenir vérifier toutes les heures si l'épisode est arrivé.
4. **Garde du temps pour les épisodes déjà sortis.** Si tu prends du retard, rattrape-le pendant la semaine plutôt que de laisser s'accumuler.

## Le calendrier de Magi-Stream

Le [calendrier des sorties](/calendrier) de Magi-Stream regroupe les épisodes attendus, jour par jour. Tu peux l'ouvrir en début de semaine pour savoir ce qui arrive. Sur l'application Android, tu peux aussi télécharger tes épisodes pour les regarder plus tard, même sans connexion.

Retrouve ensuite le [catalogue](/catalogue) pour rattraper une série commencée en retard.""",
    },
]
