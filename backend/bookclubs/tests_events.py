"""Club events (#61): who sees and runs them, their links, notifications and .ics files (bookclubs/events.py)."""
from datetime import date, datetime, timedelta, timezone as tz

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from bookclubs.events import _fold
from library.models import (
    Book, BookClub, ClubEvent, ClubEventLink, ClubMember, Notification, ReadingSchedule, ScheduleMilestone,
)

from .tests_announcements import API, client, reader


class EventCase(TestCase):
    def setUp(self):
        self.owner, self.cleo, self.milo, self.otto = (reader(n) for n in ("olga", "cleo", "milo", "otto"))
        self.club = BookClub.objects.create(name="Night Readers")
        for user in (self.owner, self.cleo):
            ClubMember.objects.create(club=self.club, user=user, is_admin=True)
        ClubMember.objects.create(club=self.club, user=self.milo)
        self.url = f"{API}/clubs/{self.club.id}/events/"
        self.soon = timezone.now().replace(microsecond=0) + timedelta(days=3)

    def add(self, by=None, **draft):
        body = {"title": "Discussion night", "starts_at": self.soon.isoformat(), **draft}
        return client(by or self.owner).post(self.url, body, format="json")

    def stop(self, club=None):
        book, _ = Book.objects.get_or_create(book_id="OL1W", defaults={"title": "Dune"})
        schedule = ReadingSchedule.objects.create(club=club or self.club, book=book, start_date=date(2027, 1, 1),
                                                  end_date=date(2027, 2, 1))
        return ScheduleMilestone.objects.create(schedule=schedule, title="Part one", target_date=date(2027, 1, 10))


class EventTests(EventCase):
    def test_owners_and_co_owners_add_events(self):
        stop = self.stop()
        r = self.add(by=self.cleo, description="Bring a snack.", milestone=stop.id,
                     links=[{"label": "Agenda", "url": "https://docs.google.com/document/d/1"},
                            {"url": "https://example.com/notes.pdf"}])
        self.assertEqual(r.status_code, 201, r.content)
        body = r.json()
        self.assertEqual([(x["label"], x["url"]) for x in body["links"]],
                         [("Agenda", "https://docs.google.com/document/d/1"), ("", "https://example.com/notes.pdf")])
        self.assertEqual(body["stop"], {"id": stop.id, "title": "Part one", "target_date": "2027-01-10"})
        self.assertEqual(body["created_by_username"], "cleo")

    def test_members_read_and_cannot_write(self):
        event = self.add().json()["id"]
        milo = client(self.milo)
        self.assertEqual([e["id"] for e in milo.get(self.url).json()], [event])
        self.assertEqual(self.add(by=self.milo).status_code, 403)
        self.assertEqual(milo.patch(f"{self.url}{event}/", {"links": []}, format="json").status_code, 403)
        self.assertEqual(milo.delete(f"{self.url}{event}/").status_code, 403)

    def test_a_private_clubs_events_are_for_its_members(self):
        event = self.add().json()["id"]
        otto = client(self.otto)
        self.assertEqual(otto.get(self.url).status_code, 200)
        BookClub.objects.filter(id=self.club.id).update(is_private=True)
        for path in ("", f"{event}/", f"{event}/calendar/"):
            self.assertEqual(otto.get(self.url + path).status_code, 404, path)
        self.assertEqual(client(self.milo).get(self.url).status_code, 200)

    def test_an_owner_of_one_club_cannot_touch_anothers(self):
        event = self.add().json()["id"]
        other = BookClub.objects.create(name="Elsewhere")
        ClubMember.objects.create(club=other, user=self.otto, is_admin=True)
        url = f"{API}/clubs/{other.id}/events/{event}/"
        self.assertEqual(client(self.otto).patch(url, {"title": "Mine"}, format="json").status_code, 404)
        self.assertEqual(client(self.otto).delete(url).status_code, 404)

    def test_only_web_links(self):
        for url in ("javascript:alert(1)", "ftp://example.com/a.pdf", "data:text/html,hi", "notes.pdf"):
            self.assertEqual(self.add(links=[{"url": url}]).status_code, 400, url)
        self.assertEqual(self.add(links=[{"url": f"https://example.com/{i}"} for i in range(9)]).status_code, 400)
        self.assertFalse(ClubEvent.objects.exists())

    def test_a_stop_has_to_be_this_clubs(self):
        stop = self.stop(BookClub.objects.create(name="Elsewhere"))
        self.assertEqual(self.add(milestone=stop.id).status_code, 400)

    def test_changing_one_replaces_its_links_only_when_sent(self):
        event = self.add(links=[{"label": "Old", "url": "https://example.com/old"}]).json()["id"]
        owner = client(self.owner)
        r = owner.patch(f"{self.url}{event}/", {"title": "Book night"}, format="json").json()
        self.assertEqual((r["title"], len(r["links"])), ("Book night", 1))
        r = owner.patch(f"{self.url}{event}/", {"links": [{"label": "New", "url": "https://example.com/new"}]},
                        format="json").json()
        self.assertEqual([x["label"] for x in r["links"]], ["New"])
        self.assertEqual(ClubEventLink.objects.count(), 1)

    def test_new_events_are_ahead_and_past_ones_can_still_be_changed(self):
        past = timezone.now() - timedelta(days=1)
        self.assertEqual(self.add(starts_at=past.isoformat()).status_code, 400)
        event = ClubEvent.objects.create(club=self.club, title="Kick-off", starts_at=past)
        owner, url = client(self.owner), f"{self.url}{event.id}/"
        r = owner.patch(url, {"starts_at": past.isoformat(), "description": "Notes are up."}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        r = owner.patch(url, {"starts_at": (past - timedelta(days=1)).isoformat()}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_events_outlast_the_schedule(self):
        stop = self.stop()
        event = self.add(milestone=stop.id).json()["id"]
        stop.schedule.delete()
        self.assertIsNone(client(self.owner).get(f"{self.url}{event}/").json()["stop"])

    def test_listing_does_not_query_per_event(self):
        def queries():
            with CaptureQueriesContext(connection, ) as seen:
                client(self.milo).get(self.url)
            return len(seen)
        self.add(links=[{"url": "https://example.com/a"}])
        one = queries()
        for i in range(4):
            self.add(title=f"Night {i}", links=[{"url": "https://example.com/a"}])
        self.assertEqual(queries(), one)


class EventNotificationTests(EventCase):
    def notes(self, user):
        return client(user).get("/api/notifications/").json()

    def test_the_other_members_hear_about_a_new_one(self):
        ClubMember.objects.filter(user=self.cleo).update(muted_until=timezone.now() + timedelta(days=1))
        event = self.add().json()["id"]
        note, = self.notes(self.milo)["results"]
        self.assertEqual((note["kind"], note["actor"]["username"], note["club"]["id"]),
                         ("club_event", "olga", self.club.id))
        self.assertEqual((note["event"]["id"], note["event"]["title"], note["event"]["club_muted"]),
                         (event, "Discussion night", False))
        for user in (self.owner, self.cleo, self.otto):
            self.assertEqual(self.notes(user)["unread"], 0)

    def test_changing_one_says_nothing_new(self):
        event = self.add().json()["id"]
        client(self.owner).patch(f"{self.url}{event}/", {"title": "Book night"}, format="json")
        self.assertEqual(Notification.objects.filter(recipient=self.milo).count(), 1)

    def test_gone_after_leaving_or_deleting(self):
        first, second = self.add().json()["id"], self.add().json()["id"]
        client(self.owner).delete(f"{self.url}{first}/")
        self.assertEqual([n["event"]["id"] for n in self.notes(self.milo)["results"]], [second])
        ClubMember.objects.filter(user=self.milo).delete()
        self.assertEqual(self.notes(self.milo), {"unread": 0, "results": []})


class EventCalendarTests(EventCase):
    def test_the_file(self):
        event = ClubEvent.objects.create(club=self.club, title="Tea, cake; Dune", description="Line one\nLine two",
                                         starts_at=datetime(2027, 1, 10, 19, 30, tzinfo=tz.utc))
        ClubEventLink.objects.create(event=event, label="Agenda", url="https://example.com/a")
        r = client(self.milo).get(f"{self.url}{event.id}/calendar/")
        self.assertEqual(r["Content-Type"], "text/calendar; charset=utf-8")
        self.assertEqual(r["Content-Disposition"], 'attachment; filename="tea-cake-dune.ics"')
        raw = r.content.decode()
        self.assertTrue(all(len(line.encode()) <= 75 for line in raw.split("\r\n")))
        text = raw.replace("\r\n ", "")
        for line in ("DTSTART:20270110T193000Z", "DTEND:20270110T203000Z",
                     "SUMMARY:Tea\\, cake\\; Dune (Night Readers)", f"UID:club-event-{event.id}@alexandria"):
            self.assertIn(line + "\r\n", text)
        self.assertIn("DESCRIPTION:Line one\\nLine two\\n\\nAgenda: https://example.com/a", text)

    def test_text_cannot_add_lines_of_its_own(self):
        event = ClubEvent.objects.create(club=self.club, title="x", starts_at=self.soon,
                                         description="a\r\nEND:VEVENT\rBEGIN:VEVENT\nb")
        lines = client(self.milo).get(f"{self.url}{event.id}/calendar/").content.decode().split("\r\n")
        self.assertEqual((lines.count("BEGIN:VEVENT"), lines.count("END:VEVENT")), (1, 1))

    def test_folding_keeps_letters_whole(self):
        line = "SUMMARY:" + "é📚" * 40
        folded = _fold(line)
        self.assertEqual(folded.replace("\r\n ", ""), line)
        self.assertTrue(all(len(part.encode()) <= 75 for part in folded.split("\r\n")))
