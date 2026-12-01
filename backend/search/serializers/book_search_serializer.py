from rest_framework import serializers
from library.models import Book
from library.selectors import book_cover

class BookSearchSerializer(serializers.ModelSerializer):
    type = serializers.SerializerMethodField()
    authors = serializers.SerializerMethodField()
    genres = serializers.SerializerMethodField()
    cover_image = serializers.SerializerMethodField()

    class Meta:
        model = Book
        fields = [
            'type',
            'id',          # database id: what club/schedule endpoints expect
            'book_id',     # Open Library work id: used in /book/<book_id> URLs
            'title',
            'summary',
            'year_published',
            'authors',
            'genres',
            'cover_image'
        ]

    def get_type(self, obj) -> str:
        return "book"

    def get_authors(self, obj) -> list[str]:
        return [author.name for author in obj.authors.all()]

    def get_genres(self, obj) -> list[str]:
        return [genre.name for genre in obj.genres.all()]

    def get_cover_image(self, obj) -> str | None:
        # search/catalog.py annotates the cover in the same query as the book
        return book_cover(obj)
