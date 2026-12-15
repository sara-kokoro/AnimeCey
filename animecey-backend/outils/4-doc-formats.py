"""Régénère docs/FORMATS-LEGENDES.md depuis le registre de services/media_name.py.  python outils/4-doc-formats.py"""
import pathlib
import sys

root = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root))
from services.media_name import VARIABLES  # noqa: E402

labels = {"sxe": "Saison + épisode ensemble", "season": "Saison seule", "part": "Partie / cour", "episode": "Épisode seul",
          "kind": "Nature du contenu", "year": "Année", "lang": "Langue", "quality": "Qualité", "source": "Source",
          "codec": "Codec vidéo", "audio": "Audio", "tag": "Étiquettes de version", "junk": "Parasites Telegram retirés avant l'analyse"}
out = [
    "# Formats de légendes et de noms de fichiers reconnus", "",
    f"Le parseur (`services/media_name.py`) reconnaît **{len(VARIABLES)} variables**. Fichier généré : "
    "pour en ajouter une, ajoute une ligne `_v(...)` dans le module puis relance `python outils/4-doc-formats.py`.", "",
]
for g, title in labels.items():
    vs = [v for v in VARIABLES if v.group == g]
    if not vs:
        continue
    out += [f"## {title} ({len(vs)})", "", "| Variable | Exemple reconnu | Valeur |", "|---|---|---|"]
    out += [f"| `{v.name}` | {v.example.replace('|', chr(92) + '|')} | {v.value or ''} |" for v in vs]
    out.append("")
(root / "docs" / "FORMATS-LEGENDES.md").write_text("\n".join(out), encoding="utf-8")
print(len(VARIABLES), "variables écrites")
