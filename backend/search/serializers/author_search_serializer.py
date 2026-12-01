from rest_framework import serializers
from library.models import Author

class AuthorSearchSerializer(serializers.ModelSerializer):
    type = serializers.SerializerMethodField()
    biography = serializers.SerializerMethodField()
    author_image = serializers.SerializerMethodField()
    
    class Meta:
        model = Author
        fields = [
            'type',
            'author_id',
            'name',
            'biography',
            'author_image'
        ]
    
    def get_type(self, obj) -> str:
        return "author"

    def get_biography(self, obj) -> str | None:
        return obj.biography if obj.biography else None
    
    def get_author_image(self, obj) -> str | None:
        return obj.author_image if obj.author_image else None