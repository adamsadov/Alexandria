"""library/selectors.py: which cover and page count a book or edition shows."""
from django.test import TestCase

from library.models import Author, Book, CoverImage, Edition
from library.selectors import (
    author_names, book_cover, book_page_count, books_with_details, edition_cover, editions_with_details,
)


def edition(book, isbn, primary=False, pages=None):
    return Edition.objects.create(book=book, isbn=isbn, kind="Paperback", is_primary=primary, page_count=pages)


def cover(ed, url, primary=False):
    return CoverImage.objects.create(edition=ed, image_url=url, is_primary=primary)


class BookCoverTests(TestCase):
    def setUp(self):
        self.book = Book.objects.create(book_id="OL1W", title="Book")

    def both(self):
        """The cover from a plain Book and from books_with_details(): they must agree."""
        plain = book_cover(Book.objects.get(pk=self.book.pk))
        annotated = book_cover(books_with_details().get(pk=self.book.pk))
        self.assertEqual(plain, annotated)
        return plain

    def test_no_cover(self):
        edition(self.book, "1")
        self.assertIsNone(self.both())
        self.assertIsNone(book_cover(None))

    def test_primary_edition_primary_image_wins(self):
        other = edition(self.book, "1")
        cover(other, "http://x/other-primary.jpg", primary=True)
        main = edition(self.book, "2", primary=True)
        cover(main, "http://x/main.jpg")
        cover(main, "http://x/main-primary.jpg", primary=True)
        self.assertEqual(self.both(), "http://x/main-primary.jpg")

    def test_primary_edition_any_image_beats_other_editions(self):
        other = edition(self.book, "1")
        cover(other, "http://x/other-primary.jpg", primary=True)
        main = edition(self.book, "2", primary=True)
        cover(main, "http://x/main.jpg")
        self.assertEqual(self.both(), "http://x/main.jpg")

    def test_falls_back_to_other_editions(self):
        edition(self.book, "1", primary=True)  # no images
        plain = edition(self.book, "2")
        cover(plain, "http://x/plain.jpg")
        best = edition(self.book, "3")
        cover(best, "http://x/best.jpg", primary=True)
        self.assertEqual(self.both(), "http://x/best.jpg")


class PageCountTests(TestCase):
    def setUp(self):
        self.book = Book.objects.create(book_id="OL1W", title="Book")

    def both(self):
        plain = book_page_count(Book.objects.get(pk=self.book.pk))
        self.assertEqual(plain, book_page_count(books_with_details().get(pk=self.book.pk)))
        return plain

    def test_primary_edition(self):
        edition(self.book, "1", pages=300)
        edition(self.book, "2", primary=True, pages=250)
        self.assertEqual(self.both(), 250)

    def test_primary_without_count_falls_back(self):
        edition(self.book, "1", primary=True, pages=None)
        edition(self.book, "2", pages=0)
        edition(self.book, "3", pages=410)
        self.assertEqual(self.both(), 410)

    def test_unknown(self):
        edition(self.book, "1")
        self.assertIsNone(self.both())


class EditionCoverTests(TestCase):
    def test_primary_image_else_first(self):
        book = Book.objects.create(book_id="OL1W", title="Book")
        ed = edition(book, "1")
        self.assertIsNone(edition_cover(ed))
        cover(ed, "http://x/first.jpg")
        cover(ed, "http://x/second.jpg")
        self.assertEqual(edition_cover(Edition.objects.get(pk=ed.pk)), "http://x/first.jpg")
        cover(ed, "http://x/primary.jpg", primary=True)
        self.assertEqual(edition_cover(Edition.objects.get(pk=ed.pk)), "http://x/primary.jpg")
        self.assertEqual(edition_cover(editions_with_details().get(pk=ed.pk)), "http://x/primary.jpg")


class DetailsQueryTests(TestCase):
    def test_books_with_details_is_two_queries_for_any_number_of_books(self):
        for i in range(5):
            book = Book.objects.create(book_id=f"OL{i}W", title=f"Book {i}")
            book.authors.add(Author.objects.create(author_id=f"OL{i}A", name=f"Author {i}"))
            cover(edition(book, str(i), primary=True, pages=100 + i), f"http://x/{i}.jpg")

        with self.assertNumQueries(2):
            rows = [(book_cover(b), book_page_count(b), author_names(b)) for b in books_with_details()]
        self.assertEqual(rows[0], ("http://x/0.jpg", 100, ["Author 0"]))
