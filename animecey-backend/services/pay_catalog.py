"""Pays et réseaux Mobile Money acceptés pour les plans, et le fournisseur de chacun.

« saspay » : paiement automatique par SoftPay (la personne valide sur son téléphone).
« moneyfusion » : paiement automatique par la page MoneyFusion.
Si SasPay dit qu'un réseau est indisponible (ou n'est pas configuré), la commande passe par MoneyFusion
quand le pays le permet (MONEYFUSION_COUNTRIES), sinon elle reste en validation manuelle.
"""
from __future__ import annotations

S, M = "saspay", "moneyfusion"

OPERATORS = {
    "orange": "Orange Money", "mtn": "MTN MoMo", "moov": "Moov Money", "wave": "Wave", "djamo": "Djamo",
    "mixx": "Mixx by Yas", "celtis": "Celtis Cash", "airtel": "Airtel Money", "vodafone": "Vodafone Cash",
    "mpesa": "M-Pesa", "vodacom": "Vodacom M-Pesa", "halopesa": "HaloPesa", "kulu": "Kulu",
    "manual": "Transfert international", "zamani": "Zamani", "amana": "Amana", "nita": "Nita", "bank": "Banque (virement)",
}

# code pays : (nom, indicatif, [(réseau, fournisseur), …])
COUNTRIES: dict[str, tuple[str, str, list[tuple[str, str]]]] = {
    "TG": ("Togo", "228", [("mixx", S), ("moov", S)]),
    "BJ": ("Bénin", "229", [("celtis", S), ("mtn", S), ("moov", S)]),
    "BF": ("Burkina Faso", "226", [("orange", S), ("moov", S)]),
    "CI": ("Côte d'Ivoire", "225", [("orange", S), ("mtn", S), ("moov", S), ("djamo", S), ("wave", S)]),
    "ML": ("Mali", "223", [("moov", M), ("orange", M)]),
    "NE": ("Niger", "227", [("airtel", S), ("zamani", M), ("amana", M), ("moov", M), ("nita", M)]),
    "CM": ("Cameroun", "237", [("mtn", S), ("orange", S)]),
    "CG": ("Congo-Brazzaville", "242", [("airtel", S), ("mtn", S)]),
    "GA": ("Gabon", "241", [("airtel", S), ("moov", S)]),
    "GH": ("Ghana", "233", [("airtel", S), ("mtn", S), ("vodafone", S)]),
    "GN": ("Guinée", "224", [("mtn", S), ("orange", M), ("kulu", M)]),
    "KE": ("Kenya", "254", [("airtel", S), ("mpesa", S)]),
    "NG": ("Nigeria", "234", [("bank", S)]),
    "UG": ("Ouganda", "256", [("airtel", S), ("mtn", S)]),
    "CD": ("RD Congo", "243", [("airtel", S), ("orange", S), ("vodacom", S)]),
    "SN": ("Sénégal", "221", [("wave", S), ("orange", S), ("djamo", S)]),
    "SL": ("Sierra Leone", "232", [("orange", S)]),
    "TZ": ("Tanzanie", "255", [("airtel", S), ("vodacom", S), ("halopesa", S)]),
    "RW": ("Rwanda", "250", [("mtn", S), ("airtel", S)]),
    "TD": ("Tchad", "235", [("moov", M)]),
    # Madagascar : la personne envoie de l'argent à l'international vers un numéro congolais ; activation à la main
    "MG": ("Madagascar", "261", [("manual", "manual")]),
}

CURRENCY = {  # monnaie acceptée par SasPay dans chaque pays (les autres : XOF)
    "CM": "XAF", "CG": "XAF", "GA": "XAF", "TD": "XAF", "GH": "GHS", "GN": "GNF", "KE": "KES", "NG": "NGN",
    "UG": "UGX", "CD": "CDF", "TZ": "TZS", "RW": "RWF", "SL": "SLE",
}

CRYPTO_COINS = ["BTC", "USDT", "ETH", "TON (GRAM)", "BNB", "SOL", "TRX", "LTC"]
USDT_NETWORKS = ["TRON", "BSC", "Ethereum", "Polygon", "Avalanche", "Base", "Robinhood Chain", "TON", "Solana"]


def country(code: str | None):
    return COUNTRIES.get((code or "").upper())


def operator_provider(code: str, operator: str) -> str | None:
    c = country(code)
    if not c:
        return None
    for op, prov in c[2]:
        if op == operator.lower():
            return prov
    return None


def options() -> list[dict]:
    """Pour l'App : les pays, leurs réseaux, et les paiements manuels toujours proposés en plus."""
    return [
        {
            "code": code,
            "name": name,
            "dial": dial,
            "operators": [{"id": op, "name": OPERATORS.get(op, op.title()), "provider": prov} for op, prov in ops],
        }
        for code, (name, dial, ops) in COUNTRIES.items()
    ]


def full_phone(country_code: str, phone: str) -> str:
    """+indicatif + numéro sans zéro de tête ni espaces."""
    digits = "".join(ch for ch in phone if ch.isdigit())
    dial = COUNTRIES[country_code.upper()][1]
    if phone.strip().startswith("+") or digits.startswith(dial):
        return digits
    return dial + digits.lstrip("0")
