"""
Re-encode the profile and club pictures already stored, the way new uploads
are: upright, cropped to shape around the middle, shrunk, no metadata, WebP
with a UUID name. Updates the stored URL and deletes the old file.

    python manage.py reencode_pictures           # a dry run: lists what would change
    python manage.py reencode_pictures --apply   # does it

Pictures that are already WebP files named by us, or that point elsewhere
(another site), are left alone. A file that's missing or unreadable is
reported and skipped.
"""
import re

from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand

from accounts.models import User
from library.images import (
    CLUB_PICTURE, PROFILE_PICTURE, PictureProblem, delete_picture, open_upload, process, store, stored_name,
)
from library.models import BookClub

DONE = re.compile(r"^\d+_[0-9a-f]{32}\.webp$")


class Command(BaseCommand):
    help = "Re-encode stored profile and club pictures as WebP (a dry run unless --apply)"

    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true", help="Make the changes (otherwise only list them)")

    def handle(self, *args, apply=False, **options):
        counts = {"done": 0, "skipped": 0, "failed": 0}
        for kind, rows, field in (
            (PROFILE_PICTURE, User.objects.exclude(profile_pic__isnull=True).exclude(profile_pic=""), "profile_pic"),
            (CLUB_PICTURE, BookClub.objects.exclude(club_image__isnull=True).exclude(club_image=""), "club_image"),
        ):
            for row in rows.order_by("pk"):
                url = getattr(row, field)
                name = stored_name(url, kind)
                if not name or DONE.match(name.rsplit("/", 1)[-1]):
                    counts["skipped"] += 1
                    continue
                label = f"{kind.folder} #{row.pk}: {name}"
                if not default_storage.exists(name):
                    self.stdout.write(self.style.WARNING(f"missing  {label}"))
                    counts["failed"] += 1
                    continue
                try:
                    with default_storage.open(name, "rb") as source:
                        image = process(open_upload(source), kind)
                except PictureProblem as problem:
                    self.stdout.write(self.style.WARNING(f"unusable {label} ({problem})"))
                    counts["failed"] += 1
                    continue
                if not apply:
                    self.stdout.write(f"would re-encode {label} ({image.width}x{image.height})")
                    counts["done"] += 1
                    continue
                new_url = store(image, kind, row.pk)
                setattr(row, field, new_url)
                row.save(update_fields=[field])
                delete_picture(url, kind)
                self.stdout.write(self.style.SUCCESS(f"re-encoded {label} -> {new_url}"))
                counts["done"] += 1

        verb = "Re-encoded" if apply else "Would re-encode"
        self.stdout.write(f"{verb} {counts['done']}; skipped {counts['skipped']}; couldn't read {counts['failed']}.")
