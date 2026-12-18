"""Reading progress (/api/progress/<book_id>/) and the URL layout (#7)."""
from django.test import TestCase
from django.urls import Resolver404, resolve, reverse
from rest_framework.test import APIClient

from library.models import Book, BookClub, ClubMember, Edition, Shelf, ShelfEdition, User, UserBook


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

    def page(self, value):
        return self.client.patch(self.url, {"page": value}, format="json")

    def test_get_before_tracking(self):
        data = self.client.get(self.url).json()
        self.assertEqual(
            (data["tracking"], data["page"], data["total_pages"], data["percent"], data["clubs"]),
            (False, 0, 200, 0, []),
        )

    def test_setting_a_page_without_a_club_starts_tracking(self):
        response = self.page(50)
        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.json()["page"], response.json()["percent"]), (50, 25))
        user_book = UserBook.objects.get(user=self.user, book=self.book)
        self.assertEqual(user_book.page_num, 50)
        self.assertIsNotNone(user_book.date_started)
        self.assertEqual(self.client.get(self.url).json()["page"], 50)

    def test_the_shelves_keep_the_status(self):
        UserBook.objects.create(user=self.user, book=self.book, read_status="Want to Read")
        self.assertEqual(self.page(10).json()["status"], "Want to Read")

    def test_every_club_reading_it_gets_the_page(self):
        first = BookClub.objects.create(name="First", book=self.book)
        second = BookClub.objects.create(name="Second", book=self.book)
        elsewhere = BookClub.objects.create(name="Elsewhere")
        members = [ClubMember.objects.create(club=c, user=self.user) for c in (first, second, elsewhere)]
        data = self.page(200).json()
        self.assertEqual(sorted(c["name"] for c in data["clubs"]), ["First", "Second"])
        for member in members:
            member.refresh_from_db()
        self.assertEqual([m.current_page for m in members], [200, 200, 0])
        self.assertEqual([m.reading_status for m in members[:2]], ["Completed", "Completed"])
        self.page(40)
        members[0].refresh_from_db()
        self.assertEqual((members[0].current_page, members[0].reading_status), (40, "Reading"))

    def test_pages_are_kept_in_range(self):
        self.assertEqual(self.page(-5).json()["page"], 0)
        # past this edition's length is fine (other editions run longer); the bar stops at 100
        self.assertEqual((self.page(250).json()["page"], self.page(250).json()["percent"]), (250, 100))
        self.assertEqual(self.page(10 ** 9).json()["page"], 20000)

    def test_a_page_must_be_a_number(self):
        for bad in ("forty", None, True, "12.5"):
            self.assertEqual(self.page(bad).status_code, 400, bad)
        self.assertEqual(self.client.patch(self.url, {}, format="json").status_code, 400)

    def test_a_club_page_set_before_counts(self):
        club = BookClub.objects.create(name="Old", book=self.book)
        ClubMember.objects.create(club=club, user=self.user, current_page=77)
        self.assertEqual(self.client.get(self.url).json()["page"], 77)

    def test_the_club_endpoint_saves_your_own_page_too(self):
        club = BookClub.objects.create(name="Club", book=self.book)
        ClubMember.objects.create(club=club, user=self.user)
        self.client.post(f"/api/bookclubs/clubs/{club.id}/progress/update/",
                         {"current_page": 120, "reading_status": "Reading"}, format="json")
        self.assertEqual(UserBook.objects.get(user=self.user, book=self.book).page_num, 120)

    def test_put_is_gone(self):
        self.assertEqual(self.client.put(self.url, {"page_num": 5}, format="json").status_code, 405)

    def test_profile_shows_a_page_read_outside_a_club(self):
        shelf = Shelf.objects.create(user=self.user, name="Reading", shelf_type="Reading")
        ShelfEdition.objects.create(shelf=shelf, edition=self.book.editions.first())
        self.page(60)
        reading = self.client.get(f"/api/auth/users/{self.user.id}/").json()["currently_reading"]
        self.assertEqual((reading[0]["current_page"], reading[0]["club"]), (60, None))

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
