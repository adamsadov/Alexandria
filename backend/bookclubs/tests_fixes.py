"""Bugs fixed while splitting bookclubs/views.py (#10)."""
from django.test import TestCase
from rest_framework.test import APIClient

from library.models import (
    Announcement, Book, BookClub, BookClubHistory, ClubMember, CoverImage, Edition, Post, User,
)


class ClubFixTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username="admin", password="pw")
        self.member = User.objects.create_user(username="member", password="pw")
        self.outsider = User.objects.create_user(username="outsider", password="pw")
        self.book = Book.objects.create(book_id="OL1W", title="Dune")
        edition = Edition.objects.create(book=self.book, isbn="1", kind="Paperback", is_primary=True, page_count=412)
        CoverImage.objects.create(edition=edition, image_url="http://covers/dune.jpg", is_primary=True)
        self.club = BookClub.objects.create(name="Readers", club_desc="old", book=self.book)
        ClubMember.objects.create(club=self.club, user=self.admin, is_admin=True)
        ClubMember.objects.create(club=self.club, user=self.member)
        self.client = APIClient()

    def as_user(self, user):
        self.client.force_authenticate(user)
        return self.client

    # The edit form PUTs here; the old view only accepted POST (405).
    def test_admin_can_edit_club(self):
        url = f"/api/bookclubs/clubs/{self.club.id}/update/"
        response = self.as_user(self.admin).put(url, {"name": "Readers 2", "club_desc": "new",
                                                      "about_content": "# About", "is_private": False},
                                                format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.club.refresh_from_db()
        self.assertEqual((self.club.name, self.club.club_desc, self.club.about_content),
                         ("Readers 2", "new", "# About"))
        self.assertEqual(self.club.book, self.book)  # not sent: unchanged

    def test_members_cannot_edit_club(self):
        url = f"/api/bookclubs/clubs/{self.club.id}/update/"
        self.assertEqual(self.as_user(self.member).put(url, {"name": "x"}, format="json").status_code, 403)

    # The old view used Max without importing it (NameError: 500).
    def test_admin_can_add_history(self):
        other = Book.objects.create(book_id="OL2W", title="Emma")
        url = f"/api/bookclubs/clubs/{self.club.id}/history/create/"
        response = self.as_user(self.admin).post(url, {"book": other.id, "end_date": "2026-01-01"}, format="json")
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["order"], 1)
        again = self.client.post(url, {"book": other.id}, format="json")
        self.assertEqual(again.status_code, 400)

    def test_update_book_moves_previous_book_to_history(self):
        new = Book.objects.create(book_id="OL2W", title="Emma")
        url = f"/api/bookclubs/clubs/{self.club.id}/update-book/"
        response = self.as_user(self.admin).post(url, {"book_id": "OL2W"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["book_details"]["title"], "Emma")
        self.club.refresh_from_db()
        self.assertEqual(self.club.book, new)
        self.assertTrue(BookClubHistory.objects.filter(club=self.club, book=self.book).exists())

        # The club page's book details: cover and page count from the shared helpers
        back = self.client.post(url, {"book_id": "OL1W"}, format="json").json()
        self.assertEqual(back["book_details"]["cover_url"], "http://covers/dune.jpg")
        self.assertEqual(back["book_details"]["page_count"], 412)

    def test_update_book_rejects_unknown_book_and_non_admins(self):
        url = f"/api/bookclubs/clubs/{self.club.id}/update-book/"
        self.assertEqual(self.as_user(self.admin).post(url, {"book_id": "nope"}, format="json").status_code, 400)
        self.assertEqual(self.as_user(self.member).post(url, {"book_id": "OL1W"}, format="json").status_code, 403)

    # History, announcements, schedules, members and posts of a private club
    # were readable by anyone; now they 404 like the club itself.
    def test_private_club_contents_hidden_from_outsiders(self):
        self.club.is_private = True
        self.club.save()
        Announcement.objects.create(club=self.club, title="t", content="c", created_by=self.admin)
        for path in ["", "history/", "announcements/", "schedules/", "members/", "posts/"]:
            url = f"/api/bookclubs/clubs/{self.club.id}/{path}"
            self.assertEqual(self.as_user(self.outsider).get(url).status_code, 404, url)
            self.assertEqual(self.as_user(self.member).get(url).status_code, 200, url)

    def test_reply_parent_must_be_on_the_same_post(self):
        post = Post.objects.create(club=self.club, user=self.admin, title="a", content="a")
        other = Post.objects.create(club=self.club, user=self.admin, title="b", content="b")
        client = self.as_user(self.member)
        top = client.post(f"/api/bookclubs/posts/{other.id}/comments/create/", {"content": "hi", "page_num": 1},
                          format="json")
        self.assertEqual(top.status_code, 201)
        reply = client.post(f"/api/bookclubs/posts/{post.id}/comments/create/",
                            {"content": "re", "page_num": 1, "parent": top.json()["id"]}, format="json")
        self.assertEqual(reply.status_code, 404)

    def test_likes_toggle(self):
        post = Post.objects.create(club=self.club, user=self.admin, title="a", content="a")
        client = self.as_user(self.member)
        first = client.post(f"/api/bookclubs/posts/{post.id}/like/").json()
        self.assertEqual((first["like_count"], first["liked"]), (1, True))
        again = client.post(f"/api/bookclubs/posts/{post.id}/like/").json()
        self.assertEqual((again["like_count"], again["liked"]), (0, False))
