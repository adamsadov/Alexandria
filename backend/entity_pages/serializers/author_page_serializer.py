from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from django.db.models import F, OuterRef, Subquery
from library.models import Author, Book, CoverImage

from .shapes import AuthorBookSerializer

class AuthorPageSerializer(serializers.ModelSerializer):
    """
    Serializer for the Author Page view
    """
    books = serializers.SerializerMethodField()
    
    class Meta:
        model = Author
        fields = [
            'author_id',
            'name',
            'biography',
            'author_image',
            'books'
        ]
    
    @extend_schema_field(AuthorBookSerializer(many=True))
    def get_books(self, obj):
        """This author's books, newest first (undated ones last), with enough to show a hover card."""
        # subquery to get cover image
        cover_subquery = CoverImage.objects.filter(
            edition__book=OuterRef('pk'),
            is_primary=True
        ).values('image_url')[:1]
        
        # Get books list sorted by published year
        books = (
            Book.objects.filter(authors=obj)
            .annotate(cover_image=Subquery(cover_subquery))
            .prefetch_related('genres')
            .order_by(F('year_published').desc(nulls_last=True), 'title')
        )
        
        # Return list of books: dictionary with attributes. 
        return [
            {
                'id': book.book_id,
                'title': book.title,
                'cover_image': book.cover_image,
                'year_published': book.year_published,
                'average_rating': book.average_rating,
                'summary': book.summary,
                'genres': [g.name for g in book.genres.all()],
            }
            for book in books
        ]