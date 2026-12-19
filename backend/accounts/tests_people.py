"""Finding readers (GET /api/auth/users/search/) and your friends (GET /api/auth/friends/)."""
from django.core.cache import cache
from django.db import IntegrityError, connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from library.models import Book, BookClub, ClubMember, Edition, Friendship, Shelf, ShelfEdition, User

SEARCH = "/api/auth/users/search/"
FRIENDS = "/api/auth/friends/"


def reader(username, email=None, bio=""):
    user = User.objects.create_user(username, email or f"{username.replace('@', '_')}@example.com", "pw-123456!")
    if bio:
        user.related_user_profile.bio = bio
        user.related_user_profile.save()
    return user


def read_books(user, n, private=False):
    shelf = Shelf.objects.get(user=user, shelf_type="Read")
    if private:
        shelf = Shelf.objects.create(user=user, name="Secret reads", shelf_type="Read", is_private=True)
    for i in range(n):
        book = Book.objects.create(title=f"{user.username} {i}{'p' if private else ''}",
                                   book_id=f"{user.username}-{i}{'p' if private else ''}")
        ShelfEdition.objects.create(shelf=shelf, edition=Edition.objects.create(
            book=book, isbn=f"9{abs(hash((user.username, i, private))) % 10**12:012d}", kind="Paperback"))


class ReaderSearchTests(TestCase):
    def setUp(self):
        cache.clear()  # the search's rate limit counts per user across tests
        self.me = reader("me_myself")
        self.hypatia = reader("hypatia_reads", bio="Astronomy, geometry and long walks in the library.")
        self.hyp = reader("hyperion")
        self.homer = reader("homer")
        self.api = APIClient()
        self.api.force_authenticate(self.me)

    def search(self, q, **params):
        resp = self.api.get(SEARCH, {"q": q, **params})
        self.assertEqual(resp.status_code, 200, resp.content)
        return resp.json()

    def names(self, q, **params):
        return [r["username"] for r in self.search(q, **params)]

    # matching
    def test_exact_username(self):
        self.assertEqual(self.names("homer")[0], "homer")

    def test_a_word_of_the_username(self):
        self.assertIn("hypatia_reads", self.names("hypatia"))

    def test_a_typo_still_finds_them(self):
        self.assertIn("hypatia_reads", self.names("hypatai"))

    def test_short_queries_match_a_prefix(self):
        self.assertEqual(sorted(self.names("hy")), ["hypatia_reads", "hyperion"])
        self.assertEqual(self.names("ho"), ["homer"])

    def test_the_bio_is_not_searched(self):
        self.assertEqual(self.names("geometry"), [])

    def test_blank_query_finds_nobody(self):
        self.assertEqual(self.search("   "), [])
        self.assertEqual(self.api.get(SEARCH).json(), [])

    # ranking
    def test_exact_then_prefix_then_similar(self):
        reader("homer_simpson")
        reader("old_homer")
        self.assertEqual(self.names("homer")[:3], ["homer", "homer_simpson", "old_homer"])

    def test_shared_clubs_then_books_read_break_ties(self):
        a, b, c = reader("owl_a"), reader("owl_b"), reader("owl_c")
        read_books(b, 3)
        read_books(c, 1)
        club = BookClub.objects.create(name="Owls")
        ClubMember.objects.create(club=club, user=self.me)
        ClubMember.objects.create(club=club, user=a)
        self.assertEqual(self.names("owl"), ["owl_a", "owl_b", "owl_c"])

    def test_limit(self):
        for n in range(5):
            reader(f"lantern_{n}")
        self.assertEqual(len(self.search("lantern", limit=2)), 2)
        self.assertEqual(len(self.search("lantern", limit="lots")), 5)

    # who never turns up
    def test_you_never_find_yourself(self):
        self.assertNotIn("me_myself", self.names("me_myself"))

    def test_usernames_that_are_emails_are_left_out(self):
        reader("homer@example.com", email="homer@example.com")
        self.assertEqual(self.names("homer"), ["homer"])

    def test_emails_are_never_searched_or_shown(self):
        reader("quiet_one", email="secret.librarian@example.com")
        self.assertEqual(self.search("secret.librarian"), [])
        card = self.search("quiet_one")[0]
        self.assertNotIn("email", card)
        self.assertNotIn("example.com", str(card))

    def test_inactive_accounts_are_left_out(self):
        self.homer.is_active = False
        self.homer.save()
        self.assertEqual(self.names("homer"), [])

    def test_signed_out_is_refused(self):
        self.assertEqual(APIClient().get(SEARCH, {"q": "homer"}).status_code, 401)

    # the card
    def test_card(self):
        read_books(self.hypatia, 2)
        read_books(self.hypatia, 4, private=True)  # a private shelf never leaks a number
        mine = BookClub.objects.create(name="Stargazers")
        hidden = BookClub.objects.create(name="Secret society", is_private=True)
        ClubMember.objects.create(club=mine, user=self.me)
        ClubMember.objects.create(club=mine, user=self.hypatia)
        ClubMember.objects.create(club=hidden, user=self.hypatia)
        self.hypatia.related_user_profile.bio = "word " * 60
        self.hypatia.related_user_profile.save()

        card = self.search("hypatia_reads")[0]
        self.assertEqual(card["counts"], {"books_read": 2, "clubs": 1})
        self.assertEqual(card["shared_clubs"], 1)
        self.assertFalse(card["is_friend"])
        self.assertIsNone(card["friends_since"])
        self.assertLessEqual(len(card["bio"]), 141)
        self.assertTrue(card["bio"].endswith("…"))
        self.assertEqual(set(card), {"id", "username", "profile_pic", "bio", "date_joined", "counts",
                                     "shared_clubs", "is_friend", "friends_since", "relationship"})
        self.assertEqual(card["relationship"], {"status": "none", "request_id": None})

    def test_friends_are_marked(self):
        Friendship.between(self.me, self.homer).save()
        card = self.search("homer")[0]
        self.assertTrue(card["is_friend"])
        self.assertIsNotNone(card["friends_since"])
        self.assertEqual(card["relationship"], {"status": "friends", "request_id": None})

    def test_query_count_does_not_grow_with_results(self):
        for n in range(12):
            u = reader(f"owl_{n}")
            read_books(u, 1)
        with CaptureQueriesContext(connection) as few:
            self.search("owl", limit=2)
        with CaptureQueriesContext(connection) as many:
            self.search("owl", limit=12)
        self.assertEqual(len(few), len(many))
        self.assertLessEqual(len(many), 6)

    @override_settings(REST_FRAMEWORK={
        "DEFAULT_AUTHENTICATION_CLASSES": ["accounts.authentication.SessionAuthentication401"],
        "DEFAULT_THROTTLE_RATES": {"reader-search": "3/min"},
    })
    def test_rate_limited(self):
        from rest_framework.settings import api_settings
        from rest_framework.throttling import ScopedRateThrottle
        original = ScopedRateThrottle.THROTTLE_RATES  # read once at import: point it at the override for now
        ScopedRateThrottle.THROTTLE_RATES = api_settings.DEFAULT_THROTTLE_RATES
        try:
            codes = [self.api.get(SEARCH, {"q": "homer"}).status_code for _ in range(4)]
        finally:
            ScopedRateThrottle.THROTTLE_RATES = original
        self.assertEqual(codes, [200, 200, 200, 429])


class FriendsTests(TestCase):
    def setUp(self):
        self.me = reader("me_myself")
        self.zeno, self.ada, self.stranger = reader("zeno"), reader("Ada"), reader("stranger")
        Friendship.between(self.me, self.zeno).save()
        Friendship.between(self.ada, self.me).save()  # either order
        self.api = APIClient()
        self.api.force_authenticate(self.me)

    def test_your_friends_by_name(self):
        resp = self.api.get(FRIENDS)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual([f["username"] for f in resp.json()], ["Ada", "zeno"])
        self.assertTrue(all(f["is_friend"] for f in resp.json()))

    def test_friendship_goes_both_ways(self):
        self.api.force_authenticate(self.zeno)
        self.assertEqual([f["username"] for f in self.api.get(FRIENDS).json()], ["me_myself"])

    def test_no_friends_yet(self):
        self.api.force_authenticate(self.stranger)
        self.assertEqual(self.api.get(FRIENDS).json(), [])

    def test_signed_out_is_refused(self):
        self.assertEqual(APIClient().get(FRIENDS).status_code, 401)

    def test_a_pair_is_stored_once(self):
        with self.assertRaises(IntegrityError):
            Friendship.between(self.zeno, self.me).save()

    def test_lower_id_first(self):
        with self.assertRaises(IntegrityError):
            Friendship(user_one=max(self.me, self.stranger, key=lambda u: u.pk),
                       user_two=min(self.me, self.stranger, key=lambda u: u.pk)).save()
