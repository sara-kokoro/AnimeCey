"""Envoi d'e-mails par SMTP (bibliothèque standard, aucune dépendance en plus).

Sans SMTP_HOST / MAIL_FROM configurés, ``send`` renvoie False sans rien casser.
"""
from __future__ import annotations

import asyncio
import logging
import smtplib
from email.message import EmailMessage

from config import settings

logger = logging.getLogger(__name__)


def configured() -> bool:
    return bool(settings.SMTP_HOST and settings.MAIL_FROM)


def _send_sync(to: str, subject: str, text: str) -> None:
    msg = EmailMessage()
    msg["From"] = settings.MAIL_FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    if settings.SMTP_PORT == 465:
        server: smtplib.SMTP = smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20)
    else:
        server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20)
        server.starttls()
    with server:
        if settings.SMTP_USER:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)


async def send(to: str, subject: str, text: str) -> bool:
    if not configured():
        logger.warning("e-mail non envoyé : SMTP_HOST / MAIL_FROM non configurés")
        return False
    try:
        await asyncio.get_running_loop().run_in_executor(None, _send_sync, to, subject, text)
        return True
    except Exception:  # noqa: BLE001
        logger.exception("envoi d'e-mail impossible vers %s", to)
        return False
