from django.db.models import Prefetch
from rest_framework import viewsets
from rest_framework.permissions import AllowAny

from library.selectors import shelf_editions_with_details

from .models import FeaturedShelf
from .serializers import FeaturedShelfSerializer


class FeaturedShelfViewSet(viewsets.ReadOnlyModelViewSet):
    """Shelves picked for the Discover page. Public: anyone can browse them."""
    queryset = (FeaturedShelf.objects.filter(is_active=True).select_related("shelf")
                .prefetch_related(
                    # with covers, authors and genres (see library.selectors)
                    Prefetch("shelf__shelf_books", queryset=shelf_editions_with_details()),
                ))
    serializer_class = FeaturedShelfSerializer
    permission_classes = [AllowAny]
