"""
Club search: find a club by its name, its description, or the book it's
reading (title or author).

Only clubs the reader can see are searched: public clubs, plus the private
ones they belong to (a private club never turns up for an outsider).

How a club matches the query q (each is its own indexed lookup, combined
with UNION, the same way search/catalog.py does books):
  * its name is word-similar to q (GIN trigram index club_name_trgm), so
    "nite owls" finds The Night Owls;
  * its current book's title is word-similar to q (book_title_trgm), so
    "dune" finds every club reading Dune;
  * one of that book's authors is word-similar to q (author_name_trgm);
  * its description contains q (a plain scan, but only over the clubs
    table, which is small next to the catalogue).

Ranking: exact name, then name starting with q, then the best similarity
(name, or slightly discounted, the book's title or author), then members.

Queries under 3 characters can't form trigrams; they match a name or book
title by prefix instead.
"""
from django.contrib.postgres.search import TrigramWordSimilarity
from django.db import connection, transaction
from django.db.models import Case, Count, FloatField, IntegerField, Q, Value, When
from django.db.models.functions import Coalesce, Greatest, Lower

from library.models import BookClub

from .permissions import visible_clubs

WORD_SIMILARITY_THRESHOLD = 0.45
BOOK_WEIGHT = 0.85
MIN_TRIGRAM_LENGTH = 3
DEFAULT_LIMIT = 24
MAX_LIMIT = 50


def matching_club_ids(query):
    """Ids of every club (visible or not) whose name, book, author or description matches."""
    if len(query) < MIN_TRIGRAM_LENGTH:
        return BookClub.objects.filter(Q(name__istartswith=query) | Q(book__title__istartswith=query)).values("id")
    by_name = BookClub.objects.filter(name__trigram_word_similar=query).values("id")
    by_title = BookClub.objects.filter(book__title__trigram_word_similar=query).values("id")
    by_author = BookClub.objects.filter(book__authors__name__trigram_word_similar=query).values("id")
    by_desc = BookClub.objects.filter(club_desc__icontains=query).values("id")
    return by_name.union(by_title, by_author, by_desc)


def search_clubs(user, query, limit=DEFAULT_LIMIT):
    """Visible clubs matching ``query``, best first (see the module docstring)."""
    query = " ".join(query.split())[:100]
    if not query:
        return BookClub.objects.none()
    limit = max(1, min(int(limit), MAX_LIMIT))

    with transaction.atomic():
        if connection.vendor == "postgresql":
            with connection.cursor() as cursor:
                cursor.execute("SELECT set_config('pg_trgm.word_similarity_threshold', %s, true)",
                               [str(WORD_SIMILARITY_THRESHOLD)])
        ids = list(matching_club_ids(query).values_list("id", flat=True)[:500])

        clubs = visible_clubs(user).filter(id__in=ids)
        lowered = query.lower()
        clubs = clubs.annotate(
            exact=Case(When(name__iexact=query, then=Value(2)),
                       When(name__istartswith=query, then=Value(1)),
                       default=Value(0), output_field=IntegerField()),
            score=Greatest(
                Coalesce(TrigramWordSimilarity(lowered, Lower("name")), Value(0.0)),
                Coalesce(TrigramWordSimilarity(lowered, Lower("book__title")), Value(0.0)) * BOOK_WEIGHT,
                output_field=FloatField(),
            ),
            members=Count("clubmember", distinct=True),
        ).order_by("-exact", "-score", "-members", "name")
        return list(clubs.values_list("id", flat=True)[:limit])
