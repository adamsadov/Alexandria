from rest_framework import serializers


class UserBookProgressSerializer(serializers.Serializer):
    """Body of PUT /api/progress/<book_id>/."""
    page_num = serializers.IntegerField(required=True, min_value=0)
