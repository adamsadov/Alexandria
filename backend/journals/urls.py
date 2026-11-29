"""
Journals and their entries are separate resources; config/urls.py mounts them as

    /api/journals/...         JournalViewSet (incl. my_journals/, for_book/, <id>/entries/)
    /api/journal-entries/...  JournalEntryViewSet

URL names: journals:journal-list, journals:journal-detail, ... and journal-entries:entry-list, journal-entries:entry-detail.
"""
from rest_framework.routers import SimpleRouter

from .views import JournalEntryViewSet, JournalViewSet

app_name = "journals"

_journals = SimpleRouter()
_journals.register(r"", JournalViewSet, basename="journal")
journal_urls = _journals.urls

_entries = SimpleRouter()
_entries.register(r"", JournalEntryViewSet, basename="entry")
entry_urls = _entries.urls

urlpatterns = journal_urls
