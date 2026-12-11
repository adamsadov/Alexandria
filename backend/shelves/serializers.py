from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from library.models import Shelf, ShelfEdition, Edition
from library.selectors import default_edition, edition_cover

class ShelfSerializer(serializers.ModelSerializer):
    """Serializer for shelf model"""
    
    class Meta:
        model = Shelf
        fields = ['id', 'name', 'shelf_desc', 'shelf_img', 'is_private', 'shelf_type', 'creation_date']
        read_only_fields = ['id', 'creation_date']
        
    def validate_name(self, value):
        """Validate shelf name"""
        request = self.context.get('request')
        user = request.user
        
        # Check for existing shelf with same name for this user
        if request and request.method == 'POST':  # Only apply on creation
            if Shelf.objects.filter(user=user, name=value).exists():
                raise serializers.ValidationError("You already have a shelf with this name.")
                
        return value
    def update(self, instance, validated_data):
        """
        On update (PUT/PATCH), ignore any 'shelf_type' field
        so the shelf_type remains whatever it was originally.
        """
        if 'shelf_type' in validated_data:
            validated_data.pop('shelf_type')
        return super().update(instance, validated_data)
    

class AddEditionToShelfSerializer(serializers.Serializer):
    """
    Serializer for adding an edition to a shelf.
    
    This serializer validates that:
    1. The edition exists
    2. The edition is not already on this shelf
    
    It returns the ShelfEdition object representing the relationship.
    """
    edition_id = serializers.IntegerField(required=False)
    # Or a book (its database id, as search returns it): the book's default
    # edition goes on the shelf, so a book can be shelved straight from search.
    book = serializers.IntegerField(required=False)

    def validate_edition_id(self, value):
        """
        Validate that the edition exists.
        """
        if not Edition.objects.filter(pk=value).exists():
            raise serializers.ValidationError("Edition does not exist.")
        return value

    def validate(self, data):
        """
        Resolve a book to its edition, and refuse a book already on this shelf.
        """
        shelf = self.context.get('shelf')
        if data.get('edition_id') is None:
            if data.get('book') is None:
                raise serializers.ValidationError("Send an edition_id or a book.")
            edition = default_edition(data['book'])
            if edition is None:
                raise serializers.ValidationError({"book": "That book has no editions to shelve."})
            data['edition_id'] = edition.pk
            # Any edition of the book counts as already on the shelf
            if ShelfEdition.objects.filter(shelf=shelf, edition__book_id=data['book']).exists():
                raise serializers.ValidationError("This book is already on this shelf.")

        if ShelfEdition.objects.filter(shelf=shelf, edition_id=data['edition_id']).exists():
            raise serializers.ValidationError(
                "This edition is already on this shelf."
            )

        return data
    
    def create(self, validated_data):
        """
        Create a new ShelfEdition relationship.
        """
        shelf = self.context.get('shelf')
        edition_id = validated_data.get('edition_id')
        
        shelf_edition = ShelfEdition.objects.create(
            shelf=shelf,
            edition_id=edition_id
        )
        
        return shelf_edition

class ShelfAuthorSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class ShelfEditionSerializer(serializers.ModelSerializer):
    """
    Serializer for ShelfEdition model for read operations.
    """
    edition_id = serializers.IntegerField(source='edition.id')
    edition_title = serializers.CharField(source='edition.book.title', read_only=True)
    edition_format = serializers.CharField(source='edition.kind', read_only=True)
    isbn = serializers.CharField(source='edition.isbn', read_only=True)
    publication_year = serializers.IntegerField(source='edition.publication_year', read_only=True)
    cover_image = serializers.SerializerMethodField()
    authors = serializers.SerializerMethodField()
    # The book behind the edition, for links and the hover card
    book_id = serializers.CharField(source='edition.book.book_id', read_only=True)
    year_published = serializers.IntegerField(source='edition.book.year_published', read_only=True, allow_null=True)
    average_rating = serializers.DecimalField(source='edition.book.average_rating', max_digits=3,
                                              decimal_places=2, read_only=True, allow_null=True)
    summary = serializers.CharField(source='edition.book.summary', read_only=True, allow_null=True)
    genres = serializers.SerializerMethodField()
    
    class Meta:
        model = ShelfEdition
        fields = [
            'id', 'edition_id', 'edition_title', 'edition_format',
            'isbn', 'publication_year', 'cover_image', 'authors',
            'book_id', 'year_published', 'average_rating', 'summary', 'genres',
        ]
    
    def get_cover_image(self, obj) -> str | None:
        """The edition's own cover: its primary image, else its first one."""
        return edition_cover(obj.edition)

    def get_genres(self, obj) -> list[str]:
        return [genre.name for genre in obj.edition.book.genres.all()]

    @extend_schema_field(ShelfAuthorSerializer(many=True))
    def get_authors(self, obj):
        """
        Get a list of the book's authors.
        """
        return [
            {'id': author.id, 'name': author.name}
            for author in obj.edition.book.authors.all()
        ]

class ShelfMembershipSerializer(serializers.Serializer):
    """One of your shelves, with the editions of a given book it holds."""
    id = serializers.IntegerField()
    name = serializers.CharField()
    shelf_type = serializers.CharField()
    is_private = serializers.BooleanField()
    edition_ids = serializers.ListField(child=serializers.IntegerField())
