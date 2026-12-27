"""Club search, owner tools, spoilers, threads, reactions and reports (the club tabs rebuild)."""
from datetime import date, timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from library.models import (
    Author, Book, BookClub, BookClubHistory, ClubMember, Post, PostComment, ReadingSchedule, Report, User,
    UserProfile,
)


class ClubSocialTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="owner", password="pw")
        self.member = User.objects.create_user(username="member", password="pw")
        self.outsider = User.objects.create_user(username="outsider", password="pw")
        self.dune = Book.objects.create(book_id="OL1W", title="Dune")
        self.dune.authors.add(Author.objects.create(author_id="OL1A", name="Frank Herbert"))
        self.club = BookClub.objects.create(name="The Night Owls", club_desc="Slow reads and strong tea",
                                            book=self.dune)
        self.owner_row = ClubMember.objects.create(club=self.club, user=self.owner, is_admin=True)
        self.member_row = ClubMember.objects.create(club=self.club, user=self.member, current_page=50)
        self.client = APIClient()

    def as_user(self, user):
        self.client.force_authenticate(user)
        return self.client

    # --- search -------------------------------------------------------------

    def search(self, q, user=None):
        response = self.as_user(user or self.outsider).get("/api/bookclubs/clubs/search/", {"q": q})
        self.assertEqual(response.status_code, 200, response.content)
        return [c["name"] for c in response.json()]

    def test_search_by_name_book_author_and_description(self):
        self.assertEqual(self.search("night owls"), ["The Night Owls"])
        self.assertEqual(self.search("nite owls"), ["The Night Owls"])  # typo-tolerant
        self.assertEqual(self.search("dune"), ["The Night Owls"])
        self.assertEqual(self.search("herbert"), ["The Night Owls"])
        self.assertEqual(self.search("strong tea"), ["The Night Owls"])
        self.assertEqual(self.search("Th"), ["The Night Owls"])  # short: prefix
        self.assertEqual(self.search("zzzz"), [])

    def test_search_hides_private_clubs_from_outsiders(self):
        secret = BookClub.objects.create(name="Night Shift", is_private=True)
        ClubMember.objects.create(club=secret, user=self.member, is_admin=True)
        self.assertNotIn("Night Shift", self.search("night"))
        self.assertIn("Night Shift", self.search("night", self.member))

    def test_search_ranks_name_matches_first(self):
        other = BookClub.objects.create(name="Desert Planet Society", club_desc="we love dune")
        ClubMember.objects.create(club=other, user=self.owner)
        BookClub.objects.create(name="Dune Buddies")
        self.assertEqual(self.search("dune")[0], "Dune Buddies")

    # --- owners managing members -------------------------------------------

    def manage(self, user, row, method="patch", **body):
        url = f"/api/bookclubs/clubs/{self.club.id}/members/{row.id}/"
        return getattr(self.as_user(user), method)(url, body, format="json")

    def test_owner_promotes_and_removes(self):
        self.assertTrue(self.manage(self.owner, self.member_row, is_admin=True).json()["is_admin"])
        self.manage(self.owner, self.member_row, is_admin=False)
        self.assertEqual(self.manage(self.owner, self.member_row, "delete").status_code, 204)
        self.assertFalse(ClubMember.objects.filter(id=self.member_row.id).exists())

    def test_members_cannot_manage(self):
        self.assertEqual(self.manage(self.member, self.owner_row, is_admin=False).status_code, 403)
        self.assertEqual(self.manage(self.member, self.owner_row, "delete").status_code, 403)

    def test_last_owner_cannot_step_down(self):
        self.assertEqual(self.manage(self.owner, self.owner_row, is_admin=False).status_code, 400)

    def test_last_owner_leaving_hands_the_club_on(self):
        self.as_user(self.owner).post(f"/api/bookclubs/clubs/{self.club.id}/leave/")
        self.member_row.refresh_from_db()
        self.assertTrue(self.member_row.is_admin)

    # --- changing or ending the book ---------------------------------------

    def _live_schedule(self):
        today = date.today()
        schedule = ReadingSchedule.objects.create(club=self.club, book=self.dune, start_date=today - timedelta(days=5),
                                                  end_date=today + timedelta(days=20), is_active=True)
        return schedule

    def test_changing_book_resets_pages_and_keeps_schedule_for_new_book(self):
        schedule = self._live_schedule()
        hobbit = Book.objects.create(book_id="OL2W", title="The Hobbit")
        r = self.as_user(self.owner).post(f"/api/bookclubs/clubs/{self.club.id}/update-book/", {"book_id": "OL2W"})
        self.assertEqual(r.status_code, 200, r.content)
        self.member_row.refresh_from_db()
        self.assertEqual((self.member_row.current_page, self.member_row.reading_status), (0, "Not Started"))
        schedule.refresh_from_db()
        self.assertEqual(schedule.book, hobbit)
        self.assertTrue(schedule.is_active)
        entry = BookClubHistory.objects.get(club=self.club, book=self.dune)
        self.assertTrue(entry.ended_early)  # swapped before the finish line
        self.assertEqual(entry.start_date, schedule.start_date)

    def test_changing_book_can_delete_the_schedule(self):
        schedule = self._live_schedule()
        Book.objects.create(book_id="OL2W", title="The Hobbit")
        r = self.as_user(self.owner).post(f"/api/bookclubs/clubs/{self.club.id}/update-book/",
                                          {"book_id": "OL2W", "schedule": "delete"})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertFalse(ReadingSchedule.objects.filter(pk=schedule.pk).exists())
        bad = self.as_user(self.owner).post(f"/api/bookclubs/clubs/{self.club.id}/update-book/",
                                            {"book_id": "OL1W", "schedule": "shred"})
        self.assertEqual(bad.status_code, 400)

    def test_end_book_early(self):
        schedule = self._live_schedule()
        url = f"/api/bookclubs/clubs/{self.club.id}/end-book/"
        self.assertEqual(self.as_user(self.member).post(url).status_code, 403)
        r = self.as_user(self.owner).post(url, {"schedule": "keep"})
        self.assertEqual(r.status_code, 204, r.content)
        self.club.refresh_from_db()
        self.assertIsNone(self.club.book)
        schedule.refresh_from_db()
        self.assertFalse(schedule.is_active)
        self.assertEqual(schedule.end_date, date.today())
        self.assertTrue(BookClubHistory.objects.get(club=self.club, book=self.dune).ended_early)
        self.member_row.refresh_from_db()
        self.assertEqual(self.member_row.current_page, 0)
        self.assertEqual(self.as_user(self.owner).post(url).status_code, 400)  # nothing left to end

    # --- schedule editing ---------------------------------------------------

    def test_owner_edits_and_deletes_schedule(self):
        schedule = ReadingSchedule.objects.create(club=self.club, book=self.dune, start_date="2026-12-01",
                                                  end_date="2026-12-31")
        base = f"/api/bookclubs/clubs/{self.club.id}/schedules/{schedule.id}/"
        self.assertEqual(self.as_user(self.member).patch(base, {"end_date": "2027-01-15"}, format="json").status_code,
                         403)
        client = self.as_user(self.owner)
        self.assertEqual(client.patch(base, {"end_date": "2027-01-15"}, format="json").json()["end_date"],
                         "2027-01-15")
        self.assertEqual(client.delete(base).status_code, 204)

    # --- spoilers, page sync ------------------------------------------------

    def test_posts_past_your_page_are_spoilers(self):
        Post.objects.create(club=self.club, user=self.owner, title="Early", page_num=20)
        Post.objects.create(club=self.club, user=self.owner, title="Late", page_num=300)
        Post.objects.create(club=self.club, user=self.owner, title="Untagged")
        data = self.as_user(self.member).get(f"/api/bookclubs/clubs/{self.club.id}/posts/").json()
        spoilers = {p["title"]: p["spoiler"] for p in data["results"]}
        self.assertEqual(spoilers, {"Early": False, "Late": True, "Untagged": False})

    def test_page_update_reaches_every_club_reading_the_book(self):
        other = BookClub.objects.create(name="Second", book=self.dune)
        second = ClubMember.objects.create(club=other, user=self.member)
        self.as_user(self.member).post(f"/api/bookclubs/clubs/{self.club.id}/progress/update/",
                                       {"current_page": 120}, format="json")
        second.refresh_from_db()
        self.assertEqual(second.current_page, 120)

    # --- threads, likes, reactions -----------------------------------------

    def test_comment_pages_and_reply_previews(self):
        post = Post.objects.create(club=self.club, user=self.owner, title="t")
        for n in range(12):
            PostComment.objects.create(post=post, user=self.owner, content=f"top {n}")
        top = PostComment.objects.filter(post=post).order_by("created_on", "id").first()
        for n in range(5):
            PostComment.objects.create(post=post, user=self.member, content=f"reply {n}", parent=top)
        client = self.as_user(self.member)
        page = client.get(f"/api/bookclubs/posts/{post.id}/comments/", {"sort": "old"}).json()
        self.assertEqual((page["count"], page["next_offset"], len(page["results"])), (12, 10, 10))
        first = page["results"][0]
        self.assertEqual((first["reply_count"], len(first["children"]), first["more_replies"]), (5, 3, 2))
        self.assertEqual([c["content"] for c in first["children"]], ["reply 0", "reply 1", "reply 2"])
        rest = client.get(f"/api/bookclubs/comments/{first['id']}/replies/", {"offset": 3}).json()
        self.assertEqual([c["content"] for c in rest["results"]], ["reply 3", "reply 4"])
        self.assertEqual(len(client.get(f"/api/bookclubs/posts/{post.id}/comments/", {"offset": 10}).json()["results"]),
                         2)

    def test_outsiders_cannot_comment(self):
        post = Post.objects.create(club=self.club, user=self.owner, title="t")
        response = self.as_user(self.outsider).post(f"/api/bookclubs/posts/{post.id}/comments/create/",
                                                    {"content": "hi"}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_only_the_author_can_change_a_discussions_limit(self):
        post = Post.objects.create(club=self.club, user=self.member, title="t", content="c", page_num=100)
        PostComment.objects.create(post=post, user=self.owner, content="late", page_num=90)
        url = f"/api/bookclubs/posts/{post.id}/"
        for user in (self.owner, self.outsider):  # not even the club's owner
            self.assertEqual(self.as_user(user).patch(url, {"page_num": 5}, format="json").status_code, 403)
        client = self.as_user(self.member)
        for bad in ({}, {"page_num": 0}, {"page_num": "x"}):
            self.assertEqual(client.patch(url, bad, format="json").status_code, 400)

        changed = client.patch(url, {"page_num": 50, "title": "sneaky"}, format="json").json()
        self.assertEqual((changed["page_num"], changed["title"], changed["comment_count"]), (50, "t", 1))
        reply = {"content": "hi", "page_num": 60}
        self.assertEqual(client.post(f"{url}comments/create/", reply, format="json").status_code, 400)

        self.assertIsNone(client.patch(url, {"page_num": None}, format="json").json()["page_num"])
        self.assertEqual(client.post(f"{url}comments/create/", reply, format="json").status_code, 201)

        ClubMember.objects.filter(club=self.club, user=self.member).delete()
        self.assertEqual(client.patch(url, {"page_num": 5}, format="json").status_code, 403)

    def test_your_own_words_are_never_veiled(self):
        ClubMember.objects.filter(club=self.club).update(current_page=10)
        post = Post.objects.create(club=self.club, user=self.member, title="t", page_num=200)
        mine = PostComment.objects.create(post=post, user=self.member, content="mine", page_num=150)
        PostComment.objects.create(post=post, user=self.member, content="my reply", page_num=150, parent=mine)
        PostComment.objects.create(post=post, user=self.owner, content="theirs", page_num=150, parent=mine)

        def veiled(user):
            client = self.as_user(user)
            top = client.get(f"/api/bookclubs/posts/{post.id}/comments/").json()["results"][0]
            return (client.get(f"/api/bookclubs/posts/{post.id}/").json()["spoiler"], top["spoiler"],
                    {c["content"]: c["spoiler"] for c in top["children"]})

        self.assertEqual(veiled(self.member), (False, False, {"my reply": False, "theirs": True}))
        self.assertEqual(veiled(self.owner), (True, True, {"my reply": True, "theirs": False}))

    def test_a_comment_needs_a_page_within_the_discussions_limit(self):
        limited = Post.objects.create(club=self.club, user=self.owner, title="t", page_num=100)
        client = self.as_user(self.member)

        def comment(post, **body):
            url = f"/api/bookclubs/posts/{post.id}/comments/create/"
            return client.post(url, {"content": "hi", **body}, format="json")

        self.assertIn("page_num", comment(limited).json())
        self.assertEqual(comment(limited, page_num=None).status_code, 400)
        past = comment(limited, page_num=101)
        self.assertEqual((past.status_code, past.json()),
                         (400, {"page_num": ["This discussion only goes up to page 100."]}))
        first = comment(limited, page_num=100)
        self.assertEqual((first.status_code, first.json()["page_num"]), (201, 100))
        # replies follow the same rule
        self.assertEqual(comment(limited, page_num=101, parent=first.json()["id"]).status_code, 400)
        self.assertEqual(PostComment.objects.count(), 1)
        # no limit on the discussion: any page, but still a page
        free = Post.objects.create(club=self.club, user=self.owner, title="t")
        self.assertEqual(comment(free).status_code, 400)
        self.assertEqual(comment(free, page_num=900).status_code, 201)

    def test_the_club_introduces_its_owners_and_counts(self):
        UserProfile.objects.update_or_create(user=self.owner, defaults={"bio": "Tea and tomes"})
        for n in range(2):
            Post.objects.create(club=self.club, user=self.owner, title=str(n))
            BookClubHistory.objects.create(club=self.club, book=self.dune, order=n, start_date=date(2026, 1, 1 + n),
                                           end_date=date(2026, 2, 1 + n))
        club = self.as_user(self.member).get(f"/api/bookclubs/clubs/{self.club.id}/").json()
        self.assertEqual([(o["user"], o["username"], o["bio"]) for o in club["owners"]],
                         [(self.owner.id, "owner", "Tea and tomes")])
        self.assertEqual((club["books_read"], club["discussion_count"], club["member_count"]), (2, 2, 2))
        ClubMember.objects.filter(pk=self.member_row.pk).update(is_admin=True)
        club = self.client.get(f"/api/bookclubs/clubs/{self.club.id}/").json()
        self.assertEqual([o["username"] for o in club["owners"]], ["owner", "member"])

    def test_reactions_toggle(self):
        post = Post.objects.create(club=self.club, user=self.owner, title="t")
        comment = PostComment.objects.create(post=post, user=self.owner, content="c")
        url = f"/api/bookclubs/comments/{comment.id}/react/"
        self.as_user(self.owner).post(url, {"emoji": "🔥"}, format="json")
        mine = self.as_user(self.member).post(url, {"emoji": "🔥"}, format="json").json()
        self.assertEqual(mine, [{"emoji": "🔥", "count": 2, "mine": True}])
        self.assertEqual(self.as_user(self.member).post(url, {"emoji": "🔥"}, format="json").json(),
                         [{"emoji": "🔥", "count": 1, "mine": False}])
        self.assertEqual(self.as_user(self.member).post(url, {"emoji": "💩"}, format="json").status_code, 400)

    def test_comment_like_toggles(self):
        post = Post.objects.create(club=self.club, user=self.owner, title="t")
        comment = PostComment.objects.create(post=post, user=self.owner, content="c")
        client = self.as_user(self.member)
        self.assertTrue(client.post(f"/api/bookclubs/comments/{comment.id}/like/").json()["liked"])
        listed = client.get(f"/api/bookclubs/posts/{post.id}/comments/").json()["results"][0]
        self.assertEqual((listed["like_count"], listed["liked"]), (1, True))

    # --- reports ------------------------------------------------------------

    def test_report_a_comment_once(self):
        post = Post.objects.create(club=self.club, user=self.owner, title="t")
        comment = PostComment.objects.create(post=post, user=self.owner, content="c")
        body = {"kind": "comment", "target": comment.id, "reason": "spoilers"}
        client = self.as_user(self.member)
        self.assertEqual(client.post("/api/bookclubs/reports/", body, format="json").status_code, 201)
        client.post("/api/bookclubs/reports/", body, format="json")
        report = Report.objects.get()
        self.assertEqual((report.comment, report.post, report.club), (comment, post, self.club))

    def test_cannot_report_a_hidden_club(self):
        secret = BookClub.objects.create(name="Secret", is_private=True)
        response = self.as_user(self.outsider).post("/api/bookclubs/reports/",
                                                    {"kind": "club", "target": secret.id, "reason": "spam"},
                                                    format="json")
        self.assertEqual(response.status_code, 404)
