"""New announcements notify the club's other members (#75)."""
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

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
        self.assertEqual(note["announcement"], {"id": announcement.id, "title": "Meeting moved to Thursday"})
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
