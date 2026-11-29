from rest_framework import serializers
from .models import FeaturedShelf
from library.selectors import edition_cover

class FeaturedShelfSerializer(serializers.ModelSerializer):
    books = serializers.SerializerMethodField()
    
    class Meta:
        model = FeaturedShelf
        fields = ['id', 'display_title', 'description', 'display_type', 'books']
    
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
