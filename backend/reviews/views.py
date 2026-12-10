from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema, extend_schema_view, inline_serializer
from rest_framework import serializers, viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from library.models import Review, Book
from .serializers import ReviewSerializer
from django.db.models import Avg
from rest_framework.exceptions import PermissionDenied
from django.db.models import Prefetch

from library.selectors import books_with_details


def reviews_with_details():
    """Reviews with their author and book (cover, authors) loaded: a fixed number of queries per page."""
    return Review.objects.select_related("user").prefetch_related(
        Prefetch("book", queryset=books_with_details()))


class IsOwnerOrReadOnly(permissions.BasePermission):
    """
    Custom permission to only allow owners of a review to edit or delete it.
    """
    def has_object_permission(self, request, view, obj):
        # Read permissions are allowed to any request
        if request.method in permissions.SAFE_METHODS:
            return True
            
        # Allow the flag action for any authenticated user
        if view.action == 'flag' and request.method == 'POST':
            return True
            
        # Write permissions are only allowed to the owner of the review
        return obj.user == request.user

BOOK_ID = OpenApiParameter("book_id", str, description="Open Library work id, e.g. OL123W")
REQUIRED_BOOK_ID = OpenApiParameter("book_id", str, required=True, description="Open Library work id, e.g. OL123W")
SORTING = [
    OpenApiParameter("sort_by", str, description="A review field, e.g. created_on (default) or rating"),
    OpenApiParameter("sort_order", str, enum=["asc", "desc"], description="Default desc"),
    OpenApiParameter("hide_flagged", bool, description="Hide reviews flagged 3+ times; default true"),
]


@extend_schema_view(
    list=extend_schema(parameters=[BOOK_ID, OpenApiParameter("user_id", int), *SORTING]),
)
class ReviewViewSet(viewsets.ModelViewSet):
    serializer_class = ReviewSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly, IsOwnerOrReadOnly]
    
    def get_queryset(self):
        queryset = reviews_with_details()
        
        # Filter by book if book_id is provided
        book_id = self.request.query_params.get('book_id', None)
        if book_id:
            queryset = queryset.filter(book__book_id=book_id)
        
        # Filter by user if user_id is provided
        user_id = self.request.query_params.get('user_id', None)
        if user_id:
            queryset = queryset.filter(user__id=user_id)
        
        # Sort results
        sort_by = self.request.query_params.get('sort_by', 'created_on')
        sort_order = self.request.query_params.get('sort_order', 'desc')
        
        if sort_order.lower() == 'asc':
            queryset = queryset.order_by(sort_by)
        else:  # Default to descending
            queryset = queryset.order_by(f'-{sort_by}')
        
        # Hide flagged reviews (if flagged_count >= 3)
        hide_flagged = self.request.query_params.get('hide_flagged', 'true') == 'true'
        if hide_flagged:
            queryset = queryset.filter(flagged_count__lt=3)
        
        return queryset
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)
    
    def perform_destroy(self, instance):
        # Store the book for later use
        book = instance.book
        
        # Delete the review
        instance.delete()
        
        # Update the book's average rating
        self._update_book_average_rating(book)
        
    def _update_book_average_rating(self, book):
        from decimal import Decimal
        
        # Calculate new average from all reviews
        reviews = Review.objects.filter(book=book)
        if reviews.exists():
            avg_rating = reviews.aggregate(Avg('rating'))['rating__avg']
            # Convert to Decimal before assigning
            book.average_rating = Decimal(str(avg_rating))
        else:
            # Using decimal object
            book.average_rating = Decimal('0.00')
        book.save()
    
    @extend_schema(request=None, responses=inline_serializer("ReviewFlagged", {
        "status": serializers.CharField(), "flagged_count": serializers.IntegerField()}))
    @action(detail=True, methods=['post'])
    def flag(self, request, pk=None):
        # Check if the user is authenticated
        if not request.user.is_authenticated:
            return Response({'error': 'Authentication required'}, 
                          status=status.HTTP_401_UNAUTHORIZED)
                          
        review = self.get_object()
        review.flagged_count += 1
        review.save()
        return Response({'status': 'review flagged', 'flagged_count': review.flagged_count})
    
    @action(detail=False, methods=['get'])
    def user_reviews(self, request):
        if not request.user.is_authenticated:
            return Response({'error': 'Authentication required'}, 
                          status=status.HTTP_401_UNAUTHORIZED)
        
        reviews = reviews_with_details().filter(user=request.user)
        page = self.paginate_queryset(reviews)
        
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        
        serializer = self.get_serializer(reviews, many=True)
        return Response(serializer.data)
    
    @extend_schema(parameters=[REQUIRED_BOOK_ID], responses=inline_serializer("BookReviewStats", {
        "book_id": serializers.CharField(),
        "title": serializers.CharField(),
        "average_rating": serializers.DecimalField(max_digits=3, decimal_places=2),
        "review_count": serializers.IntegerField(),
        "rating_distribution": serializers.DictField(child=serializers.IntegerField(),
                                                     help_text="Number of reviews per star, keys 1 to 5"),
    }))
    @action(detail=False, methods=['get'])
    def book_stats(self, request):
        book_id = request.query_params.get('book_id', None)
        if not book_id:
            return Response({'error': 'book_id parameter is required'}, 
                          status=status.HTTP_400_BAD_REQUEST)
        
        try:
            book = Book.objects.get(book_id=book_id)
        except Book.DoesNotExist:
            return Response({'error': 'Book not found'}, 
                          status=status.HTTP_404_NOT_FOUND)
        
        reviews = Review.objects.filter(book=book)
        review_count = reviews.count()
        
        # Initialize rating counts
        rating_counts = {i: 0 for i in range(1, 6)}
        
        # Count reviews by rating
        for review in reviews:
            # Convert decimal to int for counting
            rating_int = int(review.rating)
            if 1 <= rating_int <= 5:
                rating_counts[rating_int] += 1
        
        stats = {
            'book_id': book.book_id,
            'title': book.title,
            'average_rating': book.average_rating,
            'review_count': review_count,
            'rating_distribution': rating_counts
        }
        
        return Response(stats)
        
    @extend_schema(parameters=[REQUIRED_BOOK_ID], responses={
        200: ReviewSerializer, 204: OpenApiResponse(description="You haven't reviewed this book")})
    @action(detail=False, methods=['get'])
    def my_book_review(self, request):
        """
        Get the current user's review for a specific book
        """
        if not request.user.is_authenticated:
            return Response({'error': 'Authentication required'}, 
                          status=status.HTTP_401_UNAUTHORIZED)
                          
        book_id = request.query_params.get('book_id', None)
        if not book_id:
            return Response({'error': 'book_id parameter is required'}, 
                          status=status.HTTP_400_BAD_REQUEST)
        
        try:
            book = Book.objects.get(book_id=book_id)
        except Book.DoesNotExist:
            return Response({'error': 'Book not found'}, 
                          status=status.HTTP_404_NOT_FOUND)
        
        # Get user's review for this book
        review = reviews_with_details().filter(user=request.user, book=book).first()
        
        if review:
            serializer = self.get_serializer(review)
            return Response(serializer.data)
        else:
            return Response(None, status=status.HTTP_204_NO_CONTENT)

    @extend_schema(parameters=[
        REQUIRED_BOOK_ID,
        OpenApiParameter("rating", int, enum=[1, 2, 3, 4, 5], description=(
            "Only reviews with this many whole stars: 3 means 3.00 to 3.99, matching "
            "book_stats' rating_distribution. Overrides min_rating.")),
        OpenApiParameter("min_rating", int, description="Only reviews rated at least this"),
        *SORTING],
                   responses=ReviewSerializer(many=True))
    @action(detail=False, methods=['get'])
    def other_reviews(self, request):
        """
        Get all reviews for a book EXCEPT the current user's review
        """
        book_id = request.query_params.get('book_id', None)
        if not book_id:
            return Response({'error': 'book_id parameter is required'}, 
                          status=status.HTTP_400_BAD_REQUEST)
        
        try:
            book = Book.objects.get(book_id=book_id)
        except Book.DoesNotExist:
            return Response({'error': 'Book not found'}, 
                          status=status.HTTP_404_NOT_FOUND)
        
        # Get all reviews for this book except the current user's
        reviews = reviews_with_details().filter(book=book)
        if request.user.is_authenticated:
            reviews = reviews.exclude(user=request.user)
        
        # Apply sorting
        sort_by = request.query_params.get('sort_by', 'created_on')
        sort_order = request.query_params.get('sort_order', 'desc')
        
        if sort_order.lower() == 'asc':
            reviews = reviews.order_by(sort_by)
        else:  # Default to descending
            reviews = reviews.order_by(f'-{sort_by}')
        
        # Rating filter: an exact star count (bucketed like book_stats), or a minimum
        stars = request.query_params.get('rating', '')
        min_rating = request.query_params.get('min_rating', '')
        if stars:
            if not stars.isdigit() or not 1 <= int(stars) <= 5:
                return Response({'error': 'rating must be a whole number from 1 to 5'},
                                status=status.HTTP_400_BAD_REQUEST)
            stars = int(stars)
            reviews = reviews.filter(rating__gte=stars, rating__lt=stars + 1)
        elif min_rating.isdigit():
            reviews = reviews.filter(rating__gte=int(min_rating))
        
        # Hide flagged reviews (if flagged_count >= 3)
        hide_flagged = request.query_params.get('hide_flagged', 'true') == 'true'
        if hide_flagged:
            reviews = reviews.filter(flagged_count__lt=3)
        
        # Apply pagination
        page = self.paginate_queryset(reviews)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        
        serializer = self.get_serializer(reviews, many=True)
        return Response(serializer.data)