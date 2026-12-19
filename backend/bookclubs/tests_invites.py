"""Club invites (bookclubs/invites.py): /api/bookclubs/clubs/<id>/invites/ and /api/bookclubs/invites/."""
from datetime import timedelta

from django.core.cache import cache
from django.db import IntegrityError, connection, transaction
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from library.models import BookClub, ClubMember, Friendship, Notification, User, UserRequest

API = "/api/bookclubs"


def reader(username):
    return User.objects.create_user(username, f"{username}@example.com", "pw-123456!")


def client(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


class InviteTests(TestCase):
    def setUp(self):
        cache.clear()
        self.owner, self.member, self.guest, self.other = (reader(n) for n in ("olga", "milo", "gwen", "otto"))
        self.club = BookClub.objects.create(name="Night Readers", is_private=True)
        ClubMember.objects.create(club=self.club, user=self.owner, is_admin=True)
        ClubMember.objects.create(club=self.club, user=self.member)
        self.as_owner, self.as_member, self.as_guest = client(self.owner), client(self.member), client(self.guest)

    def invite(self, by=None, to=None, club=None):
        return (by or self.as_owner).post(f"{API}/clubs/{(club or self.club).id}/invites/",
                                          {"user_id": (to or self.guest).id}, format="json")

    def answer(self, invite_id, action, by=None):
        return (by or self.as_guest).post(f"{API}/invites/{invite_id}/{action}/")

    # sending

    def test_an_owner_invites(self):
        r = self.invite()
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["reader"]["username"], "gwen")
        invite = UserRequest.objects.get()
        self.assertEqual((invite.kind, invite.club, invite.status), ("club_invite", self.club, "pending"))
        self.assertAlmostEqual(invite.expires_on, timezone.now() + timedelta(days=30), delta=timedelta(minutes=1))
        note = Notification.objects.get()
        self.assertEqual((note.recipient, note.actor, note.kind), (self.guest, self.owner, "club_invite"))

    def test_a_member_invites_unless_owners_only(self):
        self.assertEqual(self.invite(by=self.as_member).status_code, 201)
        self.club.members_can_invite = False
        self.club.save()
        r = self.invite(by=self.as_member, to=self.other)
        self.assertEqual(r.status_code, 403)
        self.assertIn("owners", r.json()["detail"])
        self.assertEqual(self.invite(to=self.other).status_code, 201)  # owners still can

    def test_outsiders_cannot_invite(self):
        public = BookClub.objects.create(name="Open Shelf")
        ClubMember.objects.create(club=public, user=self.owner, is_admin=True)
        self.assertEqual(self.invite(by=client(self.other), club=public).status_code, 403)
        # a private club they're not in doesn't exist for them
        self.assertEqual(self.invite(by=client(self.other)).status_code, 404)

    def test_inviting_twice_or_a_member(self):
        self.invite()
        r = self.invite(by=self.as_member)  # one pending per club and reader, whoever sends it
        self.assertEqual(r.status_code, 400)
        self.assertIn("already been invited", r.json()["detail"])
        r = self.invite(to=self.member)
        self.assertEqual(r.status_code, 400)
        self.assertIn("already a member", r.json()["detail"])
        self.assertEqual(UserRequest.objects.count(), 1)

    def test_one_pending_invite_per_club_in_the_database(self):
        UserRequest.objects.create(kind="club_invite", sender=self.owner, recipient=self.guest, club=self.club)
        with self.assertRaises(IntegrityError), transaction.atomic():
            UserRequest.objects.create(kind="club_invite", sender=self.member, recipient=self.guest, club=self.club)
        with self.assertRaises(IntegrityError), transaction.atomic():
            UserRequest.objects.create(kind="club_invite", sender=self.owner, recipient=self.other)  # no club

    def test_one_sender_can_invite_a_reader_to_two_clubs(self):
        second = BookClub.objects.create(name="Day Readers")
        ClubMember.objects.create(club=second, user=self.owner, is_admin=True)
        self.assertEqual(self.invite().status_code, 201)
        self.assertEqual(self.invite(club=second).status_code, 201)

    def test_invites_and_friend_requests_do_not_collide(self):
        self.as_owner.post("/api/friends/requests/", {"user_id": self.guest.id}, format="json")
        self.assertEqual(self.invite().status_code, 201)

    def test_inviting_someone_who_is_not_there(self):
        self.other.is_active = False
        self.other.save()
        self.assertEqual(self.invite(to=self.other).status_code, 404)
        unnamed = User.objects.create_user("x@example.com", "x@example.com", "pw-123456!")
        self.assertEqual(self.invite(to=unnamed).status_code, 404)

    @override_settings(REST_FRAMEWORK={
        "DEFAULT_AUTHENTICATION_CLASSES": ["accounts.authentication.SessionAuthentication401"],
        "DEFAULT_THROTTLE_RATES": {"club-invite": "2/hour", "reader-search": "60/min", "friend-request": "30/hour"},
    })
    def test_inviting_is_rate_limited(self):
        from rest_framework.settings import api_settings
        from rest_framework.throttling import ScopedRateThrottle
        original = ScopedRateThrottle.THROTTLE_RATES
        ScopedRateThrottle.THROTTLE_RATES = api_settings.DEFAULT_THROTTLE_RATES
        try:
            codes = [self.invite(to=u).status_code for u in (self.guest, self.other, reader("pia"))]
        finally:
            ScopedRateThrottle.THROTTLE_RATES = original
        self.assertEqual(codes, [201, 201, 429])

    # answering

    def test_accepting_joins_the_club(self):
        invite_id = self.invite(by=self.as_member).json()["id"]
        r = self.answer(invite_id, "accept")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["club_id"], self.club.id)
        self.assertTrue(ClubMember.objects.filter(club=self.club, user=self.guest, is_admin=False).exists())
        told = Notification.objects.get(recipient=self.member)
        self.assertEqual((told.kind, told.actor), ("club_invite_accepted", self.guest))
        self.assertIsNotNone(Notification.objects.get(recipient=self.guest).read_on)
        self.assertEqual(self.as_guest.get(f"{API}/clubs/{self.club.id}/").status_code, 200)

    def test_declining(self):
        invite_id = self.invite().json()["id"]
        self.assertEqual(self.answer(invite_id, "decline").status_code, 200)
        self.assertFalse(ClubMember.objects.filter(club=self.club, user=self.guest).exists())
        self.assertFalse(Notification.objects.filter(recipient=self.owner).exists())  # nobody is told
        r = self.invite(by=self.as_member)
        self.assertEqual(r.status_code, 400)
        self.assertIn("few days", r.json()["detail"])
        UserRequest.objects.filter(id=invite_id).update(responded_on=timezone.now() - timedelta(days=8))
        self.assertEqual(self.invite(by=self.as_member).status_code, 201)

    def test_only_the_invited_reader_answers(self):
        invite_id = self.invite().json()["id"]
        self.assertEqual(self.answer(invite_id, "accept", by=client(self.other)).status_code, 404)
        self.assertEqual(self.answer(invite_id, "accept", by=self.as_owner).status_code, 404)

    def test_answering_twice(self):
        invite_id = self.invite().json()["id"]
        self.answer(invite_id, "accept")
        self.assertEqual(self.answer(invite_id, "decline").status_code, 400)
        self.assertTrue(ClubMember.objects.filter(club=self.club, user=self.guest).exists())

    def test_an_expired_invite(self):
        invite_id = self.invite().json()["id"]
        UserRequest.objects.filter(id=invite_id).update(expires_on=timezone.now() - timedelta(minutes=1))
        r = self.answer(invite_id, "accept")
        self.assertEqual(r.status_code, 400)
        self.assertIn("expired", r.json()["detail"])
        self.assertEqual(UserRequest.objects.get(id=invite_id).status, "expired")
        self.assertEqual(self.as_guest.get(f"{API}/invites/").json(), [])
        self.assertEqual(self.invite().status_code, 201)  # and they can be invited again

    # taking back

    def test_cancelling(self):
        invite_id = self.invite(by=self.as_member).json()["id"]
        self.assertEqual(self.as_member.delete(f"{API}/clubs/{self.club.id}/invites/{invite_id}/").status_code, 204)
        self.assertFalse(Notification.objects.exists())
        self.assertEqual(UserRequest.objects.get().status, "cancelled")
        self.assertEqual(self.invite().status_code, 201)

    def test_who_can_cancel(self):
        invite_id = self.invite(by=self.as_member).json()["id"]
        third = reader("tess")
        ClubMember.objects.create(club=self.club, user=third)
        self.assertEqual(client(third).delete(f"{API}/clubs/{self.club.id}/invites/{invite_id}/").status_code, 403)
        self.assertEqual(self.as_owner.delete(f"{API}/clubs/{self.club.id}/invites/{invite_id}/").status_code, 204)

    # joining

    def test_a_private_club_needs_an_invite(self):
        self.assertEqual(self.as_guest.post(f"{API}/clubs/{self.club.id}/join/").status_code, 403)
        self.invite()
        self.assertEqual(self.as_guest.post(f"{API}/clubs/{self.club.id}/join/").status_code, 201)
        self.assertEqual(UserRequest.objects.get().status, "accepted")
        self.assertTrue(Notification.objects.filter(recipient=self.owner, kind="club_invite_accepted").exists())

    def test_joining_a_public_club_accepts_the_invite(self):
        self.club.is_private = False
        self.club.save()
        self.invite()
        self.assertEqual(self.as_guest.post(f"{API}/clubs/{self.club.id}/join/").status_code, 201)
        self.assertEqual(UserRequest.objects.get().status, "accepted")
        self.assertEqual(self.as_guest.get(f"{API}/invites/").json(), [])

    # lists

    def test_my_invites_show_the_club_but_not_its_posts(self):
        self.invite()
        mine = self.as_guest.get(f"{API}/invites/").json()
        self.assertEqual(len(mine), 1)
        self.assertEqual(mine[0]["club"], {"id": self.club.id, "name": "Night Readers", "club_image": None,
                                           "is_private": True, "member_count": 2, "book_title": None})
        self.assertEqual(mine[0]["sender"]["username"], "olga")
        self.assertEqual(self.as_guest.get(f"{API}/clubs/{self.club.id}/posts/").status_code, 404)

    def test_sent_invites(self):
        self.invite(to=self.guest)
        self.invite(by=self.as_member, to=self.other)
        everyone = self.as_owner.get(f"{API}/clubs/{self.club.id}/invites/").json()
        self.assertEqual(sorted(i["reader"]["username"] for i in everyone), ["gwen", "otto"])
        theirs = self.as_member.get(f"{API}/clubs/{self.club.id}/invites/").json()
        self.assertEqual([i["reader"]["username"] for i in theirs], ["otto"])
        self.assertEqual(self.as_guest.get(f"{API}/clubs/{self.club.id}/invites/").status_code, 404)

    def test_candidates(self):
        Friendship.between(self.owner, self.guest).save()
        Friendship.between(self.owner, self.member).save()
        friends = self.as_owner.get(f"{API}/clubs/{self.club.id}/invites/candidates/").json()
        self.assertEqual({(c["username"], c["club_status"]) for c in friends}, {("gwen", "none"), ("milo", "member")})
        self.invite()
        found = self.as_owner.get(f"{API}/clubs/{self.club.id}/invites/candidates/", {"q": "gwen"}).json()
        self.assertEqual([(c["username"], c["club_status"]) for c in found], [("gwen", "invited")])

    def test_the_invite_notification(self):
        invite_id = self.invite().json()["id"]
        note = self.as_guest.get("/api/notifications/").json()["results"][0]
        self.assertEqual(note["kind"], "club_invite")
        self.assertEqual(note["club"], {"id": self.club.id, "name": "Night Readers", "club_image": None})
        self.assertEqual(note["request"], {"id": invite_id, "status": "pending"})
        UserRequest.objects.filter(id=invite_id).update(expires_on=timezone.now() - timedelta(minutes=1))
        note = self.as_guest.get("/api/notifications/").json()["results"][0]
        self.assertEqual(note["request"]["status"], "expired")

    def test_my_invites_query_count_stays_flat(self):
        for i in range(8):
            club = BookClub.objects.create(name=f"Club {i}")
            ClubMember.objects.create(club=club, user=self.owner, is_admin=True)
            self.invite(club=club)
        with CaptureQueriesContext(connection) as queries:
            self.as_guest.get(f"{API}/invites/")
        few = len(queries)
        for i in range(8, 12):
            club = BookClub.objects.create(name=f"Club {i}")
            ClubMember.objects.create(club=club, user=self.owner, is_admin=True)
            self.invite(club=club)
        with CaptureQueriesContext(connection) as queries:
            self.as_guest.get(f"{API}/invites/")
        self.assertEqual(len(queries), few)
