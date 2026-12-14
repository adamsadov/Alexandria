from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from library.models import Journal, JournalEntry, Book, User, UserBook
from library.selectors import author_names, book_cover, book_page_count
from django_filters import rest_framework as django_filters


class JournalBookSerializer(serializers.ModelSerializer):
    """The book a journal is about, as the journal pages show it (cover, authors, length)."""
    authors = serializers.SerializerMethodField()
    cover_url = serializers.SerializerMethodField()
    page_count = serializers.SerializerMethodField()

    class Meta:
        model = Book
        fields = ["id", "book_id", "title", "authors", "year_published", "cover_url", "page_count"]

    def get_authors(self, obj) -> list[str]:
        return author_names(obj)

    def get_cover_url(self, obj) -> str | None:
        return book_cover(obj)

    def get_page_count(self, obj) -> int | None:
        return book_page_count(obj)

class JournalEntrySerializer(serializers.ModelSerializer):
    """
    Serializer for journal entries.
    Handles validation, creation, and updating of entries.
    """
    user_username = serializers.CharField(source='journal.user_book.user.username', read_only=True)
    book_title = serializers.CharField(source='journal.user_book.book.title', read_only=True)
    word_count = serializers.SerializerMethodField()
    
    class Meta:
        model = JournalEntry
        fields = [
            'id', 'journal', 'title', 'content', 'created_on', 'updated_on', 
            'page_num', 'is_private', 'user_username', 'book_title', 'word_count'
        ]
        read_only_fields = ['created_on', 'updated_on', 'user_username', 'book_title']
    
    def get_word_count(self, obj) -> int:
        """Calculate word count for the entry content"""
        return len(obj.content.split()) if obj.content else 0

    def validate_journal(self, value):
        """Ensure user can only add entries to their own journals"""
        request = self.context.get('request')
        if request and request.user and value.user_book.user != request.user:
            raise serializers.ValidationError("You can only add entries to your own journals.")
        return value

    def validate(self, attrs):
        """An entry's page can't be past the end of the book (its longest edition)."""
        attrs = super().validate(attrs)
        page_num = attrs.get('page_num')
        journal = attrs.get('journal') or getattr(self.instance, 'journal', None)
        if page_num and journal:
            max_pages = journal.user_book.book.max_page_count()
            if max_pages and page_num > max_pages:
                raise serializers.ValidationError(
                    {'page_num': f"This book has at most {max_pages} pages."})
        return attrs


class LatestEntrySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    updated_on = serializers.DateTimeField()
    is_private = serializers.BooleanField()


class JournalSerializer(serializers.ModelSerializer):
    """
    Serializer for journals.
    Handles creation, updating, and listing of journals with optional entry details.
    """
    user_username = serializers.CharField(source='user_book.user.username', read_only=True)
    book_title = serializers.CharField(source='user_book.book.title', read_only=True)
    user_id = serializers.IntegerField(source='user_book.user.id', read_only=True)
    book_id = serializers.CharField(source='user_book.book.book_id', read_only=True)
    entry_count = serializers.SerializerMethodField()
    latest_entry = serializers.SerializerMethodField()
    book_details = JournalBookSerializer(source='user_book.book', read_only=True)
    entries = JournalEntrySerializer(many=True, read_only=True, source='entries.all')
    
    # Add a book field for input - this will be used to create the UserBook relationship
    book = serializers.CharField(write_only=True, required=False)
    
    class Meta:
        model = Journal
        fields = [
            'id', 'user_book', 'user_id', 'book_id', 'book', 'created_on', 'updated_on', 'is_private',
            'user_username', 'book_title', 'book_details', 'entry_count', 'latest_entry', 'entries'
        ]
        read_only_fields = ['created_on', 'updated_on', 'user_username', 'book_title', 'user_id', 'book_id']
        extra_kwargs = {
            'user_book': {'required': False, 'allow_null': True}
        }
    
    def get_entry_count(self, obj) -> int:
        """Get count of entries in this journal (an annotation when the view provides one)"""
        if hasattr(obj, 'entry_total'):
            return obj.entry_total
        return obj.entries.count()
    
    @extend_schema_field(LatestEntrySerializer(allow_null=True))
    def get_latest_entry(self, obj):
        """Get the latest entry if any exists"""
        if hasattr(obj, 'latest_entries'):
            latest = obj.latest_entries[0] if obj.latest_entries else None
        else:
            latest = obj.entries.order_by('-updated_on').first()
        if latest:
            return {
                'id': latest.id,
                'title': latest.title,
                'updated_on': latest.updated_on,
                'is_private': latest.is_private
            }
        return None
    
    def validate(self, data):
        """
        Validate that a user doesn't create duplicate journals for the same book
        """
        book_id = data.pop('book', None)
        request = self.context.get('request')

        # If updating, we skip this validation
        if not self.instance and book_id and request:
            try:
                # Look up book by book_id string
                book = Book.objects.get(book_id=book_id)
                
                # Check if user already has a journal for this book
                if Journal.objects.filter(
                    user_book__user=request.user,
                    user_book__book=book
                ).exists():
                    raise serializers.ValidationError("You already have a journal for this book.")
                
                # Store the book for use in create method
                self._book_for_userbook = book
            except Book.DoesNotExist:
                raise serializers.ValidationError({"book": "Book with this ID does not exist"})
            
        return data
    
    def create(self, validated_data):
        """Create a new journal with UserBook relationship"""
        request = self.context.get('request')
        
        # Check if we have a book from validation
        book = getattr(self, '_book_for_userbook', None)
        
        if book and request:
            # Get or create UserBook
            user_book, _ = UserBook.objects.get_or_create(
                user=request.user,
                book=book
            )
            
            # Set user_book in validated_data
            validated_data['user_book'] = user_book
        
        return super().create(validated_data)


class JournalListSerializer(JournalSerializer):
    """
    Simplified serializer for listing journals without including entries
    """
    class Meta(JournalSerializer.Meta):
        fields = [
            'id', 'user_book', 'user_id', 'book_id', 'created_on', 'updated_on', 'is_private',
            'user_username', 'book_title', 'book_details', 'entry_count', 'latest_entry'
        ]

