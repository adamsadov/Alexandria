"""A journal entry can't cite a page past the end of the book (its longest edition)."""
from django.test import TestCase
from rest_framework.test import APIClient

from library.models import Book, Edition, Journal, JournalEntry, User, UserBook


class EntryPageLimitTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="writer", password="pw")
        self.book = Book.objects.create(book_id="OL1W", title="Dune")
        # Editions differ: the limit is the longest one, not the primary.
        Edition.objects.create(book=self.book, isbn="9780000000001", kind="Paperback",
                               is_primary=True, page_count=592)
        Edition.objects.create(book=self.book, isbn="9780000000002", kind="Hardcover", page_count=892)
        Edition.objects.create(book=self.book, isbn="9780000000003", kind="eBook", page_count=None)
        self.journal = Journal.objects.create(
            user_book=UserBook.objects.create(user=self.user, book=self.book))
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def create(self, page_num):
        return self.client.post("/api/journal-entries/", {
            "journal": self.journal.id, "title": "t", "content": "c", "page_num": page_num,
        }, format="json")

    def test_book_page_reports_longest_edition(self):
        data = self.client.get("/api/books/OL1W/").json()
        self.assertEqual(data["max_pages"], 892)
        self.assertEqual(data["primary_edition"]["page_count"], 592)

    def test_pages_within_the_book_are_allowed(self):
        self.assertEqual(self.create(892).status_code, 201)  # last page of the longest edition
        self.assertEqual(self.create(700).status_code, 201)  # beyond the primary edition, still valid
        self.assertEqual(self.create(None).status_code, 201)  # no page at all

    def test_page_past_the_end_is_rejected(self):
        response = self.create(893)
        self.assertEqual(response.status_code, 400)
        self.assertIn("at most 892 pages", str(response.json()["page_num"]))
        self.assertFalse(JournalEntry.objects.exists())

    def test_editing_to_a_page_past_the_end_is_rejected(self):
        entry = JournalEntry.objects.create(journal=self.journal, content="c", page_num=10)
        response = self.client.patch(f"/api/journal-entries/{entry.id}/", {"page_num": 5000}, format="json")
        self.assertEqual(response.status_code, 400)
        entry.refresh_from_db()
        self.assertEqual(entry.page_num, 10)

    def test_no_limit_when_page_counts_are_unknown(self):
        Edition.objects.filter(book=self.book).update(page_count=None)
        self.assertEqual(self.client.get("/api/books/OL1W/").json()["max_pages"], None)
        self.assertEqual(self.create(5000).status_code, 201)
