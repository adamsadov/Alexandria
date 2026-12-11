"""
Clean the author bios and book summaries already in the database: Markdown,
HTML and Open Library's "----" related-works lists become plain text (#39).
New imports are cleaned as they come in; this fixes the rows from before.

    python manage.py clean_descriptions            # clean and save
    python manage.py clean_descriptions --dry-run  # only count what would change

Safe to run again: clean text stays as it is.
"""

from django.core.management.base import BaseCommand
from django.db import transaction

from library.models import Author, Book
from library.text import clean_ol_text


class Command(BaseCommand):
    help = "Turn Markdown/HTML in author bios and book summaries into plain text."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Count the changes without saving them.")

    def handle(self, *args, dry_run=False, **options):
        with transaction.atomic():
            bios = self._clean(Author, "biography", dry_run)
            summaries = self._clean(Book, "summary", dry_run)
            if dry_run:
                transaction.set_rollback(True)

        verb = "Would clean" if dry_run else "Cleaned"
        self.stdout.write(self.style.SUCCESS(f"{verb} {bios} author bios and {summaries} book summaries."))

    def _clean(self, model, field, dry_run):
        changed = []
        rows = model.objects.exclude(**{f"{field}__isnull": True}).only("pk", field)
        for row in rows.iterator(chunk_size=500):
            before = getattr(row, field)
            after = clean_ol_text(before)
            if after != before:
                setattr(row, field, after)
                changed.append(row)
        if changed and not dry_run:
            model.objects.bulk_update(changed, [field], batch_size=500)
        return len(changed)
