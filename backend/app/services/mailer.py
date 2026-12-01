"""Email yuborish (SMTP). SMTP sozlanmagan bo'lsa, xat matni logga yoziladi (ishlab chiqish rejimi)."""
import logging
import smtplib
from concurrent.futures import ThreadPoolExecutor
from email.message import EmailMessage

from ..config import settings

log = logging.getLogger("sporttop.mail")
_pool = ThreadPoolExecutor(max_workers=2)


def _send(to: str, subject: str, text: str, html: str | None):
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.smtp_from, to, subject
    msg.set_content(text)
    if html:
        msg.add_alternative(html, subtype="html")
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as s:
            if settings.smtp_tls:
                s.starttls()
            if settings.smtp_user:
                s.login(settings.smtp_user, settings.smtp_password)
            s.send_message(msg)
        log.info("Email yuborildi: %s", to)
    except Exception as e:  # noqa: BLE001
        log.error("Email yuborilmadi (%s): %s", to, e)


def send_mail(to: str, subject: str, text: str, html: str | None = None) -> bool:
    """True — haqiqatan yuborishga qo'yildi; False — SMTP yo'q, faqat logga yozildi."""
    if not settings.smtp_host:
        log.warning("SMTP sozlanmagan. Xat (%s): %s\n%s", to, subject, text)
        return False
    _pool.submit(_send, to, subject, text, html)
    return True
