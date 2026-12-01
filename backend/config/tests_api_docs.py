"""API docs (#11): the schema builds cleanly, and the docs are open only in DEBUG or to staff."""
from io import StringIO

from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from library.models import User


class SchemaTests(TestCase):
    def test_schema_has_no_warnings_or_errors(self):
        # Fails (SystemExit) on any warning: an untyped serializer method, a
        # view with no serializer, a hand-built response with no schema, ...
        out = StringIO()
        call_command("spectacular", "--validate", "--fail-on-warn", stdout=out, stderr=StringIO())
        self.assertIn("openapi:", out.getvalue())


class DocsAccessTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    @override_settings(DEBUG=True)
    def test_open_in_debug(self):
        self.assertEqual(self.client.get("/api/schema/").status_code, 200)
        self.assertEqual(self.client.get("/api/docs/").status_code, 200)

    @override_settings(DEBUG=False)
    def test_staff_only_otherwise(self):
        self.assertIn(self.client.get("/api/schema/").status_code, (401, 403))
        self.client.force_authenticate(User.objects.create_user(username="reader", password="pw"))
        self.assertEqual(self.client.get("/api/schema/").status_code, 403)
        self.client.force_authenticate(User.objects.create_user(username="admin", password="pw", is_staff=True))
        self.assertEqual(self.client.get("/api/schema/").status_code, 200)
        self.assertEqual(self.client.get("/api/docs/").status_code, 200)
