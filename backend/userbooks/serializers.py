from rest_framework import serializers


class ReadingPageUpdateSerializer(serializers.Serializer):
    """Body of PATCH /api/progress/<book_id>/."""
    page = serializers.IntegerField(help_text="The page you're on. Kept between 0 and 20000.")


class ReadingClubSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class ReadingPageSerializer(serializers.Serializer):
    """Response of GET and PATCH /api/progress/<book_id>/."""
    book_id = serializers.CharField()
    tracking = serializers.BooleanField(help_text="Whether the book is among your books yet")
    page = serializers.IntegerField(help_text="The page you're on (0 before you start)")
    total_pages = serializers.IntegerField(allow_null=True, help_text="The edition's length, when it's known")
    percent = serializers.IntegerField(allow_null=True, help_text="0 to 100, or null when the length is unknown")
    status = serializers.CharField(allow_null=True, help_text="Want to Read, Reading or Read, from your shelves")
    clubs = ReadingClubSerializer(many=True, help_text="Your clubs reading this book right now")
