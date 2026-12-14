"""
List endpoints run a fixed number of queries, however many rows they return (#10).

Each test makes one row and checks the query count, then adds more rows and
checks it again: the count must not move. If a change adds a query per row
(an N+1), the second check fails.
"""
from datetime import date

from django.test import TestCase
from rest_framework.test import APIClient

from discovery.models import FeaturedShelf
from library.models import (
    Author, Book, BookClub, BookClubHistory, ClubMember, CoverImage, Edition, Journal, JournalEntry, Post,
    PostComment, Review, Shelf, ShelfEdition, User, UserBook,
)


class FixedQueriesTestCase(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="owner", password="pw")
        self.viewer = User.objects.create_user(username="viewer", password="pw")
        self.client = APIClient()
        self.client.force_authenticate(self.viewer)
        self.made = 0

    def make_book(self):
        """A book with an author, a primary edition with a page count, and a cover."""
        self.made += 1
        n = self.made
        book = Book.objects.create(book_id=f"OL{n}W", title=f"Dune {n}")
        book.authors.add(Author.objects.create(author_id=f"OL{n}A", name=f"Author {n}"))
        edition = Edition.objects.create(book=book, isbn=f"97800000000{n:02d}", kind="Paperback",
                                         is_primary=True, page_count=100 + n)
        CoverImage.objects.create(edition=edition, image_url=f"http://covers/{n}.jpg", is_primary=True)
        return book

    def assertFixedQueries(self, expected, url, add_row, more=4):
        """GET ``url`` with one row, then with ``more`` extra rows: ``expected`` queries both times."""
        add_row()
        with self.assertNumQueries(expected):
            first = self.client.get(url)
        self.assertEqual(first.status_code, 200, first.content[:300])
        for _ in range(more):
            add_row()
        with self.assertNumQueries(expected):
            second = self.client.get(url)
        self.assertEqual(second.status_code, 200)
        return second.json()


class ProfileQueryTests(FixedQueriesTestCase):
    def join_club(self):
        club = BookClub.objects.create(name=f"Club {self.made}", book=self.make_book())
        ClubMember.objects.create(club=club, user=self.owner, reading_status="Reading", current_page=10)
        ClubMember.objects.create(club=club, user=self.viewer)

    def test_currently_reading(self):
        data = self.assertFixedQueries(5, f"/api/auth/users/currently-reading/?user_id={self.owner.id}",
                                       self.join_club)
        self.assertEqual(len(data), 5)
        self.assertEqual(data[0]["cover_image"], "http://covers/1.jpg")
        self.assertEqual(data[0]["total_pages"], 101)
        self.assertEqual(data[0]["author"], "Author 1")

    def test_book_clubs(self):
        data = self.assertFixedQueries(5, f"/api/auth/users/book-clubs/?user_id={self.owner.id}", self.join_club)
        self.assertEqual(len(data), 5)
        self.assertEqual(data[0]["member_count"], 2)
        self.assertEqual(data[0]["book"]["cover_url"], "http://covers/1.jpg")
        self.assertEqual(data[0]["book"]["authors"], ["Author 1"])

    def test_private_clubs_hidden_from_other_users(self):
        club = BookClub.objects.create(name="Secret", is_private=True)
        ClubMember.objects.create(club=club, user=self.owner)
        url = f"/api/auth/users/book-clubs/?user_id={self.owner.id}"
        self.assertEqual(self.client.get(url).json(), [])
        ClubMember.objects.create(club=club, user=self.viewer)
        self.assertEqual([c["name"] for c in self.client.get(url).json()], ["Secret"])

    def test_reviews(self):
        def review():
            Review.objects.create(user=self.owner, book=self.make_book(), rating=4, content="Good")
        data = self.assertFixedQueries(3, f"/api/reviews/?user_id={self.owner.id}", review)
        self.assertEqual(len(data), 5)
        self.assertEqual(data[0]["book_author"], "Author 5")
        self.assertEqual(data[0]["book_cover"], "http://covers/5.jpg")

    def test_shelves(self):
        def shelf():
            Shelf.objects.create(user=self.owner, name=f"Shelf {self.made}", shelf_type="Custom")
            self.made += 1
        self.assertFixedQueries(2, f"/api/shelves/?username={self.owner.username}", shelf)


class ShelfQueryTests(FixedQueriesTestCase):
    def test_shelf_editions(self):
        shelf = Shelf.objects.create(user=self.owner, name="Mine", shelf_type="Custom")

        def add():
            ShelfEdition.objects.create(shelf=shelf, edition=self.make_book().editions.get())
        # shelf, shelf editions, editions + books + covers, authors, genres
        data = self.assertFixedQueries(5, f"/api/shelves/{shelf.id}/editions/", add)
        self.assertEqual(data[0]["cover_image"], "http://covers/1.jpg")
        self.assertEqual(data[0]["authors"][0]["name"], "Author 1")
        self.assertEqual(data[0]["book_id"], "OL1W")  # for the hover card and links
        self.assertEqual(data[0]["genres"], [])

    def test_featured_shelves(self):
        shelf = Shelf.objects.create(user=self.owner, name="Staff picks", shelf_type="Custom")
        FeaturedShelf.objects.create(shelf=shelf, display_title="Staff picks")
        other = Shelf.objects.create(user=self.owner, name="Classics", shelf_type="Custom")
        FeaturedShelf.objects.create(shelf=other, display_title="Classics")

        def add():
            ShelfEdition.objects.create(shelf=shelf, edition=self.make_book().editions.get())
            ShelfEdition.objects.create(shelf=other, edition=self.make_book().editions.get())
        # shelves, shelf editions, editions + books + covers, authors, genres
        data = self.assertFixedQueries(5, "/api/discovery/featured-shelves/", add)
        self.assertEqual(len(data[0]["books"]), 5)
        self.assertEqual(data[0]["books"][0]["cover_image"], "http://covers/1.jpg")
        self.assertEqual(data[0]["books"][0]["genres"], [])  # Discover's hover cards show genres


class ClubQueryTests(FixedQueriesTestCase):
    def setUp(self):
        super().setUp()
        self.club = BookClub.objects.create(name="Readers", book=self.make_book())
        ClubMember.objects.create(club=self.club, user=self.viewer, is_admin=True)

    def add_member(self):
        self.made += 1
        user = User.objects.create_user(username=f"member{self.made}", password="pw")
        ClubMember.objects.create(club=self.club, user=user)
        return user

    def test_club_list(self):
        def club():
            c = BookClub.objects.create(name=f"Club {self.made}", book=self.make_book())
            ClubMember.objects.create(club=c, user=self.owner, is_admin=True)
        # the clubs, their books (with covers), the books' authors, and the owners
        data = self.assertFixedQueries(4, "/api/bookclubs/clubs/", club)
        self.assertEqual(len(data), 6)
        self.assertIn("cover_url", data[0]["book_details"])
        self.assertEqual(data[-1]["owner"]["username"], self.owner.username)
        self.assertFalse(data[-1]["is_user_owner"])

    def test_club_detail(self):
        def activity():
            user = self.add_member()
            post = Post.objects.create(club=self.club, user=user, title="t", content="c")
            PostComment.objects.create(post=post, user=user, content="c")
            BookClubHistory.objects.create(club=self.club, book=self.make_book(), end_date=date.today(),
                                           order=self.made)
        data = self.assertFixedQueries(10, f"/api/bookclubs/clubs/{self.club.id}/", activity)
        self.assertEqual(data["member_count"], 6)
        self.assertTrue(data["is_user_member"])
        self.assertEqual(data["book_details"]["cover_url"], "http://covers/1.jpg")
        self.assertEqual(data["book_details"]["page_count"], 101)
        self.assertEqual(len(data["members"]), 5)
        self.assertEqual(len(data["recent_posts"]), 3)
        self.assertEqual(data["recent_posts"][0]["comment_count"], 1)
        self.assertEqual(len(data["reading_history"]), 5)

    def test_members(self):
        data = self.assertFixedQueries(2, f"/api/bookclubs/clubs/{self.club.id}/members/", self.add_member)
        self.assertEqual(len(data), 6)

    def test_posts(self):
        def post():
            Post.objects.create(club=self.club, user=self.add_member(), title="t", content="c")
        # club, count, page, your page in the book (for spoilers)
        data = self.assertFixedQueries(4, f"/api/bookclubs/clubs/{self.club.id}/posts/", post)
        self.assertEqual(data["count"], 5)
        self.assertEqual(len(data["results"]), 5)

    def test_comments_with_replies(self):
        post = Post.objects.create(club=self.club, user=self.viewer, title="t", content="c")

        def thread():
            user = self.add_member()
            top = PostComment.objects.create(post=post, user=user, content="top")
            PostComment.objects.create(post=post, user=self.viewer, content="reply", parent=top)
        # post, your page, the page, the count, the threads, your likes, reactions
        data = self.assertFixedQueries(7, f"/api/bookclubs/posts/{post.id}/comments/", thread)
        self.assertEqual(data["count"], 5)
        first = data["results"][0]
        self.assertEqual(first["children"][0]["parent_username"], first["username"])
        self.assertEqual(first["reply_count"], 1)

    def test_clubs_reading_a_book(self):
        book = self.club.book

        def club():
            c = BookClub.objects.create(name=f"Club {self.made}", book=book)
            self.made += 1
            ClubMember.objects.create(club=c, user=self.owner)
        data = self.assertFixedQueries(1, f"/api/bookclubs/books/{book.book_id}/book-clubs/", club)
        self.assertEqual(len(data), 6)


class JournalQueryTests(FixedQueriesTestCase):
    def test_my_journals(self):
        def journal():
            j = Journal.objects.create(user_book=UserBook.objects.create(user=self.viewer, book=self.make_book()))
            JournalEntry.objects.create(journal=j, title="First", content="a")
            JournalEntry.objects.create(journal=j, title="Latest", content="b")
        # journals (with their entry counts), books + covers + pages, authors, latest entries
        data = self.assertFixedQueries(4, "/api/journals/my_journals/", journal)
        self.assertEqual(len(data), 5)
        first = next(j for j in data if j["book_id"] == "OL1W")
        self.assertEqual(first["book_details"]["cover_url"], "http://covers/1.jpg")
        self.assertEqual(first["book_details"]["authors"], ["Author 1"])
        self.assertEqual(first["book_details"]["page_count"], 101)
        self.assertEqual(first["entry_count"], 2)
        self.assertEqual(first["latest_entry"]["title"], "Latest")


class SearchQueryTests(FixedQueriesTestCase):
    def test_search(self):
        data = self.assertFixedQueries(7, "/api/search/?q=dune", self.make_book)
        self.assertEqual(len(data["books"]), 5)
        self.assertTrue(all(b["cover_image"] for b in data["books"]))
