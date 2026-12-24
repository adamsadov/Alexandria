"""Muting a club (#81): no announcement notifications from it, still a member (bookclubs/mute.py)."""
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from library.models import BookClub, ClubMember, Notification

from .tests_announcements import API, client, reader


class MuteTests(TestCase):
    def setUp(self):
        self.owner, self.milo, self.nina, self.otto = (reader(n) for n in ("olga", "milo", "nina", "otto"))
        self.club = BookClub.objects.create(name="Night Readers")
        ClubMember.objects.create(club=self.club, user=self.owner, is_admin=True)
        for user in (self.milo, self.nina):
            ClubMember.objects.create(club=self.club, user=user)
        self.url = f"{API}/clubs/{self.club.id}/mute/"

    def mute(self, user, until="forever"):
        return client(user).post(self.url, {"until": until}, format="json")

    def announce(self):
        r = client(self.owner).post(f"{API}/clubs/{self.club.id}/announcements/create/",
                                    {"title": "Hello", "content": "…"}, format="json")
        self.assertEqual(r.status_code, 201)

    def heard(self):
        return set(Notification.objects.filter(kind="announcement").values_list("recipient__username", flat=True))

    def detail(self, user):
        return client(user).get(f"{API}/clubs/{self.club.id}/").json()["viewer_mute"]

    def listed(self, user):
        data = client(user).get(f"{API}/clubs/").json()
        return next(c for c in data if c["id"] == self.club.id)["is_muted"]

    def test_muting_stops_announcements_for_you_only(self):
        r = self.mute(self.milo)
        self.assertEqual((r.status_code, r.json()), (200, {"mute": {"until": None}}))
        self.announce()
        self.assertEqual(self.heard(), {"nina"})
        self.assertEqual(self.detail(self.milo), {"until": None})
        self.assertIsNone(self.detail(self.nina))
        self.assertEqual((self.listed(self.milo), self.listed(self.nina)), (True, False))

    def test_unmuting_brings_them_back(self):
        self.mute(self.milo)
        self.assertEqual(client(self.milo).delete(self.url).json(), {"mute": None})
        self.announce()
        self.assertEqual(self.heard(), {"milo", "nina"})
        self.assertFalse(self.listed(self.milo))

    def test_a_week_ends_by_itself(self):
        self.assertIsNotNone(self.mute(self.milo, "week").json()["mute"]["until"])
        until = ClubMember.objects.get(user=self.milo).muted_until
        self.assertAlmostEqual(until, timezone.now() + timedelta(days=7), delta=timedelta(minutes=1))
        ClubMember.objects.filter(user=self.milo).update(muted_until=timezone.now() - timedelta(seconds=1))
        self.assertIsNone(self.detail(self.milo))
        self.assertFalse(self.listed(self.milo))
        self.announce()
        self.assertIn("milo", self.heard())

    def test_only_members_and_known_choices(self):
        self.assertEqual(self.mute(self.otto).status_code, 404)
        self.assertEqual(self.mute(self.milo, "never").status_code, 400)

    def test_what_already_arrived_stays_and_says_so(self):
        self.announce()
        self.mute(self.milo)
        body = client(self.milo).get("/api/notifications/").json()
        self.assertEqual([n["announcement"]["club_muted"] for n in body["results"]], [True])

    def test_notifications_about_you_still_arrive(self):
        self.mute(self.owner)
        invite = client(self.owner).post(f"{API}/clubs/{self.club.id}/invites/", {"user_id": self.otto.id},
                                         format="json")
        self.assertEqual(invite.status_code, 201, invite.content)
        client(self.otto).post(f"{API}/clubs/{self.club.id}/join/")
        self.assertTrue(Notification.objects.filter(recipient=self.owner, kind="club_invite_accepted").exists())

    def test_leaving_and_rejoining_clears_it(self):
        self.mute(self.milo)
        client(self.milo).post(f"{API}/clubs/{self.club.id}/leave/")
        client(self.milo).post(f"{API}/clubs/{self.club.id}/join/")
        self.assertIsNone(self.detail(self.milo))
