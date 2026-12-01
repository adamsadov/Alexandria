from rest_framework import serializers


class UserBookProgressSerializer(serializers.Serializer):
    """Body of PUT /api/progress/<book_id>/."""
    page_num = serializers.IntegerField(required=True, min_value=0)


class BookProgressSerializer(serializers.Serializer):
    """Response of GET and PUT /api/progress/<book_id>/."""
    book_id = serializers.CharField()
    tracking = serializers.BooleanField(help_text="Whether you've added this book to your books")
    page_num = serializers.IntegerField()
    read_status = serializers.CharField(allow_null=True)
    total_pages = serializers.IntegerField(allow_null=True)
    progress_percentage = serializers.FloatField()
