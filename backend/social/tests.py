"""Friend requests (/api/friends/) and notifications (/api/notifications/)."""
from datetime import timedelta

from django.core.cache import cache
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from library.models import Friendship, Notification, RequestStatus, User, UserRequest

REQUESTS = "/api/friends/requests/"
NOTES = "/api/notifications/"


def reader(username):
    return User.objects.create_user(username, f"{username}@example.com", "pw-123456!")


def friends(a, b):
    pair = Friendship.between(a, b)
    return Friendship.objects.filter(user_one_id=pair.user_one_id, user_two_id=pair.user_two_id).exists()


class FriendRequestTests(TestCase):
    def setUp(self):
        cache.clear()
        self.ann, self.ben, self.cy = reader("ann"), reader("ben"), reader("cy")
        self.as_ann, self.as_ben = APIClient(), APIClient()
        self.as_ann.force_authenticate(self.ann)
        self.as_ben.force_authenticate(self.ben)

    def ask(self, client=None, to=None):
        return (client or self.as_ann).post(REQUESTS, {"user_id": (to or self.ben).id}, format="json")

    def act(self, client, request_id, action):
        return client.post(f"{REQUESTS}{request_id}/{action}/")

    def stand(self, client, other):
        return client.get(f"/api/friends/with/{other.id}/").json()

    # sending

    def test_sending_a_request(self):
        r = self.ask()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["status"], "request_sent")
        request = UserRequest.objects.get()
        self.assertEqual(r.json()["request_id"], request.id)
        self.assertEqual((request.sender, request.recipient, request.status), (self.ann, self.ben, "pending"))
        self.assertEqual(self.stand(self.as_ben, self.ann), {"status": "request_received", "request_id": request.id})
        self.assertFalse(friends(self.ann, self.ben))

    def test_the_recipient_is_notified(self):
        self.ask()
        note = Notification.objects.get()
        self.assertEqual((note.recipient, note.actor, note.kind), (self.ben, self.ann, "friend_request"))

    def test_asking_twice(self):
        self.ask()
        r = self.ask()
        self.assertEqual(r.status_code, 400)
        self.assertIn("already asked", r.json()["detail"])
        self.assertEqual(UserRequest.objects.count(), 1)
        self.assertEqual(Notification.objects.count(), 1)

    def test_asking_yourself(self):
        r = self.ask(to=self.ann)
        self.assertEqual(r.status_code, 400)
        self.assertFalse(UserRequest.objects.exists())

    def test_asking_a_friend(self):
        Friendship.between(self.ann, self.ben).save()
        r = self.ask()
        self.assertEqual(r.status_code, 400)
        self.assertIn("already friends", r.json()["detail"])

    def test_asking_someone_who_is_not_there(self):
        self.cy.is_active = False
        self.cy.save()
        self.assertEqual(self.ask(to=self.cy).status_code, 404)
        self.assertEqual(self.as_ann.post(REQUESTS, {"user_id": 99999}, format="json").status_code, 404)
        unnamed = User.objects.create_user("x@example.com", "x@example.com", "pw-123456!")
        self.assertEqual(self.ask(to=unnamed).status_code, 404)

    def test_crossed_requests_make_friends(self):
        self.ask()
        r = self.ask(self.as_ben, self.ann)
        self.assertEqual(r.json(), {"status": "friends", "request_id": None})
        self.assertTrue(friends(self.ann, self.ben))
        self.assertEqual(UserRequest.objects.get().status, "accepted")
        self.assertEqual(UserRequest.objects.count(), 1)
        # Ann asked first, so she's the one told it went through
        self.assertTrue(Notification.objects.filter(recipient=self.ann, kind="friend_accepted").exists())

    def test_signed_out(self):
        self.assertEqual(APIClient().post(REQUESTS, {"user_id": self.ben.id}, format="json").status_code, 401)
        self.assertEqual(APIClient().get(REQUESTS).status_code, 401)

    @override_settings(REST_FRAMEWORK={
        "DEFAULT_AUTHENTICATION_CLASSES": ["accounts.authentication.SessionAuthentication401"],
        "DEFAULT_THROTTLE_RATES": {"friend-request": "2/hour", "reader-search": "60/min"},
    })
    def test_sending_is_rate_limited(self):
        from rest_framework.settings import api_settings
        from rest_framework.throttling import ScopedRateThrottle
        original = ScopedRateThrottle.THROTTLE_RATES  # read once at import: point it at the override for now
        ScopedRateThrottle.THROTTLE_RATES = api_settings.DEFAULT_THROTTLE_RATES
        try:
            codes = [self.ask(to=u).status_code for u in (self.ben, self.cy, reader("dee"))]
        finally:
            ScopedRateThrottle.THROTTLE_RATES = original
        self.assertEqual(codes, [200, 200, 429])
        self.assertEqual(self.as_ann.get(REQUESTS).status_code, 200)  # looking isn't limited

    # answering

    def test_accepting(self):
        request_id = self.ask().json()["request_id"]
        r = self.act(self.as_ben, request_id, "accept")
        self.assertEqual(r.json(), {"status": "friends", "request_id": None})
        self.assertTrue(friends(self.ann, self.ben))
        self.assertEqual(self.stand(self.as_ann, self.ben)["status"], "friends")
        told = Notification.objects.get(recipient=self.ann)
        self.assertEqual((told.kind, told.actor), ("friend_accepted", self.ben))
        # Ben's notification about the request is answered, so it isn't news any more
        self.assertIsNotNone(Notification.objects.get(recipient=self.ben).read_on)
        friends_list = self.as_ann.get("/api/auth/friends/").json()
        self.assertEqual([f["username"] for f in friends_list], ["ben"])

    def test_only_the_recipient_can_accept(self):
        request_id = self.ask().json()["request_id"]
        self.assertEqual(self.act(self.as_ann, request_id, "accept").status_code, 404)
        as_cy = APIClient()
        as_cy.force_authenticate(self.cy)
        self.assertEqual(self.act(as_cy, request_id, "accept").status_code, 404)
        self.assertFalse(friends(self.ann, self.ben))

    def test_answering_twice(self):
        request_id = self.ask().json()["request_id"]
        self.act(self.as_ben, request_id, "accept")
        r = self.act(self.as_ben, request_id, "decline")
        self.assertEqual(r.status_code, 400)
        self.assertTrue(friends(self.ann, self.ben))

    def test_an_unknown_action(self):
        request_id = self.ask().json()["request_id"]
        self.assertEqual(self.act(self.as_ben, request_id, "ignore").status_code, 404)

    def test_declining_is_quiet(self):
        request_id = self.ask().json()["request_id"]
        r = self.act(self.as_ben, request_id, "decline")
        self.assertEqual(r.json(), {"status": "none", "request_id": None})
        self.assertFalse(friends(self.ann, self.ben))
        self.assertFalse(Notification.objects.filter(recipient=self.ann).exists())
        # to Ann it still reads "Requested", and asking again changes nothing
        self.assertEqual(self.stand(self.as_ann, self.ben), {"status": "request_sent", "request_id": request_id})
        self.assertEqual([o["id"] for o in self.as_ann.get(REQUESTS).json()["outgoing"]], [request_id])
        self.assertEqual(self.ask().status_code, 400)
        self.assertEqual(self.as_ben.get(REQUESTS).json()["incoming"], [])

    def test_cancelling_a_declined_request_then_asking_too_soon(self):
        request_id = self.ask().json()["request_id"]
        self.act(self.as_ben, request_id, "decline")
        self.assertEqual(self.act(self.as_ann, request_id, "cancel").json()["status"], "none")
        r = self.ask()
        self.assertEqual(r.status_code, 400)
        self.assertIn("few days", r.json()["detail"])
        UserRequest.objects.filter(id=request_id).update(responded_on=timezone.now() - timedelta(days=8))
        self.assertEqual(self.ask().json()["status"], "request_sent")

    def test_after_declining_they_can_still_ask_you(self):
        request_id = self.ask().json()["request_id"]
        self.act(self.as_ben, request_id, "decline")
        r = self.ask(self.as_ben, self.ann)
        self.assertEqual(r.json()["status"], "request_sent")
        self.assertEqual(UserRequest.objects.get(id=request_id).status, "cancelled")
        self.assertEqual(self.stand(self.as_ann, self.ben)["status"], "request_received")

    def test_cancelling(self):
        request_id = self.ask().json()["request_id"]
        r = self.act(self.as_ann, request_id, "cancel")
        self.assertEqual(r.json(), {"status": "none", "request_id": None})
        self.assertFalse(Notification.objects.exists())  # Ben's notification goes with it
        self.assertEqual(self.stand(self.as_ben, self.ann)["status"], "none")
        self.assertEqual(self.ask().json()["status"], "request_sent")  # a cancelled one can be sent again
        self.assertEqual(self.act(self.as_ben, r.json()["request_id"] or request_id, "cancel").status_code, 404)

    def test_the_lists(self):
        to_ben = self.ask().json()["request_id"]
        from_cy = UserRequest.objects.create(kind="friend", sender=self.cy, recipient=self.ann)
        data = self.as_ann.get(REQUESTS).json()
        self.assertEqual([(r["id"], r["reader"]["username"]) for r in data["outgoing"]], [(to_ben, "ben")])
        self.assertEqual([(r["id"], r["reader"]["username"]) for r in data["incoming"]], [(from_cy.id, "cy")])
        self.assertEqual(set(data["incoming"][0]["reader"]), {"id", "username", "profile_pic"})
        self.assertNotIn("email", str(data))

    def test_unfriending(self):
        Friendship.between(self.ann, self.ben).save()
        r = self.as_ann.delete(f"/api/friends/with/{self.ben.id}/")
        self.assertEqual(r.json(), {"status": "none", "request_id": None})
        self.assertFalse(friends(self.ann, self.ben))
        self.assertFalse(Notification.objects.exists())
        self.assertEqual(self.as_ann.delete(f"/api/friends/with/{self.ben.id}/").status_code, 400)
        self.assertEqual(self.ask().json()["status"], "request_sent")  # and can ask again

    def test_one_pending_request_per_pair(self):
        UserRequest.objects.create(kind="friend", sender=self.ann, recipient=self.ben)
        from django.db import IntegrityError, transaction
        with self.assertRaises(IntegrityError), transaction.atomic():
            UserRequest.objects.create(kind="friend", sender=self.ann, recipient=self.ben)
        with self.assertRaises(IntegrityError), transaction.atomic():
            UserRequest.objects.create(kind="friend", sender=self.ann, recipient=self.ann)

    def test_search_shows_where_you_stand(self):
        request_id = self.ask().json()["request_id"]
        ann_sees = self.as_ann.get("/api/auth/users/search/?q=ben").json()[0]["relationship"]
        ben_sees = self.as_ben.get("/api/auth/users/search/?q=ann").json()[0]["relationship"]
        self.assertEqual(ann_sees, {"status": "request_sent", "request_id": request_id})
        self.assertEqual(ben_sees, {"status": "request_received", "request_id": request_id})


class NotificationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.ann, self.ben = reader("ann"), reader("ben")
        self.as_ann, self.as_ben = APIClient(), APIClient()
        self.as_ann.force_authenticate(self.ann)
        self.as_ben.force_authenticate(self.ben)

    def test_a_request_notification(self):
        request_id = self.as_ann.post(REQUESTS, {"user_id": self.ben.id}, format="json").json()["request_id"]
        data = self.as_ben.get(NOTES).json()
        self.assertEqual(data["unread"], 1)
        note = data["results"][0]
        self.assertEqual(note["kind"], "friend_request")
        self.assertFalse(note["read"])
        self.assertEqual(note["actor"], {"id": self.ann.id, "username": "ann", "profile_pic": None})
        self.assertEqual(note["request"], {"id": request_id, "status": "pending"})
        self.assertEqual(self.as_ben.get(NOTES + "unread/").json(), {"unread": 1})
        self.assertEqual(self.as_ann.get(NOTES).json(), {"unread": 0, "results": []})

    def test_it_shows_how_the_request_ended(self):
        request_id = self.as_ann.post(REQUESTS, {"user_id": self.ben.id}, format="json").json()["request_id"]
        self.as_ben.post(f"{REQUESTS}{request_id}/decline/")
        data = self.as_ben.get(NOTES).json()
        self.assertEqual(data["unread"], 0)
        self.assertEqual(data["results"][0]["request"]["status"], "declined")

    def test_marking_read(self):
        for name in ("cy", "dee", "eve"):
            UserRequest.objects.create(kind="friend", sender=reader(name), recipient=self.ann)
        notes = [Notification.objects.create(recipient=self.ann, actor=r.sender, request=r, kind="friend_request")
                 for r in UserRequest.objects.order_by("id")]
        r = self.as_ann.post(NOTES + "read/", {"ids": [notes[0].id]}, format="json")
        self.assertEqual(r.json(), {"marked": 1, "unread": 2})
        r = self.as_ann.post(NOTES + "read/", {}, format="json")
        self.assertEqual(r.json(), {"marked": 2, "unread": 0})

    def test_you_cannot_mark_someone_elses(self):
        note = Notification.objects.create(recipient=self.ben, actor=self.ann, kind="friend_request")
        self.assertEqual(self.as_ann.post(NOTES + "read/", {"ids": [note.id]}, format="json").json()["marked"], 0)
        note.refresh_from_db()
        self.assertIsNone(note.read_on)

    def test_newest_first_and_a_page_at_most(self):
        for i in range(35):
            Notification.objects.create(recipient=self.ann, actor=self.ben, kind="friend_accepted")
        results = self.as_ann.get(NOTES).json()["results"]
        self.assertEqual(len(results), 30)
        self.assertEqual(results[0]["id"], Notification.objects.order_by("-id").first().id)

    def test_query_count_stays_flat(self):
        for i in range(10):
            sender = reader(f"r{i}")
            request = UserRequest.objects.create(kind="friend", sender=sender, recipient=self.ann)
            Notification.objects.create(recipient=self.ann, actor=sender, request=request, kind="friend_request")
        with CaptureQueriesContext(connection) as queries:
            self.as_ann.get(NOTES)
        self.assertLessEqual(len(queries), 4)

    def test_signed_out(self):
        self.assertEqual(APIClient().get(NOTES).status_code, 401)
        self.assertEqual(APIClient().get(NOTES + "unread/").status_code, 401)
