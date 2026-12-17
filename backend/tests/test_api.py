import asyncio
import unittest
import os
import base64
from unittest.mock import Mock, patch
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient
import mongomock

os.environ.setdefault("JWT_SECRET", "test-only-secret-that-is-long-enough-123456")
os.environ.setdefault("MONGODB_URI", "mongodb://localhost:27017")

from app.main import app, unexpected_exception_handler
from app.db import ensure_indexes, get_db
from app.security import hash_token


class APIContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mongo_client = mongomock.MongoClient()
        cls.database = cls.mongo_client["traveltalk_test"]
        ensure_indexes(cls.database)
        app.dependency_overrides[get_db] = lambda: cls.database

    @classmethod
    def tearDownClass(cls):
        app.dependency_overrides.clear()
        cls.mongo_client.close()

    def setUp(self):
        for collection in self.database.list_collection_names():
            self.database[collection].delete_many({})
        self.client = TestClient(app, client=("127.0.0.1", 50000))

    def register(self, email="traveler@example.com"):
        return self.client.post(
            "/api/auth/register",
            json={
                "fullName": "Test Traveler",
                "email": email,
                "password": "TravelTalk123",
                "confirmPassword": "TravelTalk123",
                "acceptedTerms": True,
            },
        )

    def test_health_endpoint(self):
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_gemini_requests_have_bounded_timeout_and_no_retries(self):
        from app.services.ai import _client, _create_client

        _create_client.cache_clear()
        self.addCleanup(_create_client.cache_clear)
        with (
            patch("app.config.settings.gemini_api_key", "test-key"),
            patch("app.config.settings.gemini_request_timeout_ms", 1234),
            patch("google.genai.Client") as create_client,
        ):
            first_client = _client()
            second_client = _client()

        self.assertIs(first_client, second_client)
        create_client.assert_called_once()
        options = create_client.call_args.kwargs["http_options"]
        self.assertEqual(options.timeout, 1234)
        self.assertEqual(options.retry_options.attempts, 1)

    def test_gemini_client_warmup_skips_when_api_key_is_missing(self):
        from app.services.ai import warmup_ai_client

        with (
            patch("app.services.ai.settings.gemini_api_key", None),
            patch("app.services.ai._client") as create_client,
        ):
            warmup_ai_client()

        create_client.assert_not_called()

    def test_application_startup_warms_gemini_client(self):
        with patch("app.main.warmup_ai_client") as warmup:
            async def run_lifespan():
                async with app.router.lifespan_context(app):
                    return

            asyncio.run(run_lifespan())

        warmup.assert_called_once()

    def test_translation_falls_back_only_when_primary_model_is_unavailable(self):
        from app.services.ai import _generate

        model_error = RuntimeError("model not found")
        model_error.code = 404
        response = Mock(text='{"translatedText":"Hola"}')
        client = Mock()
        client.models.generate_content.side_effect = [model_error, response]

        with (
            patch("app.services.ai._client", return_value=client),
            patch("app.services.ai._genai_types") as genai_types,
            patch("app.services.ai.settings.gemini_primary_model", "primary-model"),
            patch("app.services.ai.settings.gemini_fallback_model", "fallback-model"),
        ):
            result = _generate("Translate hello")

        self.assertIs(result, response)
        self.assertEqual(
            [call.kwargs["model"] for call in client.models.generate_content.call_args_list],
            ["primary-model", "fallback-model"],
        )
        genai_types.assert_called_once()

    def test_translation_falls_back_when_primary_model_is_overloaded(self):
        from app.services.ai import _generate

        provider_error = RuntimeError("503 UNAVAILABLE: temporary overload details")
        provider_error.code = 503
        response = Mock(text='{"translatedText":"Hola"}')
        client = Mock()
        client.models.generate_content.side_effect = [provider_error, response]

        with (
            patch("app.services.ai._client", return_value=client),
            patch("app.services.ai._genai_types"),
            patch("app.services.ai.settings.gemini_primary_model", "primary-model"),
            patch("app.services.ai.settings.gemini_fallback_model", "fallback-model"),
            self.assertLogs("app.services.ai", level="WARNING"),
        ):
            result = _generate("Translate hello")

        self.assertIs(result, response)
        self.assertEqual(client.models.generate_content.call_count, 2)

    def test_translation_retries_fallback_once_after_transient_provider_error(self):
        from app.services.ai import _generate

        provider_error = RuntimeError("503 UNAVAILABLE: temporary overload details")
        provider_error.code = 503
        response = Mock(text='{"translatedText":"Hola"}')
        client = Mock()
        client.models.generate_content.side_effect = [provider_error, provider_error, response]

        with (
            patch("app.services.ai._client", return_value=client),
            patch("app.services.ai._genai_types"),
            patch("app.services.ai.settings.gemini_primary_model", "primary-model"),
            patch("app.services.ai.settings.gemini_fallback_model", "fallback-model"),
            patch("app.services.ai.time.sleep") as sleep,
            self.assertLogs("app.services.ai", level="WARNING"),
        ):
            result = _generate("Translate hello")

        self.assertIs(result, response)
        self.assertEqual(
            [call.kwargs["model"] for call in client.models.generate_content.call_args_list],
            ["primary-model", "fallback-model", "fallback-model"],
        )
        sleep.assert_called_once_with(0.5)

    def test_translation_returns_safe_message_when_both_models_are_overloaded(self):
        from app.services.ai import _generate

        provider_error = RuntimeError("503 UNAVAILABLE: temporary overload details")
        provider_error.code = 503
        client = Mock()
        client.models.generate_content.side_effect = [provider_error, provider_error, provider_error]

        with (
            patch("app.services.ai._client", return_value=client),
            patch("app.services.ai._genai_types"),
            patch("app.services.ai.settings.gemini_primary_model", "primary-model"),
            patch("app.services.ai.settings.gemini_fallback_model", "fallback-model"),
            self.assertLogs("app.services.ai", level="WARNING"),
        ):
            with self.assertRaisesRegex(RuntimeError, "busy right now") as raised:
                _generate("Translate hello")

        self.assertNotIn("temporary overload details", str(raised.exception))
        self.assertEqual(client.models.generate_content.call_count, 3)

    def test_translation_tries_fallback_after_primary_provider_timeout(self):
        from app.services.ai import _generate

        provider_error = RuntimeError(
            "504 DEADLINE_EXCEEDED: {'error': {'message': 'Deadline expired before operation could complete.'}}"
        )
        provider_error.code = 504
        response = Mock(text='{"translatedText":"Hola"}')
        client = Mock()
        client.models.generate_content.side_effect = [provider_error, response]

        with (
            patch("app.services.ai._client", return_value=client),
            patch("app.services.ai._genai_types"),
            patch("app.services.ai.settings.gemini_primary_model", "primary-model"),
            patch("app.services.ai.settings.gemini_fallback_model", "fallback-model"),
            self.assertLogs("app.services.ai", level="WARNING"),
        ):
            result = _generate("Translate hello")

        self.assertIs(result, response)
        self.assertEqual(
            [call.kwargs["model"] for call in client.models.generate_content.call_args_list],
            ["primary-model", "fallback-model"],
        )

    def test_translation_fallbacks_share_the_configured_timeout_budget(self):
        from app.services.ai import _generate

        provider_error = RuntimeError("503 UNAVAILABLE")
        provider_error.code = 503
        client = Mock()
        client.models.generate_content.side_effect = provider_error

        with (
            patch("app.services.ai._client", return_value=client),
            patch("app.services.ai._genai_types"),
            patch("app.services.ai.settings.gemini_primary_model", "primary-model"),
            patch("app.services.ai.settings.gemini_fallback_model", "fallback-model"),
            patch("app.services.ai.settings.gemini_request_timeout_ms", 1000),
            patch("app.services.ai.time.monotonic", side_effect=[0.0, 0.0, 1.1]),
            self.assertLogs("app.services.ai", level="WARNING"),
        ):
            with self.assertRaisesRegex(RuntimeError, "took too long"):
                _generate("Translate hello")

        client.models.generate_content.assert_called_once()

    def test_slow_gemini_setup_does_not_consume_request_timeout_budget(self):
        from app.services.ai import _generate

        fake_time = [0.0]
        response = Mock(text='{"translatedText":"Hola"}')
        client = Mock()
        client.models.generate_content.return_value = response

        def initialize_types():
            fake_time[0] = 15.0
            return Mock()

        with (
            patch("app.services.ai._client", return_value=client),
            patch("app.services.ai._genai_types", side_effect=initialize_types),
            patch("app.services.ai.settings.gemini_primary_model", "primary-model"),
            patch("app.services.ai.settings.gemini_fallback_model", "fallback-model"),
            patch("app.services.ai.settings.gemini_request_timeout_ms", 1000),
            patch("app.services.ai.time.monotonic", side_effect=lambda: fake_time[0]),
        ):
            result = _generate("Translate hello")

        self.assertIs(result, response)
        client.models.generate_content.assert_called_once()

    def test_translation_endpoint_does_not_return_provider_error_payload(self):
        self.assertEqual(self.register().status_code, 201)
        provider_error = RuntimeError(
            "504 DEADLINE_EXCEEDED: {'error': {'message': 'Deadline expired before operation could complete.'}}"
        )
        with patch("app.routers.translation.translate_text", side_effect=provider_error):
            response = self.client.post(
                "/api/translate",
                json={
                    "text": "Where is the station?",
                    "sourceLang": "English",
                    "targetLang": "Telugu",
                },
            )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.json()["error"],
            "The translation service is temporarily unavailable. Please try again shortly.",
        )
        self.assertNotIn("DEADLINE_EXCEEDED", response.text)

    def test_unexpected_exceptions_are_logged_without_exposing_details_to_client(self):
        secret_like_value = "mysql://dbuser:dbpassword@db.example.test/traveltalk"
        request = Mock(method="POST", url=Mock(path="/api/auth/login"))

        try:
            raise RuntimeError(secret_like_value)
        except RuntimeError as error:
            with self.assertLogs("app.main", level="ERROR") as captured:
                response = asyncio.run(unexpected_exception_handler(request, error))

        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.body, b'{"error":"An unexpected server error occurred."}')
        self.assertIn("Unhandled POST request to /api/auth/login (RuntimeError)", captured.output[0])
        self.assertIn("Stack trace:", captured.output[0])
        self.assertIn("raise RuntimeError", captured.output[0])
        self.assertNotIn(secret_like_value, captured.output[0])

    def test_api_documentation_and_all_routes_use_api_prefix(self):
        docs_response = self.client.get("/api/docs")
        self.assertEqual(docs_response.status_code, 200)
        self.assertIn("text/html", docs_response.headers["content-type"])

        schema_response = self.client.get("/api/openapi.json")
        self.assertEqual(schema_response.status_code, 200)
        self.assertTrue(all(path.startswith("/api/") for path in schema_response.json()["paths"]))

    def test_phrasebook_is_public_and_returns_contract_shape(self):
        response = self.client.get("/api/phrases", params={"targetLang": "English"})
        self.assertEqual(response.status_code, 200)
        phrases = response.json()["phrases"]
        self.assertTrue(phrases)
        self.assertEqual(
            set(phrases[0]),
            {"id", "category", "sourceLang", "targetLang", "originalPhrase", "translation", "pronunciation"},
        )

    def test_phrasebook_translates_all_missing_categories_before_returning_and_caches_results(self):
        def translated_batch(originals, _target_language):
            return [
                {
                    "original": original,
                    "translation": f"Translated: {original}",
                    "pronunciation": "",
                }
                for original in originals
            ]

        with patch(
            "app.routers.library.translate_phrase_batch_mymemory",
            side_effect=translated_batch,
        ) as translate:
            response = self.client.get("/api/phrases", params={"targetLang": "Gujarati"})
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(len(response.json()["phrases"]), 36)
            self.assertNotIn("warning", response.json())
            self.assertEqual(translate.call_count, 1)

            cached_response = self.client.get("/api/phrases", params={"targetLang": "Gujarati"})
            self.assertEqual(cached_response.status_code, 200, cached_response.text)
            self.assertEqual(len(cached_response.json()["phrases"]), 36)
            self.assertEqual(translate.call_count, 1)

    def test_phrasebook_returns_seeded_phrases_when_provider_translation_fails(self):
        with (
            patch(
                "app.routers.library.translate_phrase_batch_mymemory",
                return_value=[],
            ),
            patch(
                "app.routers.library.translate_phrase_batch",
                side_effect=RuntimeError("provider deadline details"),
            ),
        ):
            response = self.client.get("/api/phrases", params={"targetLang": "Malayalam"})

        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertEqual(len(payload["phrases"]), 7)
        self.assertTrue(all(phrase["targetLang"] == "Malayalam" for phrase in payload["phrases"]))
        self.assertTrue(all(phrase["translation"] for phrase in payload["phrases"]))
        self.assertEqual(
            payload["warning"],
            "Showing 7 of 36 Malayalam phrases. Some translations are temporarily unavailable.",
        )

    def test_phrasebook_explains_when_no_cached_language_phrases_exist(self):
        with (
            patch(
                "app.routers.library.translate_phrase_batch_mymemory",
                return_value=[],
            ),
            patch(
                "app.routers.library.translate_phrase_batch",
                side_effect=RuntimeError("provider deadline details"),
            ),
        ):
            response = self.client.get("/api/phrases", params={"targetLang": "Bengali"})

        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertEqual(payload["phrases"], [])
        self.assertEqual(
            payload["warning"],
            "Translations for Bengali are temporarily unavailable. Please try again shortly.",
        )

    def test_phrasebook_uses_mymemory_results_immediately_and_caches_them(self):
        def translated_batch(originals, _target_language):
            return [
                {"original": original, "translation": f"Arabic: {original}", "pronunciation": ""}
                for original in originals
            ]

        with (
            patch(
                "app.routers.library.translate_phrase_batch_mymemory",
                side_effect=translated_batch,
            ) as fallback,
            patch("app.routers.library.translate_phrase_batch") as gemini,
        ):
            first_response = self.client.get("/api/phrases", params={"targetLang": "Arabic"})
            self.assertEqual(first_response.status_code, 200, first_response.text)
            self.assertEqual(len(first_response.json()["phrases"]), 36)
            self.assertEqual(fallback.call_count, 1)
            gemini.assert_not_called()

            cached_response = self.client.get("/api/phrases", params={"targetLang": "Arabic"})

        self.assertEqual(cached_response.status_code, 200, cached_response.text)
        self.assertEqual(len(cached_response.json()["phrases"]), 36)
        self.assertTrue(
            all(item["translation"].startswith("Arabic: ") for item in cached_response.json()["phrases"])
        )
        self.assertEqual(fallback.call_count, 1)

    def test_selected_category_is_translated_first_for_the_language(self):
        def translated_batch(originals, _target_language):
            return [
                {"original": original, "translation": f"Gujarati: {original}", "pronunciation": ""}
                for original in originals
            ]

        with patch(
            "app.routers.library.translate_phrase_batch_mymemory",
            side_effect=translated_batch,
        ) as translate:
            response = self.client.get(
                "/api/phrases",
                params={"targetLang": "Gujarati", "category": "Hotel & Accommodation"},
            )
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(len(response.json()["phrases"]), 4)
            self.assertNotIn("warning", response.json())
            self.assertEqual(
                translate.call_args.args[0][:4],
                [
                    "I have a reservation under my name.",
                    "What is the Wi-Fi password?",
                    "What time is check-out?",
                    "Could I have an extra towel, please?",
                ],
            )
            self.assertEqual(len(translate.call_args.args[0]), 4)

            cached_response = self.client.get(
                "/api/phrases",
                params={"targetLang": "Gujarati", "category": "Hotel & Accommodation"},
            )

        self.assertEqual(len(cached_response.json()["phrases"]), 4)
        self.assertTrue(
            all(item["translation"].startswith("Gujarati: ") for item in cached_response.json()["phrases"])
        )

    def test_phrasebook_returns_translations_when_database_cache_write_fails(self):
        def translated_batch(originals, _target_language):
            return [
                {"original": original, "translation": f"Punjabi: {original}", "pronunciation": ""}
                for original in originals
            ]

        with (
            patch(
                "app.routers.library.translate_phrase_batch_mymemory",
                side_effect=translated_batch,
            ),
            patch("app.routers.library.next_id", side_effect=RuntimeError("database unavailable")),
        ):
            response = self.client.get(
                "/api/phrases",
                params={"targetLang": "Punjabi", "category": "Hotel & Accommodation"},
            )

        self.assertEqual(response.status_code, 200, response.text)
        phrases = response.json()["phrases"]
        self.assertEqual(len(phrases), 4)
        self.assertTrue(all(item["translation"].startswith("Punjabi: ") for item in phrases))

    def test_mymemory_phrase_translation_uses_target_language_code(self):
        from app.services.ai import _translate_phrase_with_mymemory

        response = Mock()
        response.__enter__ = Mock(return_value=response)
        response.__exit__ = Mock(return_value=False)
        response.read.return_value = (
            b'{"responseStatus":200,"responseData":{"translatedText":"\xd9\x85\xd8\xb1\xd8\xad\xd8\xa8\xd8\xa7"}}'
        )
        with patch("app.services.ai.urllib.request.urlopen", return_value=response) as urlopen:
            result = _translate_phrase_with_mymemory("Hello", "Arabic")

        self.assertEqual(result["original"], "Hello")
        self.assertEqual(result["translation"], "مرحبا")
        self.assertIn("langpair=en%7Car", urlopen.call_args.args[0].full_url)

    def test_phrase_categories_are_public(self):
        response = self.client.get("/api/phrases/categories")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["categories"][0], "All")

    def test_user_data_requires_authentication(self):
        for path in ("/api/auth/me", "/api/saved", "/api/history", "/api/preferences"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 401)
                self.assertIn("error", response.json())

    def test_forgot_password_emails_reset_token_and_token_resets_password(self):
        self.assertEqual(self.register().status_code, 201)
        with (
            patch("app.config.settings.smtp_host", "smtp.example.com"),
            patch("app.config.settings.smtp_username", "mailer@example.com"),
            patch("app.config.settings.smtp_password", "test-password"),
            patch("app.routers.auth.send_password_reset_email") as send_email,
        ):
            response = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "traveler@example.com"},
            )
            unregistered_response = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "unknown@example.com"},
            )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(unregistered_response.status_code, 200)
        self.assertEqual(response.json(), unregistered_response.json())
        self.assertIn("instructions will be sent if email delivery succeeds", response.json()["message"])
        self.assertNotIn("resetUrl", response.json())
        send_email.assert_called_once()
        recipient, token = send_email.call_args.args
        self.assertEqual(recipient, "traveler@example.com")
        reset_record = self.database.password_resets.find_one({"user_id": 1})
        self.assertEqual(reset_record["token_hash"], hash_token(token))
        self.assertNotEqual(reset_record["token_hash"], token)
        expiry = reset_record["expires_at"]
        if expiry.tzinfo is None:
            expiry = expiry.replace(tzinfo=timezone.utc)
        self.assertAlmostEqual(
            (expiry - datetime.now(timezone.utc)).total_seconds(),
            15 * 60,
            delta=5,
        )
        reset = self.client.post(
            "/api/auth/reset-password",
            json={
                "token": token,
                "newPassword": "NewTravelTalk456",
                "confirmPassword": "NewTravelTalk456",
            },
        )
        self.assertEqual(reset.status_code, 200, reset.text)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)
        reused_token = self.client.post(
            "/api/auth/reset-password",
            json={
                "token": token,
                "newPassword": "AnotherTravelTalk789",
                "confirmPassword": "AnotherTravelTalk789",
            },
        )
        self.assertEqual(reused_token.status_code, 400)

        old_password_login = self.client.post(
            "/api/auth/login",
            json={"email": "traveler@example.com", "password": "TravelTalk123"},
        )
        self.assertEqual(old_password_login.status_code, 401)
        login = self.client.post(
            "/api/auth/login",
            json={
                "email": "traveler@example.com",
                "password": "NewTravelTalk456",
                "rememberMe": False,
            },
        )
        self.assertEqual(login.status_code, 200, login.text)

    def test_developer_reset_link_is_available_only_in_local_development(self):
        self.assertEqual(self.register().status_code, 201)
        with (
            patch("app.config.settings.app_environment", "development"),
            patch("app.config.settings.password_reset_debug_links", True),
            patch("app.config.settings.frontend_url", "http://localhost:5173"),
            patch("app.config.settings.smtp_host", None),
            patch("app.config.settings.smtp_username", None),
            patch("app.config.settings.smtp_password", None),
        ):
            response = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "traveler@example.com"},
            )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.headers["Referrer-Policy"], "no-referrer")
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.assertIn("developer reset link", response.json()["message"])
        reset_url = urlparse(response.json()["resetUrl"])
        self.assertEqual(reset_url.path, "/reset-password")
        self.assertEqual(reset_url.query, "")
        token = parse_qs(reset_url.fragment)["token"][0]

        reset = self.client.post(
            "/api/auth/reset-password",
            json={
                "token": token,
                "newPassword": "LocalTravelTalk789",
                "confirmPassword": "LocalTravelTalk789",
            },
        )
        self.assertEqual(reset.status_code, 200, reset.text)
        self.assertEqual(
            self.client.post(
                "/api/auth/login",
                json={"email": "traveler@example.com", "password": "LocalTravelTalk789"},
            ).status_code,
            200,
        )

    def test_password_reset_without_email_does_not_expose_links_or_claim_email_sent(self):
        self.assertEqual(self.register().status_code, 201)
        with (
            patch("app.config.settings.app_environment", "production"),
            patch("app.config.settings.password_reset_debug_links", True),
            patch("app.config.settings.smtp_host", None),
            patch("app.config.settings.smtp_username", None),
            patch("app.config.settings.smtp_password", None),
            patch("app.routers.auth.send_password_reset_email") as send_email,
        ):
            response = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "traveler@example.com"},
            )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn("not configured", response.json()["message"])
        self.assertNotIn("sent", response.json()["message"])
        self.assertNotIn("resetUrl", response.json())
        send_email.assert_not_called()
        self.assertEqual(self.database.password_resets.count_documents({}), 0)

    def test_password_reset_rate_limit_applies_to_email_and_client_ip(self):
        with (
            patch("app.config.settings.password_reset_rate_limit", 2),
            patch("app.config.settings.password_reset_rate_window_minutes", 15),
            patch("app.config.settings.app_environment", "production"),
            patch("app.config.settings.smtp_host", None),
            patch("app.config.settings.smtp_username", None),
            patch("app.config.settings.smtp_password", None),
        ):
            first = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "traveler@example.com"},
            )
            second = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "traveler@example.com"},
            )
            limited = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "another@example.com"},
            )

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(limited.status_code, 429)
        self.assertEqual(limited.headers["Retry-After"], "900")
        rate_keys = [row["key_hash"] for row in self.database.password_reset_rate_limits.find()]
        self.assertTrue(rate_keys)
        self.assertTrue(all(len(key) == 64 for key in rate_keys))
        self.assertNotIn("traveler@example.com", rate_keys)

    def test_invalid_reset_token_is_rejected_without_authentication(self):
        response = self.client.post(
            "/api/auth/reset-password",
            json={
                "token": "not-a-valid-reset-token",
                "newPassword": "SafeTravelTalk789",
                "confirmPassword": "SafeTravelTalk789",
            },
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("invalid or has expired", response.json()["error"])

    def test_reset_password_rejects_weak_passwords(self):
        self.assertEqual(self.register().status_code, 201)
        with (
            patch("app.config.settings.app_environment", "development"),
            patch("app.config.settings.password_reset_debug_links", True),
            patch("app.config.settings.frontend_url", "http://localhost:5173"),
            patch("app.config.settings.smtp_host", None),
            patch("app.config.settings.smtp_username", None),
            patch("app.config.settings.smtp_password", None),
        ):
            request = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "traveler@example.com"},
            )
        token = parse_qs(urlparse(request.json()["resetUrl"]).fragment)["token"][0]
        reset = self.client.post(
            "/api/auth/reset-password",
            json={
                "token": token,
                "newPassword": "12345678",
                "confirmPassword": "12345678",
            },
        )
        self.assertEqual(reset.status_code, 400)
        self.assertIn("letters and numbers", reset.json()["error"])

    def test_developer_reset_link_is_not_available_to_remote_clients(self):
        self.assertEqual(self.register().status_code, 201)
        remote_client = TestClient(app, client=("203.0.113.10", 50000))
        with (
            patch("app.config.settings.app_environment", "development"),
            patch("app.config.settings.password_reset_debug_links", True),
            patch("app.config.settings.frontend_url", "http://localhost:5173"),
            patch("app.config.settings.smtp_host", None),
            patch("app.config.settings.smtp_username", None),
            patch("app.config.settings.smtp_password", None),
        ):
            response = remote_client.post(
                "/api/auth/forgot-password",
                json={"email": "traveler@example.com"},
            )
            forwarded_request = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "traveler@example.com"},
                headers={"Origin": "https://traveltalk.example.com"},
            )
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("resetUrl", response.json())
        self.assertIn("unavailable", response.json()["message"])
        self.assertNotIn("resetUrl", forwarded_request.json())

    def test_expired_reset_token_cannot_change_the_password(self):
        self.assertEqual(self.register().status_code, 201)
        with (
            patch("app.config.settings.app_environment", "development"),
            patch("app.config.settings.password_reset_debug_links", True),
            patch("app.config.settings.frontend_url", "http://localhost:5173"),
            patch("app.config.settings.smtp_host", None),
            patch("app.config.settings.smtp_username", None),
            patch("app.config.settings.smtp_password", None),
        ):
            response = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "traveler@example.com"},
            )
        token = parse_qs(urlparse(response.json()["resetUrl"]).fragment)["token"][0]
        reset_record = self.database.password_resets.find_one({"user_id": 1})
        self.database.password_resets.update_one(
            {"_id": reset_record["_id"]},
            {"$set": {"expires_at": datetime.now(timezone.utc) - timedelta(minutes=1)}},
        )

        reset = self.client.post(
            "/api/auth/reset-password",
            json={
                "token": token,
                "newPassword": "ExpiredTravelTalk789",
                "confirmPassword": "ExpiredTravelTalk789",
            },
        )
        self.assertEqual(reset.status_code, 400)
        self.assertEqual(
            self.client.post(
                "/api/auth/login",
                json={"email": "traveler@example.com", "password": "TravelTalk123"},
            ).status_code,
            200,
        )

    def test_forgot_password_delivery_failure_is_logged_without_account_disclosure(self):
        self.assertEqual(self.register().status_code, 201)
        with (
            patch("app.config.settings.smtp_host", "smtp.example.com"),
            patch("app.config.settings.smtp_username", "mailer@example.com"),
            patch("app.config.settings.smtp_password", "test-password"),
            patch(
                "app.routers.auth.send_password_reset_email",
                side_effect=RuntimeError("SMTP connection failed"),
            ),
            self.assertLogs("app.routers.auth", level="ERROR") as delivery_logs,
        ):
            response = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "traveler@example.com"},
            )
            unknown_response = self.client.post(
                "/api/auth/forgot-password",
                json={"email": "unknown@example.com"},
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(unknown_response.status_code, 200)
        self.assertEqual(response.json(), unknown_response.json())
        self.assertIn("email delivery succeeds", response.json()["message"])
        self.assertEqual(delivery_logs.output, ["ERROR:app.routers.auth:Password reset email delivery failed."])
        reset_record = self.database.password_resets.find_one({"user_id": 1})
        self.assertTrue(reset_record["used"])

    def test_tts_caches_audio_larger_than_mysql_text_limit(self):
        self.assertEqual(self.register().status_code, 201)
        audio_base64 = base64.b64encode(b"a" * 50_000).decode("ascii")
        self.assertGreater(len(audio_base64), 65_535)
        with patch(
            "app.routers.translation.synthesize_speech",
            return_value=(audio_base64, "audio/wav"),
        ) as synthesize:
            response = self.client.post(
                "/api/tts",
                json={"text": "నమస్కారం", "language": "Telugu"},
            )
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()["audioBase64"], audio_base64)

            cached_response = self.client.post(
                "/api/tts",
                json={"text": "నమస్కారం", "language": "Telugu"},
            )
            self.assertEqual(cached_response.status_code, 200, cached_response.text)
            self.assertEqual(cached_response.json()["audioBase64"], audio_base64)
            synthesize.assert_called_once()

    def test_preferred_language_is_optional_until_selected_and_persists(self):
        registration = self.register()
        self.assertEqual(registration.status_code, 201, registration.text)
        self.assertIsNone(registration.json()["user"]["preferredLanguage"])

        selection = self.client.patch(
            "/api/profile",
            json={"preferredLanguage": "hi", "preferredSourceLang": "English"},
        )
        self.assertEqual(selection.status_code, 200, selection.text)
        self.assertEqual(selection.json()["user"]["preferredLanguage"], "hi")
        self.assertEqual(selection.json()["user"]["preferredTargetLang"], "Hindi")
        self.assertEqual(self.client.get("/api/auth/me").json()["user"]["preferredLanguage"], "hi")
        self.assertEqual(
            self.client.get("/api/preferences").json()["preferredLanguage"],
            "hi",
        )

        invalid_selection = self.client.patch(
            "/api/profile",
            json={"preferredLanguage": "invalid"},
        )
        self.assertEqual(invalid_selection.status_code, 400)

    def test_preferred_target_language_updates_saved_language_code(self):
        self.assertEqual(self.register().status_code, 201)
        response = self.client.put(
            "/api/preferences",
            json={"preferredTargetLang": "Telugu"},
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["preferredLanguage"], "te")
        self.assertEqual(response.json()["preferredTargetLang"], "Telugu")

    def test_preferred_language_is_returned_after_relogin(self):
        self.assertEqual(self.register().status_code, 201)
        selection = self.client.patch(
            "/api/profile",
            json={"preferredLanguage": "te"},
        )
        self.assertEqual(selection.status_code, 200, selection.text)

        self.assertEqual(self.client.post("/api/auth/logout").status_code, 200)
        login = self.client.post(
            "/api/auth/login",
            json={"email": "traveler@example.com", "password": "TravelTalk123", "rememberMe": False},
        )

        self.assertEqual(login.status_code, 200, login.text)
        self.assertEqual(login.json()["user"]["preferredLanguage"], "te")
        self.assertEqual(login.json()["user"]["preferredTargetLang"], "Telugu")

    def test_image_scan_uses_detected_language_not_selected_hint(self):
        self.assertEqual(self.register().status_code, 201)
        with patch(
            "app.routers.translation.scan_image",
            return_value={
                "extractedText": "病院はどこですか",
                "detectedLanguage": "Japanese",
                "translatedText": "Where is the hospital?",
                "items": [],
            },
        ):
            response = self.client.post(
                "/api/scan/ocr-translate",
                data={"sourceLang": "English", "targetLang": "Telugu"},
                files={"image": ("sign.jpg", b"\xff\xd8\xfftest", "image/jpeg")},
            )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["detectedLanguage"], "Japanese")
        self.assertEqual(response.json()["sourceLang"], "Japanese")

    def test_image_scan_rejects_translation_without_readable_source_text(self):
        self.assertEqual(self.register().status_code, 201)
        with patch(
            "app.routers.translation.scan_image",
            return_value={
                "extractedText": "",
                "detectedLanguage": "English",
                "translatedText": "hallucinated translation",
                "items": [],
            },
        ):
            response = self.client.post(
                "/api/scan/ocr-translate",
                data={"sourceLang": "English", "targetLang": "Telugu"},
                files={"image": ("sign.jpg", b"\xff\xd8\xfftest", "image/jpeg")},
            )
        self.assertEqual(response.status_code, 422)
        self.assertIn("No readable text", response.json()["error"])

    def test_registration_duplicate_login_cookie_session_and_logout(self):
        registered = self.register()
        self.assertEqual(registered.status_code, 201, registered.text)
        user = registered.json()["user"]
        self.assertNotIn("password", user)
        self.assertTrue(self.client.get("/api/auth/me").json()["user"]["email"].endswith("@example.com"))

        duplicate = self.register()
        self.assertEqual(duplicate.status_code, 409)

        self.client.post("/api/auth/logout")
        login = self.client.post(
            "/api/auth/login",
            json={"email": "traveler@example.com", "password": "TravelTalk123", "rememberMe": False},
        )
        self.assertEqual(login.status_code, 200, login.text)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)

        self.assertEqual(self.client.post("/api/auth/logout").status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

    def test_delete_account_removes_personal_data_and_preserves_shared_data(self):
        registered = self.register()
        self.assertEqual(registered.status_code, 201, registered.text)
        user_id = registered.json()["user"]["id"]
        now = datetime.now(timezone.utc)
        self.database.sessions.insert_one({
            "id": 1001,
            "user_id": user_id,
            "jti": "other-session",
            "expires_at": now + timedelta(days=1),
            "created_at": now,
        })
        self.database.password_resets.insert_one({
            "id": 1001,
            "user_id": user_id,
            "token_hash": "user-reset-token",
            "expires_at": now + timedelta(minutes=15),
            "used": False,
            "created_at": now,
        })
        self.database.translation_history.insert_one({"id": 1001, "user_id": user_id})
        self.database.saved_translations.insert_one({"id": 1001, "user_id": user_id})
        self.database.user_preferences.insert_one({"id": 1001, "user_id": user_id})
        self.database.translation_history.insert_one({"id": 1002, "user_id": 999})
        self.database.saved_translations.insert_one({"id": 1002, "user_id": 999})
        self.database.travel_phrases.insert_one({"id": 1001, "phrase_key": "shared-phrase"})
        self.database.tts_cache.insert_one({"cache_key": "shared-audio"})

        response = self.client.request(
            "DELETE",
            "/api/auth/account",
            json={"currentPassword": "TravelTalk123"},
        )

        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json(), {"message": "Your account has been permanently deleted."})
        self.assertIsNone(self.database.users.find_one({"id": user_id}))
        for collection in ("sessions", "password_resets", "translation_history", "saved_translations", "user_preferences"):
            self.assertEqual(self.database[collection].count_documents({"user_id": user_id}), 0, collection)
        self.assertEqual(self.database.translation_history.count_documents({"user_id": 999}), 1)
        self.assertEqual(self.database.saved_translations.count_documents({"user_id": 999}), 1)
        self.assertIsNotNone(self.database.travel_phrases.find_one({"phrase_key": "shared-phrase"}))
        self.assertIsNotNone(self.database.tts_cache.find_one({"cache_key": "shared-audio"}))
        self.assertIn("traveltalk_token", response.headers.get("set-cookie", ""))
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

    def test_delete_account_rejects_wrong_password_without_deleting_data(self):
        registered = self.register()
        user_id = registered.json()["user"]["id"]
        self.database.translation_history.insert_one({"id": 1001, "user_id": user_id})

        response = self.client.request(
            "DELETE",
            "/api/auth/account",
            json={"currentPassword": "WrongPassword123"},
        )

        self.assertEqual(response.status_code, 400, response.text)
        self.assertEqual(response.json()["error"], "Current password is incorrect.")
        self.assertIsNotNone(self.database.users.find_one({"id": user_id}))
        self.assertEqual(self.database.translation_history.count_documents({"user_id": user_id}), 1)

    def test_delete_account_requires_authentication(self):
        response = self.client.request(
            "DELETE",
            "/api/auth/account",
            json={"currentPassword": "TravelTalk123"},
        )

        self.assertEqual(response.status_code, 401, response.text)
        self.assertIsNotNone(response.json().get("error"))

    def test_user_history_saved_records_preferences_and_isolation(self):
        self.assertEqual(self.register().status_code, 201)
        with patch(
            "app.routers.translation.translate_text",
            return_value={
                "translatedText": "స్టేషన్ ఎక్కడ ఉంది?",
                "detectedLanguage": "English",
                "transliteration": "",
                "culturalTip": "",
            },
        ):
            history = self.client.post(
                "/api/translate",
                json={
                    "text": "Where is the station?",
                    "sourceLang": "English",
                    "targetLang": "Telugu",
                },
            )
        self.assertEqual(history.status_code, 200, history.text)
        self.assertEqual(self.client.get("/api/history").json()["items"][0]["originalText"], "Where is the station?")

        saved = self.client.post(
            "/api/saved",
            json={
                "originalText": "Where is the station?",
                "translatedText": "స్టేషన్ ఎక్కడ ఉంది?",
                "sourceLang": "English",
                "targetLang": "Telugu",
            },
        )
        self.assertEqual(saved.status_code, 201, saved.text)
        duplicate_saved = self.client.post(
            "/api/saved",
            json={
                "originalText": "Where is the station?",
                "translatedText": "స్టేషన్ ఎక్కడ ఉంది?",
                "sourceLang": "English",
                "targetLang": "Telugu",
            },
        )
        self.assertEqual(duplicate_saved.status_code, 200)
        self.assertEqual(len(self.client.get("/api/saved").json()["items"]), 1)

        preferences = self.client.put(
            "/api/preferences",
            json={"preferredSourceLang": "Hindi", "preferredTargetLang": "Tamil"},
        )
        self.assertEqual(preferences.status_code, 200, preferences.text)
        self.assertEqual(preferences.json()["preferredTargetLang"], "Tamil")
        user = self.database.users.find_one({"email": "traveler@example.com"})
        self.assertEqual(user["preferences"]["preferred_target_language"], "Tamil")

        self.client.post("/api/auth/logout")
        relogin = self.client.post(
            "/api/auth/login",
            json={"email": "traveler@example.com", "password": "TravelTalk123", "rememberMe": True},
        )
        self.assertEqual(relogin.status_code, 200, relogin.text)
        self.assertEqual(len(self.client.get("/api/history").json()["items"]), 1)
        self.assertEqual(len(self.client.get("/api/saved").json()["items"]), 1)
        self.assertEqual(
            self.client.get("/api/preferences").json()["preferredTargetLang"],
            "Tamil",
        )

        other_client = TestClient(app)
        second_user = other_client.post(
            "/api/auth/register",
            json={
                "fullName": "Other Traveler",
                "email": "other@example.com",
                "password": "TravelTalk123",
                "confirmPassword": "TravelTalk123",
                "acceptedTerms": True,
            },
        )
        self.assertEqual(second_user.status_code, 201, second_user.text)
        self.assertEqual(other_client.get("/api/history").json()["items"], [])
        self.assertEqual(other_client.get("/api/saved").json()["items"], [])
        self.assertEqual(other_client.delete(f"/api/saved/{saved.json()['id']}").status_code, 404)
        self.assertEqual(other_client.delete(f"/api/history/{history.json()['id']}").status_code, 404)
        other_client.close()

        saved_id = saved.json()["id"]
        self.assertEqual(self.client.delete(f"/api/saved/{saved_id}").status_code, 200)
        history_id = self.client.get("/api/history").json()["items"][0]["id"]
        self.assertEqual(self.client.delete(f"/api/history/{history_id}").status_code, 200)
        self.assertEqual(self.client.get("/api/history").json()["items"], [])

    def test_mysql_import_preserves_ids_and_embeds_user_preferences(self):
        from migrate_mysql_to_mongodb import TABLES, migrate

        source_rows = {table: [] for table in TABLES}
        source_rows["users"] = [{
            "id": 17,
            "full_name": "Test Traveler",
            "email": "traveler@example.com",
            "password_hash": "hash",
            "preferred_language": "te",
            "preferred_source_lang": "English",
            "preferred_target_lang": "Telugu",
            "voice_rate": 1.0,
            "voice_auto_play": True,
            "created_at": datetime.now(timezone.utc),
            "updated_at": datetime.now(timezone.utc),
        }]
        source_rows["user_preferences"] = [{
            "id": 23,
            "user_id": 17,
            "preferred_source_language": "Hindi",
            "preferred_target_language": "Telugu",
            "voice_rate": 1.2,
            "voice_auto_play": False,
            "updated_at": datetime.now(timezone.utc),
        }]
        source_rows["sessions"] = [{
            "id": 31,
            "user_id": 17,
            "jti": "session-token-id",
            "expires_at": datetime.now(timezone.utc),
            "created_at": datetime.now(timezone.utc),
        }]
        target = mongomock.MongoClient()["migration_test"]
        with patch("migrate_mysql_to_mongodb._read_source_rows", return_value=source_rows):
            counts = migrate("mysql://source", target)

        migrated_user = target.users.find_one({"id": 17})
        self.assertEqual(counts["users"], 1)
        self.assertEqual(migrated_user["preferences"]["id"], 23)
        self.assertEqual(migrated_user["preferences"]["preferred_source_language"], "Hindi")
        self.assertEqual(target.sessions.find_one({"jti": "session-token-id"})["id"], 31)
        self.assertEqual(target.counters.find_one({"_id": "users"})["value"], 17)


if __name__ == "__main__":
    unittest.main()
