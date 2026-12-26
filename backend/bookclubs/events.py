"""
Club events (#61): a discussion night, an author call; with links to an
agenda, a PDF, a Google Doc or a video call.

    GET    /api/bookclubs/clubs/<id>/events/               whoever can see the club
    POST   /api/bookclubs/clubs/<id>/events/               owners
    PATCH  /api/bookclubs/clubs/<id>/events/<pk>/          owners
    DELETE /api/bookclubs/clubs/<id>/events/<pk>/          owners
    GET    /api/bookclubs/clubs/<id>/events/<pk>/calendar/ the event as an .ics file

Events belong to the club, not to its reading schedule, so they outlast the
book; one can point at a stop it's about. A new one lands in every other
member's noticeboard, unless they've muted the club. ``links`` are only ever
addresses (nothing is uploaded), and saving them replaces the whole list.
"""
from datetime import timedelta, timezone as tz

from django.conf import settings
from django.utils import timezone

#: Events have no end time; a calendar app needs one
CALENDAR_LENGTH = timedelta(hours=1)


def _escape(text):
    text = text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")
    return text.replace("\r\n", "\n").replace("\r", "\n").replace("\n", "\\n")


def _fold(line):
    """Lines are at most 75 bytes; the rest carries on after a space (RFC 5545, 3.1)"""
    parts, current, room = [], "", 75
    for char in line:
        if len((current + char).encode()) > room:
            parts.append(current)
            current, room = "", 74
        current += char
    return "\r\n ".join([*parts, current])


def _stamp(moment):
    return moment.astimezone(tz.utc).strftime("%Y%m%dT%H%M%SZ")


def event_page(event):
    return f"{settings.FRONTEND_URL.rstrip('/')}/club/{event.club_id}?tab=schedule&event={event.id}"


def calendar_file(event):
    """The event as iCalendar text. Its UID stays the same, so adding it again updates it."""
    links = [f"{link.label}: {link.url}" if link.label else link.url for link in event.links.all()]
    page = event_page(event)
    about = "\n\n".join(part for part in (event.description, "\n".join(links), page) if part)
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Alexandria//Club events//EN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        f"UID:club-event-{event.id}@alexandria",
        f"DTSTAMP:{_stamp(timezone.now())}",
        f"DTSTART:{_stamp(event.starts_at)}",
        f"DTEND:{_stamp(event.starts_at + CALENDAR_LENGTH)}",
        f"SUMMARY:{_escape(f'{event.title} ({event.club.name})')}",
        f"DESCRIPTION:{_escape(about)}",
        f"URL:{page}",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return "\r\n".join(_fold(line) for line in lines) + "\r\n"
