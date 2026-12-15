"""Génère la session MTProto de TON compte Telegram (à lancer UNE fois, sur ton téléphone avec Termux).

    pip install pyrogram tgcrypto
    python outils/3-session-mtproto.py

Telegram te demande ton numéro puis le code reçu. Le script affiche une longue chaîne :
copie-la dans la variable TELEGRAM_USER_SESSION de Koyeb. Garde-la secrète : elle donne accès à ton compte.
"""
import asyncio
import os

from pyrogram import Client


async def main() -> None:
    api_id = int(os.getenv("TELEGRAM_API_ID") or input("api_id : ").strip())
    api_hash = os.getenv("TELEGRAM_API_HASH") or input("api_hash : ").strip()
    async with Client("session_tmp", api_id=api_id, api_hash=api_hash, in_memory=True) as app:
        print("\nTELEGRAM_USER_SESSION=" + await app.export_session_string())


asyncio.run(main())
