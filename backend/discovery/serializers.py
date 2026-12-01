from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from .models import FeaturedShelf
from library.selectors import edition_cover

class FeaturedAuthorSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class FeaturedBookSerializer(serializers.Serializer):
    """An edition on a featured shelf."""
    id = serializers.IntegerField()
    isbn = serializers.CharField()
    title = serializers.CharField()
    cover_image = serializers.CharField(allow_null=True)
    authors = FeaturedAuthorSerializer(many=True)


class FeaturedShelfSerializer(serializers.ModelSerializer):
    books = serializers.SerializerMethodField()
    
    class Meta:
        model = FeaturedShelf
        fields = ['id', 'display_title', 'description', 'display_type', 'books']
    
    @extend_schema_field(FeaturedBookSerializer(many=True))
    def get_books(self, obj):
        # Shelf editions come prefetched (with covers and authors) by the view.
        if obj.shelf is None:
            return []
        return [
            {
                'id': edition.id,
                'isbn': edition.isbn,
                'title': edition.book.title,
                'cover_image': edition_cover(edition),
                'authors': [
                    {'id': author.id, 'name': author.name}
                    for author in edition.book.authors.all()
                ],
            }
            for edition in (shelf_edition.edition for shelf_edition in obj.shelf.shelf_books.all())
        ]
