"""
Finding other readers, and your friends.

    GET /api/auth/users/search/?q=hypatia   readers by username
    GET /api/auth/friends/                  your friends

Both answer with the same small "reader card": name, picture, a short bio,
counts (counted from what the viewer may see, like the profile page),
how many clubs you share, and where you stand with them (friends, or a
friend request either way; social/friends.py).

Who can turn up: active accounts that have picked a username. Sign-up sets
the username to the email until the reader chooses one, so any username that
looks like an email is left out, and emails are never searched or returned.
You never find yourself.

How a reader matches the query q: their username is word-similar to q (GIN
trigram index user_username_trgm, like bookclubs/search.py does clubs), so
"hypatia" finds hypatia_reads and "hypatai" still finds Hypatia. Bios aren't
searched: a name is what you look someone up by.
Queries under 3 characters can't form trigrams: they match a username prefix.

Ranking: exact username, then usernames starting with q, then the best
similarity, then readers you share a club with, then most books read.
"""
from django.contrib.postgres.search import TrigramWordSimilarity
from django.db import connection, transaction
from django.db.models import (Case, Count, IntegerField, OuterRef, Q, Subquery, Value, When)
from django.db.models.functions import Coalesce, Lower

from bookclubs.permissions import visible_clubs
from library.models import ClubMember, Friendship, RequestKind, RequestStatus, ShelfEdition, User, UserProfile, UserRequest

WORD_SIMILARITY_THRESHOLD = 0.45
MIN_TRIGRAM_LENGTH = 3
DEFAULT_LIMIT = 20
MAX_LIMIT = 50
#: How much of a bio a reader card shows
CARD_BIO_LENGTH = 140


def findable_readers(viewer):
    """Readers ``viewer`` may find: active, with a chosen username, not themselves."""
    readers = User.objects.filter(is_active=True).exclude(username__contains="@")
    if viewer.is_authenticated:
        readers = readers.exclude(pk=viewer.pk)
    return readers


def friend_ids(user):
    """Ids of ``user``'s friends (a subquery; a friendship is stored once per pair)."""
    as_one = Friendship.objects.filter(user_one=user).values("user_two")
    as_two = Friendship.objects.filter(user_two=user).values("user_one")
    return as_one.union(as_two)


def with_card(readers, viewer):
    """
    Annotate ``readers`` with everything a reader card shows, in one query:
    books read (public Read shelves), clubs ``viewer`` may see, clubs shared
    with ``viewer``, and when they became friends (None if they aren't).
    """
    def count(qs):
        return Coalesce(Subquery(qs.order_by().values("n")[:1], output_field=IntegerField()), Value(0))

    books_read = (ShelfEdition.objects
                  .filter(shelf__user=OuterRef("pk"), shelf__shelf_type="Read", shelf__is_private=False)
                  .values("shelf__user").annotate(n=Count("edition__book_id", distinct=True)))
    clubs = (ClubMember.objects.filter(user=OuterRef("pk"), club__in=visible_clubs(viewer))
             .values("user").annotate(n=Count("id")))
    shared = (ClubMember.objects
              .filter(user=OuterRef("pk"), club_id__in=ClubMember.objects.filter(user=viewer).values("club_id"))
              .values("user").annotate(n=Count("id")))
    since = Friendship.objects.filter(
        Q(user_one=viewer, user_two=OuterRef("pk")) | Q(user_one=OuterRef("pk"), user_two=viewer)
    ).values("created_on")[:1]
    bio = UserProfile.objects.filter(user=OuterRef("pk")).values("bio")[:1]
    requests = UserRequest.objects.filter(kind=RequestKind.FRIEND)
    # as social/friends.relationship decides it: theirs waiting on the viewer, else the viewer's still open
    received = requests.filter(sender=OuterRef("pk"), recipient=viewer, status=RequestStatus.PENDING).values("id")[:1]
    sent = requests.filter(sender=viewer, recipient=OuterRef("pk"),
                           status__in=[RequestStatus.PENDING, RequestStatus.DECLINED]).values("id")[:1]
    return readers.annotate(
        books_read=count(books_read),
        club_count=count(clubs),
        shared_clubs=count(shared),
        friends_since=Subquery(since),
        card_bio=Subquery(bio),
        request_received=Subquery(received),
        request_sent=Subquery(sent),
    )


def short_bio(bio):
    """A bio cut to about CARD_BIO_LENGTH characters, at a word."""
    bio = " ".join((bio or "").split())
    if len(bio) <= CARD_BIO_LENGTH:
        return bio
    cut = bio[:CARD_BIO_LENGTH].rsplit(" ", 1)[0].rstrip(",.;:—-")
    return f"{cut}…"


def reader_card(reader):
    """A reader annotated by ``with_card``, as the API sends it."""
    return {
        "id": reader.id,
        "username": reader.username,
        "profile_pic": reader.profile_pic or None,
        "bio": short_bio(reader.card_bio),
        "date_joined": reader.date_joined,
        "counts": {"books_read": reader.books_read, "clubs": reader.club_count},
        "shared_clubs": reader.shared_clubs,
        "is_friend": reader.friends_since is not None,
        "friends_since": reader.friends_since,
        "relationship": card_relationship(reader),
    }


def card_relationship(reader):
    if reader.friends_since is not None:
        return {"status": "friends", "request_id": None}
    if reader.request_received:
        return {"status": "request_received", "request_id": reader.request_received}
    if reader.request_sent:
        return {"status": "request_sent", "request_id": reader.request_sent}
    return {"status": "none", "request_id": None}


def clean_query(query):
    return " ".join((query or "").split())[:60]


def matching_reader_ids(query):
    """Ids of readers whose username matches ``query``; see the module docstring."""
    if len(query) < MIN_TRIGRAM_LENGTH:
        return User.objects.filter(username__istartswith=query).values("id")
    return User.objects.filter(username__trigram_word_similar=query).values("id")


def search_readers(viewer, query, limit=DEFAULT_LIMIT):
    """Reader cards matching ``query``, best first."""
    query = clean_query(query)
    if not query:
        return []
    limit = max(1, min(int(limit), MAX_LIMIT))

    with transaction.atomic():
        if connection.vendor == "postgresql":
            with connection.cursor() as cursor:
                cursor.execute("SELECT set_config('pg_trgm.word_similarity_threshold', %s, true)",
                               [str(WORD_SIMILARITY_THRESHOLD)])
        ids = list(matching_reader_ids(query).values_list("id", flat=True)[:500])
        if not ids:
            return []
        readers = with_card(findable_readers(viewer).filter(id__in=ids), viewer).annotate(
            exact=Case(When(username__iexact=query, then=Value(2)),
                       When(username__istartswith=query, then=Value(1)),
                       default=Value(0), output_field=IntegerField()),
            score=Coalesce(TrigramWordSimilarity(query.lower(), Lower("username")), Value(0.0)),
        ).order_by("-exact", "-score", "-shared_clubs", "-books_read", "username")
        return [reader_card(r) for r in readers[:limit]]


def friends_of(user):
    """``user``'s friends as reader cards, by name."""
    readers = User.objects.filter(is_active=True, id__in=friend_ids(user))
    return [reader_card(r) for r in with_card(readers, user).order_by(Lower("username"))]
