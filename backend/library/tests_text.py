"""clean_ol_text on real Open Library bios and descriptions (#39)."""

from io import StringIO

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase

from library.models import Author, Book
from library.text import clean_ol_text


class CleanOlTextTests(SimpleTestCase):
    def test_bold_name_at_the_start_of_a_bio(self):
        self.assertEqual(
            clean_ol_text("**Dean Ray Koontz** is an American author."),
            "Dean Ray Koontz is an American author.",
        )
        self.assertEqual(clean_ol_text("**Daniel Goleman**, Ph.d."), "Daniel Goleman, Ph.d.")

    def test_italics_keep_the_words(self):
        self.assertEqual(
            clean_ol_text("two of which, *number9dream* (2001) and *Cloud Atlas* (2004), were shortlisted"),
            "two of which, number9dream (2001) and Cloud Atlas (2004), were shortlisted",
        )
        self.assertEqual(clean_ol_text("He wrote for _The Guardian_."), "He wrote for The Guardian.")

    def test_snake_case_and_lone_stars_are_left_alone(self):
        self.assertEqual(clean_ol_text("rated 5 * 2 by some_user"), "rated 5 * 2 by some_user")

    def test_links_become_their_text(self):
        self.assertEqual(
            clean_ol_text("A [Hugo Award](https://en.wikipedia.org/wiki/Hugo_Award) winner."),
            "A Hugo Award winner.",
        )
        # brackets inside the text, parentheses inside the url
        self.assertEqual(
            clean_ol_text("See [Angels & Demons [1/2]](https://openlibrary.org/works/OL1W) and "
                          "[David Mitchell](https://en.wikipedia.org/wiki/David_Mitchell_(author))."),
            "See Angels & Demons [1/2] and David Mitchell.",
        )

    def test_html_bio_with_a_source_line(self):
        bio = (
            "David Stephen Mitchell (born 12 January 1969) is an English novelist. \r\n\r\n"
            '**Source**: <a href="https://en.wikipedia.org/wiki/David_Mitchell_(author)" '
            'target="blanck">David Mithchell</a> on Wikipedia'
        )
        self.assertEqual(
            clean_ol_text(bio),
            "David Stephen Mitchell (born 12 January 1969) is an English novelist.",
        )

    def test_footnotes_and_reference_links(self):
        bio = (
            "He was a prolific writer.<sup>[1][1]</sup>\r\n\r\n\r\n"
            "  [1]: https://en.wikipedia.org/wiki/Arthur_Conan_Doyle"
        )
        self.assertEqual(clean_ol_text(bio), "He was a prolific writer.")

    def test_everything_after_a_rule_is_dropped(self):
        summary = (
            "It is considered one of the most influential dystopian books.\r\n\r\n"
            "----------\t\t\r\nAlso contained in:\t\t\r\n\r\n"
            "[A Clockwork Orange and Honey for the Bears](https://openlibrary.org/works/OL23787405W)\r\n"
            "[A Clockwork Orange / The Wanting Seed](https://openlibrary.org/works/OL17306508W)"
        )
        self.assertEqual(clean_ol_text(summary), "It is considered one of the most influential dystopian books.")

    def test_source_citation_and_short_rule(self):
        summary = (
            "Mears convinces a small group of believers to combat the undead.\r\n"
            "([source](https://stephenking.com/library/novel/_salem_s_lot.html))\r\n\r\n---\r\n\r\n"
            "Also contained in:\r\n\r\n- [Night Shift](https://openlibrary.org/works/OL19558521W)"
        )
        self.assertEqual(clean_ol_text(summary), "Mears convinces a small group of believers to combat the undead.")

    def test_a_second_description_after_a_rule_is_kept(self):
        bio = (
            "Eckhart Tolle ist ein deutscher spiritueller Lehrer.\r\n\r\n---\r\n\r\n"
            "Eckhart Tolle is a German spiritual teacher. His books include *The Power of Now* (1997)."
        )
        self.assertEqual(
            clean_ol_text(bio),
            "Eckhart Tolle ist ein deutscher spiritueller Lehrer.\n\n"
            "Eckhart Tolle is a German spiritual teacher. His books include The Power of Now (1997).",
        )

    def test_lists_and_translations_after_a_rule_are_dropped(self):
        for after in (
            "**Contains**\n\n- [The Fellowship of the Ring](https://openlibrary.org/works/OL1W)",
            "Contains:\n\"Introduction\"\n\"Robbie\" (1940, 1950)",
            "See also:\n[The Da Vinci Code [1/2]](https://openlibrary.org/works/OL2W)",
            "This work has also been published in multiple volumes. See:\n\n- [Part 1](https://x)",
            "###German-language description:\nPeter Pan, das ist der Junge, der nie erwachsen wird.",
        ):
            with self.subTest(after=after[:20]):
                self.assertEqual(clean_ol_text(f"A boy who never grows up.\n\n----\n{after}"),
                                 "A boy who never grows up.")

    def test_reference_style_source_citation(self):
        bio = (
            "He is known for Madame Bovary (1857). ([Source][1].)\r\n\r\n"
            "[1]:https://en.wikipedia.org/wiki/Gustave_Flaubert"
        )
        self.assertEqual(clean_ol_text(bio), "He is known for Madame Bovary (1857).")

    def test_credit_lines_and_stray_urls(self):
        for bio in (
            "He wrote The Old Man and the Sea.\n\nSource and more information: https://en.wikipedia.org/wiki/X",
            "He wrote The Old Man and the Sea.\n\nPhoto credit: Tony Rinaldo\n\nBio source: https://amazon.com/x",
            "He wrote The Old Man and the Sea.\n\nPhoto: By The Hollywood Social Lounge (https://youtube.com/x)",
            "He wrote The Old Man and the Sea.\n\nPhoto by Sam - Own work, CC BY-SA 4.0, https://commons.wikimedia.org/x",
            "He wrote The Old Man and the Sea.\n\n(From https://en.wikipedia.org/wiki/X)",
            "He wrote The Old Man and the Sea.\n\nhttps://en.wikipedia.org/wiki/X",
            "He wrote The Old Man and the Sea. https://en.wikipedia.org/wiki/X",
            "He wrote The Old Man and the Sea.\n\nDuplicate of https://openlibrary.org/books/OL1M/X",
        ):
            with self.subTest(bio=bio[34:60]):
                self.assertEqual(clean_ol_text(bio), "He wrote The Old Man and the Sea.")

    def test_wikipedia_footnotes_escaped_or_lettered(self):
        self.assertEqual(
            clean_ol_text("the 1985 Nebula Award\\[3\\] and 38 plays,[c] 154 sonnets"),
            "the 1985 Nebula Award and 38 plays, 154 sonnets",
        )
        # IPA in brackets is text, not a footnote
        self.assertEqual(clean_ol_text("Il Principe [il ˈprintʃipe] is"), "Il Principe [il ˈprintʃipe] is")

    def test_a_list_of_links_reads_as_a_list(self):
        summary = (
            "Twelve stories:\n"
            "[A Scandal in Bohemia](https://openlibrary.org/works/OL1W)\n"
            "[The Red-Headed League](https://openlibrary.org/works/OL2W/The_Red_(Headed))\n"
            "- The Five Orange Pips\n"
            "1. The Copper Beeches"
        )
        self.assertEqual(
            clean_ol_text(summary),
            "Twelve stories: A Scandal in Bohemia, The Red-Headed League, The Five Orange Pips, The Copper Beeches",
        )

    def test_paragraphs_are_kept_and_whitespace_collapsed(self):
        self.assertEqual(
            clean_ol_text("First   paragraph\nstill first.\r\n\r\n\r\n<b>Second</b>&nbsp;one.<br>Same paragraph."),
            "First paragraph still first.\n\nSecond one. Same paragraph.",
        )

    def test_open_library_value_objects_and_blanks(self):
        self.assertEqual(clean_ol_text({"type": "/type/text", "value": "**Hi**"}), "Hi")
        self.assertIsNone(clean_ol_text(None))
        self.assertIsNone(clean_ol_text("   "))
        self.assertIsNone(clean_ol_text("----\nAlso contained in: [x](y)"))

    def test_plain_text_is_unchanged(self):
        text = "Ursula K. Le Guin (1929-2018) wrote Earthsea.\n\nShe also wrote The Dispossessed."
        self.assertEqual(clean_ol_text(text), text)


class CleanDescriptionsCommandTests(TestCase):
    def test_cleans_existing_rows_and_reports(self):
        author = Author.objects.create(author_id="a1", name="Dean Koontz", biography="**Dean Koontz** writes.")
        plain = Author.objects.create(author_id="a2", name="Plain", biography="Already plain.")
        book = Book.objects.create(book_id="OL1W", title="X", summary="Good.\n\n----\nAlso contained in: [Y](z)")

        out = StringIO()
        call_command("clean_descriptions", stdout=out)

        author.refresh_from_db()
        plain.refresh_from_db()
        book.refresh_from_db()
        self.assertEqual(author.biography, "Dean Koontz writes.")
        self.assertEqual(plain.biography, "Already plain.")
        self.assertEqual(book.summary, "Good.")
        self.assertIn("1 author bios", out.getvalue())
        self.assertIn("1 book summaries", out.getvalue())

    def test_dry_run_changes_nothing(self):
        author = Author.objects.create(author_id="a1", name="Dean Koontz", biography="**Dean Koontz** writes.")
        call_command("clean_descriptions", "--dry-run", stdout=StringIO())
        author.refresh_from_db()
        self.assertEqual(author.biography, "**Dean Koontz** writes.")
