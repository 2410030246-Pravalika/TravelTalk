import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

from app.services.email import send_password_reset_email


class PasswordResetEmailTests(unittest.TestCase):
    def test_sends_tls_email_with_frontend_reset_link(self):
        settings = "app.services.email.settings"
        with (
            patch(f"{settings}.smtp_host", "smtp.example.com"),
            patch(f"{settings}.smtp_port", 587),
            patch(f"{settings}.smtp_username", "mailer@example.com"),
            patch(f"{settings}.smtp_password", "test-password"),
            patch(f"{settings}.smtp_from_email", "TravelTalk <mailer@example.com>"),
            patch(f"{settings}.smtp_use_tls", True),
            patch(f"{settings}.smtp_use_ssl", False),
            patch(f"{settings}.frontend_url", "https://traveltalk.example.com/"),
            patch("app.services.email.smtplib.SMTP") as smtp_factory,
        ):
            smtp = smtp_factory.return_value.__enter__.return_value
            send_password_reset_email("traveler@example.com", "test-token+/")

        smtp_factory.assert_called_once_with("smtp.example.com", 587, timeout=10)
        smtp.starttls.assert_called_once()
        smtp.login.assert_called_once_with("mailer@example.com", "test-password")
        smtp.send_message.assert_called_once()
        message = smtp.send_message.call_args.args[0]
        self.assertEqual(message["To"], "traveler@example.com")
        self.assertIn(
            "https://traveltalk.example.com/reset-password#token=test-token%2B%2F",
            message.get_body(preferencelist=("plain",)).get_content(),
        )
        self.assertIn(
            "https://traveltalk.example.com/reset-password#token=test-token%2B%2F",
            message.get_body(preferencelist=("html",)).get_content(),
        )
        self.assertIn("15 minutes", message.get_body(preferencelist=("plain",)).get_content())
        reset_url = urlparse(
            "https://traveltalk.example.com/reset-password#token=test-token%2B%2F"
        )
        self.assertEqual(reset_url.query, "")
        self.assertEqual(parse_qs(reset_url.fragment)["token"], ["test-token+/"])

    def test_smtp_failure_is_reported_without_hiding_delivery_error(self):
        settings = "app.services.email.settings"
        with (
            patch(f"{settings}.smtp_host", "smtp.example.com"),
            patch(f"{settings}.smtp_port", 587),
            patch(f"{settings}.smtp_username", "mailer@example.com"),
            patch(f"{settings}.smtp_password", "test-password"),
            patch(f"{settings}.smtp_from_email", None),
            patch(f"{settings}.smtp_use_tls", True),
            patch(f"{settings}.smtp_use_ssl", False),
            patch("app.services.email.smtplib.SMTP") as smtp_factory,
        ):
            smtp = smtp_factory.return_value.__enter__.return_value
            smtp.login.side_effect = OSError("SMTP connection failed")
            with self.assertRaisesRegex(RuntimeError, "Could not deliver"):
                send_password_reset_email("traveler@example.com", "test-token")


if __name__ == "__main__":
    unittest.main()
