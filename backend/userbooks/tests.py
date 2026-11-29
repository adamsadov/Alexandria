"""Reading progress (/api/progress/<book_id>/) and the URL layout (#7)."""
from django.test import TestCase
from django.urls import Resolver404, resolve, reverse
from rest_framework.test import APIClient

from library.models import Book, Edition, User, UserBook


class BookProgressTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="reader", password="pw")
        self.book = Book.objects.create(book_id="OL1W", title="A Book")
        Edition.objects.create(book=self.book, isbn="9780000000001", kind="Paperback",
                               is_primary=True, page_count=200)
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.url = reverse("progress:book-progress", kwargs={"book_id": "OL1W"})

    def test_url(self):
        self.assertEqual(self.url, "/api/progress/OL1W/")

    def test_get_before_tracking(self):
        data = self.client.get(self.url).json()
        self.assertEqual((data["tracking"], data["page_num"], data["total_pages"]), (False, 0, 200))

    def test_put_saves_and_starts_tracking(self):
        response = self.client.put(self.url, {"page_num": 50}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["progress_percentage"], 25.0)
        user_book = UserBook.objects.get(user=self.user, book=self.book)
        self.assertEqual((user_book.page_num, user_book.read_status), (50, "Reading"))
        self.assertIsNotNone(user_book.date_started)
        self.assertEqual(self.client.get(self.url).json()["page_num"], 50)

    def test_put_keeps_finished_status(self):
        UserBook.objects.create(user=self.user, book=self.book, read_status="Read")
        self.client.put(self.url, {"page_num": 10}, format="json")
        self.assertEqual(UserBook.objects.get(user=self.user).read_status, "Read")

    def test_invalid_page(self):
        self.assertEqual(self.client.put(self.url, {"page_num": -1}, format="json").status_code, 400)
        self.assertEqual(self.client.put(self.url, {}, format="json").status_code, 400)

    def test_unknown_book(self):
        url = reverse("progress:book-progress", kwargs={"book_id": "nope"})
        self.assertEqual(self.client.get(url).status_code, 404)

    def test_requires_sign_in(self):
        self.assertIn(APIClient().get(self.url).status_code, (401, 403))


class UrlLayoutTests(TestCase):
    """Every endpoint lives under /api/<resource>/; the old paths are gone."""

    def test_new_paths(self):
        self.assertEqual(reverse("book-detail", kwargs={"book_id": "OL1W"}), "/api/books/OL1W/")
        self.assertEqual(reverse("author-detail", kwargs={"author_id": "a1"}), "/api/authors/a1/")
        self.assertEqual(reverse("edition-detail", kwargs={"isbn": "123"}), "/api/editions/123/")
        self.assertEqual(reverse("search"), "/api/search/")
        self.assertEqual(reverse("journals:journal-list"), "/api/journals/")
        self.assertEqual(reverse("journals:journal-my-journals"), "/api/journals/my_journals/")
        self.assertEqual(reverse("journal-entries:entry-detail", kwargs={"pk": 3}), "/api/journal-entries/3/")
        self.assertEqual(reverse("accounts:user-delete"), "/api/auth/user/delete/")

    def test_old_paths_are_gone(self):
        for old in ["/api/search-bar/", "/api/book/OL1W/", "/api/entries/", "/progress/update-progress/"]:
            with self.assertRaises(Resolver404, msg=old):
                resolve(old)

    def test_book_page_has_what_journals_need(self):
        book = Book.objects.create(book_id="OL2W", title="Another")
        data = APIClient().get(f"/api/books/{book.book_id}/").json()
        self.assertEqual(data["book_id"], "OL2W")
        self.assertIn("cover_image", data)
        self.assertIn("authors", data)
