"""
The nested objects the book, author and edition pages return, for the API docs.

The page serializers build these as dicts in their get_* methods; these
classes describe them so /api/schema/ (and the generated frontend types)
show their real fields.
"""
from rest_framework import serializers


class GenreRefSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class AuthorRefSerializer(serializers.Serializer):
    id = serializers.CharField(help_text="Open Library author id, e.g. OL123A")
    name = serializers.CharField()
    author_image = serializers.CharField(allow_null=True)


class EditionSummarySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    isbn = serializers.CharField()
    kind = serializers.CharField()
    publication_year = serializers.IntegerField(allow_null=True)
    cover_image = serializers.CharField(allow_null=True)
    publisher_name = serializers.CharField(allow_null=True, required=False)


class PrimaryEditionSerializer(EditionSummarySerializer):
    page_count = serializers.IntegerField(allow_null=True)
    language = serializers.CharField(allow_null=True)
    publisher_name = serializers.CharField(allow_null=True)


class AuthorBookSerializer(serializers.Serializer):
    id = serializers.CharField(help_text="Open Library work id, e.g. OL123W")
    title = serializers.CharField()
    cover_image = serializers.CharField(allow_null=True)
    year_published = serializers.IntegerField(allow_null=True)
    average_rating = serializers.DecimalField(max_digits=3, decimal_places=2, allow_null=True)
    summary = serializers.CharField(allow_null=True)
    genres = serializers.ListField(child=serializers.CharField())


class BookInfoSerializer(serializers.Serializer):
    """The parent book on an edition page."""
    id = serializers.CharField(help_text="Open Library work id, e.g. OL123W")
    title = serializers.CharField()
    authors = AuthorRefSerializer(many=True)
    summary = serializers.CharField(allow_null=True)
    average_rating = serializers.DecimalField(max_digits=3, decimal_places=2, allow_null=True)
    year_published = serializers.IntegerField(allow_null=True)
    original_language = serializers.CharField(allow_null=True)
    genres = GenreRefSerializer(many=True)
    cover_image = serializers.CharField(allow_null=True)


class UserBookStatusSerializer(serializers.Serializer):
    """Added to the book and edition pages when you track the book."""
    read_status = serializers.CharField(allow_null=True)
    is_owned = serializers.BooleanField()
