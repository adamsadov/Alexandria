import re
from urllib.parse import unquote

from django.core import mail
from django.test import Client, TestCase, override_settings

from library.models import Shelf, User

AUTH = "/_allauth/browser/v1/auth"


@override_settings(ACCOUNT_EMAIL_VERIFICATION="mandatory", ACCOUNT_RATE_LIMITS=False)
class AllauthSessionFlowTests(TestCase):
    """
    End-to-end checks of the allauth headless flow the frontend uses:
    sign up -> verify email -> session cookie -> protected API -> logout -> login.
    CSRF is enforced, as it is in the browser.
    """

    email = "reader@example.com"
    password = "a-Long-test-passw0rd"

    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)

    # helpers
    def csrf(self):
        self.client.get("/api/auth/csrf/")
        return self.client.cookies["csrftoken"].value

    def post(self, url, data):
        return self.client.post(
            url, data, content_type="application/json", HTTP_X_CSRFTOKEN=self.csrf()
        )

    def sign_up_and_verify(self):
        resp = self.post(f"{AUTH}/signup", {"email": self.email, "password": self.password})
        # Mandatory verification: allauth reports a pending verify_email flow.
        self.assertEqual(resp.status_code, 401)
        flows = {f["id"]: f for f in resp.json()["data"]["flows"]}
        self.assertTrue(flows["verify_email"].get("is_pending"))

        self.assertEqual(len(mail.outbox), 1)
        link = re.search(r"http://localhost:3000/auth/verify-email/(\S+)", mail.outbox[0].body)
        self.assertIsNotNone(link, mail.outbox[0].body)

        resp = self.post(f"{AUTH}/email/verify", {"key": unquote(link.group(1))})
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertTrue(resp.json()["meta"]["is_authenticated"])

    # tests
    def test_csrf_endpoint_sets_cookie(self):
        resp = self.client.get("/api/auth/csrf/")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("csrftoken", resp.cookies)

    def test_signup_creates_user_profile_and_default_shelves(self):
        self.sign_up_and_verify()
        user = User.objects.get(email=self.email)
        self.assertEqual(user.username, self.email)  # triggers profile setup
        self.assertTrue(hasattr(user, "related_user_profile"))
        self.assertEqual(Shelf.objects.filter(user=user).count(), 5)

    def test_session_grants_access_to_protected_api(self):
        self.assertEqual(self.client.get("/api/auth/profile/").status_code, 401)
        self.sign_up_and_verify()
        resp = self.client.get("/api/auth/profile/")
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.json()["need_setup"])

    def test_writes_require_csrf_token(self):
        self.sign_up_and_verify()
        url = "/api/auth/user/profile/update/"
        no_token = self.client.post(url, {"bio": "hi"}, content_type="application/json")
        self.assertEqual(no_token.status_code, 403)
        with_token = self.post(url, {"bio": "hi"})
        self.assertEqual(with_token.status_code, 200)
        self.assertEqual(User.objects.get(email=self.email).related_user_profile.bio, "hi")

    def test_logout_then_login(self):
        self.sign_up_and_verify()
        resp = self.client.delete(f"{AUTH}/session", HTTP_X_CSRFTOKEN=self.csrf())
        self.assertEqual(resp.status_code, 401)
        self.assertEqual(self.client.get("/api/auth/profile/").status_code, 401)

        bad = self.post(f"{AUTH}/login", {"email": self.email, "password": "wrong-password"})
        self.assertEqual(bad.status_code, 400)

        resp = self.post(f"{AUTH}/login", {"email": self.email, "password": self.password})
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(self.client.get("/api/auth/profile/").status_code, 200)

    def test_unverified_user_cannot_log_in(self):
        self.post(f"{AUTH}/signup", {"email": self.email, "password": self.password})
        self.client.delete(f"{AUTH}/session", HTTP_X_CSRFTOKEN=self.csrf())
        resp = self.post(f"{AUTH}/login", {"email": self.email, "password": self.password})
        self.assertEqual(resp.status_code, 401)
        self.assertEqual(self.client.get("/api/auth/profile/").status_code, 401)

    def test_password_reset_sends_frontend_link(self):
        self.sign_up_and_verify()
        mail.outbox.clear()
        resp = self.post(f"{AUTH}/password/request", {"email": self.email})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        link = re.search(r"http://localhost:3000/auth/reset-password/(\S+)", mail.outbox[0].body)
        self.assertIsNotNone(link, mail.outbox[0].body)

        new_password = "another-Long-passw0rd"
        resp = self.post(f"{AUTH}/password/reset", {"key": unquote(link.group(1)), "password": new_password})
        # Reset succeeds and ends the session; the user then logs in again.
        self.assertEqual(resp.status_code, 401, resp.content)
        self.assertTrue(User.objects.get(email=self.email).check_password(new_password))

    def test_session_endpoint_reports_user(self):
        self.assertEqual(self.client.get(f"{AUTH}/session").status_code, 401)
        self.sign_up_and_verify()
        resp = self.client.get(f"{AUTH}/session")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["data"]["user"]["email"], self.email)


class ProfilePageTests(TestCase):
    """GET /api/auth/users/<id>/: what the profile page shows, and to whom."""

    def setUp(self):
        from rest_framework.test import APIClient
        from library.models import Book, BookClub, ClubMember, CoverImage, Edition, Journal, Review, ShelfEdition, UserBook

        self.reader = User.objects.create_user("reader", "reader@example.com", "pw-123456!")
        self.reader.related_user_profile.bio = "Reads in the bath."
        self.reader.related_user_profile.save()
        self.other = User.objects.create_user("visitor", "visitor@example.com", "pw-123456!")

        def book(n, pages=300):
            b = Book.objects.create(title=f"Book {n}", book_id=f"profile-{n}")
            e = Edition.objects.create(book=b, isbn=f"97800000000{n:02d}", kind="Paperback", page_count=pages)
            CoverImage.objects.create(edition=e, image_url=f"https://covers.test/{n}.jpg", is_primary=True)
            return b, e

        shelves = {s.shelf_type: s for s in Shelf.objects.filter(user=self.reader)}
        self.books = [book(n) for n in range(1, 6)]
        for b, e in self.books[:3]:
            ShelfEdition.objects.create(shelf=shelves["Read"], edition=e)
        ShelfEdition.objects.create(shelf=shelves["Reading"], edition=self.books[3][1])
        self.secret = Shelf.objects.create(user=self.reader, name="Guilty pleasures", shelf_type="Custom", is_private=True)
        ShelfEdition.objects.create(shelf=self.secret, edition=self.books[4][1])

        # A club reading book 4 (on the Reading shelf) and a private club reading book 5
        club = BookClub.objects.create(name="Bath readers", book=self.books[3][0])
        ClubMember.objects.create(club=club, user=self.reader, current_page=120, reading_status="Reading")
        hidden = BookClub.objects.create(name="Secret society", is_private=True, book=self.books[4][0])
        ClubMember.objects.create(club=hidden, user=self.reader, current_page=10, reading_status="Reading")

        Journal.objects.create(user_book=UserBook.objects.create(user=self.reader, book=self.books[0][0]), is_private=False)
        Journal.objects.create(user_book=UserBook.objects.create(user=self.reader, book=self.books[1][0]), is_private=True)
        Review.objects.create(user=self.reader, book=self.books[0][0], rating=4, content="Lovely")

        self.api = APIClient()
        self.url = f"/api/auth/users/{self.reader.id}/"

    def test_your_own_profile_counts_everything(self):
        self.api.force_authenticate(self.reader)
        data = self.api.get(self.url).json()
        self.assertTrue(data["is_you"])
        self.assertEqual(data["bio"], "Reads in the bath.")
        self.assertEqual(data["counts"], {"books_read": 3, "shelves": 6, "journals": 2, "reviews": 1, "clubs": 2})
        self.assertIn("Guilty pleasures", [s["name"] for s in data["shelves"]])

    def test_others_see_only_what_is_public(self):
        self.api.force_authenticate(self.other)
        data = self.api.get(self.url).json()
        self.assertFalse(data["is_you"])
        self.assertFalse(data["need_setup"])
        self.assertEqual(data["counts"], {"books_read": 3, "shelves": 5, "journals": 1, "reviews": 1, "clubs": 1})
        self.assertNotIn("Guilty pleasures", [s["name"] for s in data["shelves"]])
        self.assertEqual([b["title"] for b in data["currently_reading"]], ["Book 4"])

    def test_shelves_carry_counts_and_newest_covers(self):
        self.api.force_authenticate(self.other)
        read = next(s for s in self.api.get(self.url).json()["shelves"] if s["shelf_type"] == "Read")
        self.assertEqual(read["book_count"], 3)
        self.assertEqual(read["covers"], [f"https://covers.test/{n}.jpg" for n in (3, 2, 1)])

    def test_currently_reading_has_the_club_page(self):
        self.api.force_authenticate(self.reader)
        reading = self.api.get(self.url).json()["currently_reading"]
        self.assertEqual([b["title"] for b in reading], ["Book 4", "Book 5"])
        self.assertEqual(reading[0]["current_page"], 120)
        self.assertEqual(reading[0]["total_pages"], 300)
        self.assertEqual(reading[0]["club"]["name"], "Bath readers")
        from library.models import BookClub

        self.assertEqual(reading[0]["club"]["id"], BookClub.objects.get(name="Bath readers").id)

    def test_currently_reading_shows_at_most_three(self):
        from library.models import ShelfEdition

        reading_shelf = Shelf.objects.get(user=self.reader, shelf_type="Reading")
        for _, edition in self.books[:3]:
            ShelfEdition.objects.create(shelf=reading_shelf, edition=edition)
        self.api.force_authenticate(self.reader)
        reading = self.api.get(self.url).json()["currently_reading"]
        # newest on the shelf first; the club book and the fourth shelf book don't fit
        self.assertEqual([b["title"] for b in reading], ["Book 3", "Book 2", "Book 1"])

    def test_signed_out_visitors_see_the_public_profile(self):
        data = self.api.get(self.url).json()
        self.assertEqual(data["counts"]["clubs"], 1)
        self.assertEqual(data["counts"]["journals"], 1)

    def test_new_accounts_are_asked_for_a_username(self):
        self.api.force_authenticate(self.other)
        self.other.username = self.other.email
        self.other.save()
        self.assertTrue(self.api.get(f"/api/auth/users/{self.other.id}/").json()["need_setup"])

    def test_unknown_reader_is_404(self):
        self.assertEqual(self.api.get("/api/auth/users/999999/").status_code, 404)


class ProfileEditAndCloseTests(TestCase):
    def setUp(self):
        from rest_framework.test import APIClient
        self.reader = User.objects.create_user("closer", "closer@example.com", "pw-123456!")
        self.api = APIClient()
        self.api.force_authenticate(self.reader)

    def test_bio_is_saved_trimmed(self):
        response = self.api.post("/api/auth/user/profile/update/", {"bio": "  Mostly Russians.  "}, format="json")
        self.assertEqual(response.status_code, 200)
        self.reader.related_user_profile.refresh_from_db()
        self.assertEqual(self.reader.related_user_profile.bio, "Mostly Russians.")

    def test_long_bio_is_refused(self):
        response = self.api.post("/api/auth/user/profile/update/", {"bio": "x" * 301}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["field"], "bio")

    def test_closing_needs_the_word(self):
        for body in ({}, {"confirm": "delete"}, {"confirm": "fare well"}):
            self.assertEqual(self.api.delete("/api/auth/user/delete/", body, format="json").status_code, 400)
        self.assertTrue(User.objects.filter(pk=self.reader.pk).exists())

    def test_closing_with_the_word_deletes_the_account(self):
        response = self.api.delete("/api/auth/user/delete/", {"confirm": " Farewell "}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(User.objects.filter(pk=self.reader.pk).exists())


class ProfileCustomisationTests(TestCase):
    """Banner presets and the pinned favourite book."""

    URL = "/api/auth/user/profile/update/"

    def setUp(self):
        from rest_framework.test import APIClient
        from library.models import Book, CoverImage, Edition

        self.reader = User.objects.create_user("decorator", "decorator@example.com", "pw-123456!")
        self.book = Book.objects.create(title="Middlemarch", book_id="OL-middlemarch")
        edition = Edition.objects.create(book=self.book, isbn="9780000000999", kind="Paperback", page_count=880)
        CoverImage.objects.create(edition=edition, image_url="https://covers.test/mm.jpg", is_primary=True)
        self.api = APIClient()
        self.api.force_authenticate(self.reader)

    def page(self):
        return self.api.get(f"/api/auth/users/{self.reader.id}/").json()

    def test_new_profiles_get_the_house_banner_and_no_book(self):
        data = self.page()
        self.assertEqual(data["banner"], {"color": "forest", "engraving": "library"})
        self.assertIsNone(data["favorite_book"])

    def test_banner_presets_are_saved(self):
        response = self.api.post(self.URL, {"bannerColor": "oxblood", "bannerEngraving": "pharos"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.page()["banner"], {"color": "oxblood", "engraving": "pharos"})

    def test_only_presets_are_allowed(self):
        for body in ({"bannerColor": "#ff00ff"}, {"bannerEngraving": "my-cat"}):
            response = self.api.post(self.URL, body, format="json")
            self.assertEqual(response.status_code, 400)
            self.assertEqual(response.json()["field"], next(iter(body)))
        self.assertEqual(self.page()["banner"], {"color": "forest", "engraving": "library"})

    def test_pinning_and_unpinning_a_favourite_book(self):
        self.assertEqual(self.api.post(self.URL, {"favoriteBook": "OL-middlemarch"}, format="json").status_code, 200)
        self.api.force_authenticate(None)  # anyone can see it
        self.assertEqual(self.page()["favorite_book"], {
            "book_id": "OL-middlemarch", "title": "Middlemarch", "authors": [],
            "cover_url": "https://covers.test/mm.jpg",
        })
        self.api.force_authenticate(self.reader)
        self.assertEqual(self.api.post(self.URL, {"favoriteBook": None}, format="json").status_code, 200)
        self.assertIsNone(self.page()["favorite_book"])

    def test_an_unknown_book_is_refused(self):
        response = self.api.post(self.URL, {"favoriteBook": "OL-nope"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["field"], "favoriteBook")
