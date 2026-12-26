"""New announcements notify the club's other members (#75) and come down on their own (#76)."""
from datetime import timedelta

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from bookclubs.notify import notify_club

from library.models import Announcement, BookClub, ClubMember, Notification, User

API = "/api/bookclubs"


def reader(username):
    return User.objects.create_user(username, f"{username}@example.com", "pw-123456!")


def client(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


class AnnouncementNotificationTests(TestCase):
    def setUp(self):
        self.owner, self.co_owner, self.member, self.outsider = (
            reader(n) for n in ("olga", "cleo", "milo", "otto"))
        self.club = BookClub.objects.create(name="Night Readers")
        ClubMember.objects.create(club=self.club, user=self.owner, is_admin=True)
        ClubMember.objects.create(club=self.club, user=self.co_owner, is_admin=True)
        ClubMember.objects.create(club=self.club, user=self.member)

    def post(self, by=None, club=None, title="Meeting moved to Thursday"):
        return client(by or self.owner).post(f"{API}/clubs/{(club or self.club).id}/announcements/create/",
                                             {"title": title, "content": "Same place, 7pm."}, format="json")

    def notes_for(self, user):
        return client(user).get("/api/notifications/").json()

    def test_every_other_member_hears_about_it(self):
        self.assertEqual(self.post().status_code, 201)
        notes = Notification.objects.filter(kind="announcement")
        self.assertEqual({n.recipient for n in notes}, {self.co_owner, self.member})
        self.assertTrue(all(n.actor == self.owner for n in notes))

    def test_the_poster_and_outsiders_do_not(self):
        self.post()
        for user in (self.owner, self.outsider):
            self.assertEqual(self.notes_for(user)["results"], [])

    def test_the_note_carries_the_club_and_title(self):
        self.post()
        body = self.notes_for(self.member)
        self.assertEqual(body["unread"], 1)
        note = body["results"][0]
        announcement = Announcement.objects.get()
        self.assertEqual(note["kind"], "announcement")
        self.assertEqual(note["actor"]["username"], "olga")
        self.assertEqual(note["club"], {"id": self.club.id, "name": "Night Readers", "club_image": None})
        self.assertEqual(note["announcement"], {"id": announcement.id, "title": "Meeting moved to Thursday",
                                                "club_muted": False})
        self.assertIsNone(note["request"])

    def test_inactive_members_are_skipped(self):
        self.member.is_active = False
        self.member.save()
        self.post()
        self.assertEqual(list(Notification.objects.values_list("recipient__username", flat=True)), ["cleo"])

    def test_editing_does_not_notify_again(self):
        self.post()
        announcement = Announcement.objects.get()
        r = client(self.owner).patch(f"{API}/announcements/{announcement.id}/update/", {"is_pinned": True},
                                     format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(Notification.objects.count(), 2)

    def test_deleting_takes_the_notes_with_it(self):
        self.post()
        announcement = Announcement.objects.get()
        client(self.owner).delete(f"{API}/announcements/{announcement.id}/delete/")
        self.assertEqual(Notification.objects.count(), 0)
        self.assertEqual(self.notes_for(self.member)["unread"], 0)

    def test_leaving_the_club_hides_its_announcements(self):
        self.post()
        ClubMember.objects.filter(club=self.club, user=self.member).delete()
        body = self.notes_for(self.member)
        self.assertEqual((body["unread"], body["results"]), (0, []))

    def test_only_owners_can_post_so_members_notify_nobody(self):
        self.assertEqual(self.post(by=self.member).status_code, 403)
        self.assertEqual(Notification.objects.count(), 0)

    def test_one_insert_however_big_the_club(self):
        for i in range(25):
            ClubMember.objects.create(club=self.club, user=reader(f"reader{i}"))
        with CaptureQueriesContext(connection) as queries:
            self.post()
        inserts = [q for q in queries.captured_queries if 'INSERT INTO "library_notification"' in q["sql"]]
        self.assertEqual(len(inserts), 1)
        self.assertEqual(Notification.objects.count(), 27)

    def test_reading_the_list_stays_flat(self):
        self.post()
        self.post(title="Next book: Middlemarch")
        with CaptureQueriesContext(connection) as few:
            self.notes_for(self.member)
        for i in range(5):
            self.post(title=f"Note {i}")
        with CaptureQueriesContext(connection) as many:
            self.notes_for(self.member)
        self.assertEqual(len(few), len(many))


class AnnouncementExpiryTests(TestCase):
    """Announcements come down on their own (#76)."""

    def setUp(self):
        self.owner, self.member = reader("olga"), reader("milo")
        self.club = BookClub.objects.create(name="Night Readers")
        ClubMember.objects.create(club=self.club, user=self.owner, is_admin=True)
        ClubMember.objects.create(club=self.club, user=self.member)

    def make(self, title, expires_in=None, pinned=False):
        expires_on = timezone.now() + expires_in if expires_in is not None else None
        a = Announcement.objects.create(club=self.club, created_by=self.owner, title=title, content="…",
                                        expires_on=expires_on, is_pinned=pinned)
        notify_club(a.club_id, a.created_by_id, "announcement", announcement=a)
        return a

    def board(self, user=None, past=False):
        url = f"{API}/clubs/{self.club.id}/announcements/" + ("?past=1" if past else "")
        return client(user or self.member).get(url)

    def titles(self, response):
        body = response.json()
        return [a["title"] for a in (body["results"] if isinstance(body, dict) else body)]

    def test_the_board_hides_expired_ones(self):
        self.make("Forever")
        self.make("Next week", timedelta(days=7))
        self.make("Yesterday", timedelta(days=-1))
        self.assertEqual(sorted(self.titles(self.board())), ["Forever", "Next week"])

    def test_pinned_ones_stay_up_past_their_time(self):
        self.make("Pinned and old", timedelta(days=-3), pinned=True)
        self.assertEqual(self.titles(self.board()), ["Pinned and old"])

    def test_owners_see_past_ones_newest_first(self):
        self.make("Live", timedelta(days=2))
        self.make("Long gone", timedelta(days=-9))
        self.make("Just gone", timedelta(hours=-1))
        self.assertEqual(self.titles(self.board(self.owner, past=True)), ["Just gone", "Long gone"])

    def test_members_cannot_see_past_ones(self):
        self.make("Long gone", timedelta(days=-9))
        self.assertEqual(self.board(past=True).status_code, 403)

    def test_the_club_page_skips_expired_ones(self):
        self.make("Live")
        self.make("Gone", timedelta(minutes=-5))
        r = client(self.member).get(f"{API}/clubs/{self.club.id}/")
        self.assertEqual([a["title"] for a in r.json()["announcements"]], ["Live"])

    def test_posting_with_an_expiry(self):
        when = timezone.now() + timedelta(days=3)
        r = client(self.owner).post(f"{API}/clubs/{self.club.id}/announcements/create/",
                                    {"title": "Snacks", "content": "Bring some.", "expires_on": when.isoformat()},
                                    format="json")
        self.assertEqual(r.status_code, 201)
        self.assertAlmostEqual(Announcement.objects.get().expires_on, when, delta=timedelta(seconds=1))

    def test_the_time_must_be_ahead_and_within_a_year(self):
        url = f"{API}/clubs/{self.club.id}/announcements/create/"
        for when in (timezone.now() - timedelta(minutes=1), timezone.now() + timedelta(days=400)):
            r = client(self.owner).post(url, {"title": "x", "content": "y", "expires_on": when.isoformat()},
                                        format="json")
            self.assertEqual(r.status_code, 400)
            self.assertIn("expires_on", r.json())
        self.assertFalse(Announcement.objects.exists())

    def test_putting_one_back_up(self):
        gone = self.make("Gone", timedelta(days=-2))
        r = client(self.owner).patch(f"{API}/announcements/{gone.id}/update/",
                                     {"expires_on": (timezone.now() + timedelta(days=7)).isoformat()}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.titles(self.board()), ["Gone"])
        r = client(self.owner).patch(f"{API}/announcements/{gone.id}/update/", {"expires_on": None}, format="json")
        self.assertIsNone(r.json()["expires_on"])

    def test_taking_one_down_moves_it_to_the_past(self):
        up = self.make("Pinned", timedelta(days=5), pinned=True)
        self.assertEqual(client(self.member).post(f"{API}/announcements/{up.id}/take-down/").status_code, 403)
        r = client(self.owner).post(f"{API}/announcements/{up.id}/take-down/")
        self.assertEqual(r.status_code, 200)
        self.assertFalse(r.json()["is_pinned"])
        self.assertEqual(self.titles(self.board()), [])
        self.assertEqual(self.titles(self.board(self.owner, past=True)), ["Pinned"])
        self.assertEqual(client(self.member).get("/api/notifications/").json()["unread"], 0)

    def test_the_board_holds_nine(self):
        for i in range(9):
            self.make(f"Note {i}", timedelta(days=2) if i % 2 else None, pinned=i == 0)
        gone = self.make("Gone", timedelta(days=-1))
        url = f"{API}/clubs/{self.club.id}/announcements/create/"
        r = client(self.owner).post(url, {"title": "Tenth", "content": "…"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("holds 9", str(r.json()))
        # putting one back up needs room too
        r = client(self.owner).patch(f"{API}/announcements/{gone.id}/update/", {"expires_on": None}, format="json")
        self.assertEqual(r.status_code, 400)
        # editing one that's up is fine
        up = Announcement.objects.get(title="Note 3")
        r = client(self.owner).patch(f"{API}/announcements/{up.id}/update/", {"title": "Note three"}, format="json")
        self.assertEqual(r.status_code, 200)
        # take one down and there's room again
        client(self.owner).post(f"{API}/announcements/{up.id}/take-down/")
        r = client(self.owner).post(url, {"title": "Tenth", "content": "…"}, format="json")
        self.assertEqual(r.status_code, 201)

    def test_its_notification_goes_when_it_comes_down(self):
        self.make("Gone", timedelta(minutes=-1))
        self.make("Live", timedelta(days=1))
        body = client(self.member).get("/api/notifications/").json()
        self.assertEqual([n["announcement"]["title"] for n in body["results"]], ["Live"])
        self.assertEqual(body["unread"], 1)
