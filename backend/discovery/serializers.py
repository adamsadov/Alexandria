from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from .models import FeaturedShelf
from library.selectors import edition_cover

class FeaturedAuthorSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class FeaturedBookSerializer(serializers.Serializer):
    """An edition on a featured shelf, with enough of its book for a preview card."""
    id = serializers.IntegerField()
    isbn = serializers.CharField()
    book_id = serializers.CharField(help_text="Open Library work id, used in /book/<book_id>")
    title = serializers.CharField()
    cover_image = serializers.CharField(allow_null=True)
    authors = FeaturedAuthorSerializer(many=True)
    summary = serializers.CharField(allow_null=True)
    year_published = serializers.IntegerField(allow_null=True)
    average_rating = serializers.DecimalField(max_digits=3, decimal_places=2, allow_null=True)
    genres = serializers.ListField(child=serializers.CharField())


class FeaturedShelfSerializer(serializers.ModelSerializer):
    books = serializers.SerializerMethodField()
    
    class Meta:
        model = FeaturedShelf
        fields = ['id', 'display_title', 'description', 'display_type', 'image', 'books']
    
    @extend_schema_field(FeaturedBookSerializer(many=True))
    def get_books(self, obj):
        # Shelf editions come prefetched (with covers and authors) by the view.
        if obj.shelf is None:
            return []
        return [
            {
                'id': edition.id,
                'isbn': edition.isbn,
                'book_id': edition.book.book_id,
                'title': edition.book.title,
                'cover_image': edition_cover(edition),
                'authors': [
                    {'id': author.id, 'name': author.name}
                    for author in edition.book.authors.all()
                ],
                'summary': edition.book.summary,
                'year_published': edition.book.year_published,
                'average_rating': edition.book.average_rating,
                'genres': [genre.name for genre in edition.book.genres.all()],
            }
            for edition in (shelf_edition.edition for shelf_edition in obj.shelf.shelf_books.all())
        ]
