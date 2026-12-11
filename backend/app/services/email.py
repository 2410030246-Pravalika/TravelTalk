import html
import smtplib
import ssl
from email.message import EmailMessage
from urllib.parse import urlencode

from app.config import settings


def is_email_delivery_configured() -> bool:
    return settings.smtp_configured


def build_password_reset_url(token: str) -> str:
    return (
        f"{settings.frontend_url.rstrip('/')}/reset-password#"
        f"{urlencode({'token': token})}"
    )


def send_password_reset_email(recipient: str, token: str) -> None:
    if not is_email_delivery_configured():
        raise RuntimeError("SMTP_HOST, SMTP_USERNAME, and SMTP_PASSWORD must be configured.")
    if settings.smtp_use_tls and settings.smtp_use_ssl:
        raise RuntimeError("Configure either SMTP_USE_TLS or SMTP_USE_SSL, not both.")

    sender = settings.smtp_from_email or settings.smtp_username
    reset_url = build_password_reset_url(token)
    message = EmailMessage()
    message["Subject"] = "Reset your TravelTalk password"
    message["From"] = sender
    message["To"] = recipient
    message.set_content(
        "We received a request to reset your TravelTalk password.\n\n"
        f"Open this link to choose a new password (valid for 15 minutes):\n{reset_url}\n\n"
        "If you did not request this, you can ignore this email."
    )
    message.add_alternative(
        "<p>We received a request to reset your TravelTalk password.</p>"
        '<p><a href="'
        f"{html.escape(reset_url, quote=True)}"
        '">Choose a new password</a>. This link is valid for 15 minutes.</p>'
        "<p>If you did not request this, you can ignore this email.</p>",
        subtype="html",
    )

    context = ssl.create_default_context()
    smtp_factory = smtplib.SMTP_SSL if settings.smtp_use_ssl else smtplib.SMTP
    try:
        with smtp_factory(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            if settings.smtp_use_tls:
                smtp.starttls(context=context)
            smtp.login(settings.smtp_username, settings.smtp_password)
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException) as exc:
        raise RuntimeError("Could not deliver a password reset email.") from exc
