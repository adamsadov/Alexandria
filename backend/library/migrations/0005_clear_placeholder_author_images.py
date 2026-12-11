"""
Authors without a photo used to get a via.placeholder.com URL, which the app
showed as a grey "Author" square instead of the author's initials (#38).
Empty the field instead: the frontend draws initials when there's no photo.
"""

from django.db import migrations


def clear_placeholders(apps, schema_editor):
    Author = apps.get_model("library", "Author")
    Author.objects.filter(author_image__contains="placeholder.com").update(author_image=None)


class Migration(migrations.Migration):

    dependencies = [
        ("library", "0004_author_keys"),
    ]

    operations = [
        # Nothing to restore going back: the placeholders carried no information
        migrations.RunPython(clear_placeholders, migrations.RunPython.noop),
    ]
