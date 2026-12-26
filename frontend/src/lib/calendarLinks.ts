/**
 * "Add to my calendar". Google and Outlook have a page that opens with the
 * event filled in; every other calendar takes the .ics file (the server
 * makes it: backend/bookclubs/events.py). Each one saves the reader's own
 * copy, so a calendar can't tell the club who's coming.
 */
import { eventCalendarUrl, type ClubEvent } from "./clubRoom";
import { isCall } from "./eventLinks";

/** Events have no end; the .ics uses an hour too (CALENDAR_LENGTH) */
export const EVENT_MS = 60 * 60 * 1000;
/** These travel in the address, which can only be so long */
const LONGEST_NOTE = 900;

export type CalendarChoice = { key: string; name: string; hint: string; href: string; file?: boolean };

export function calendarChoices(event: ClubEvent, clubId: number, clubName: string): CalendarChoice[] {
  const start = new Date(event.starts_at);
  const end = new Date(start.getTime() + EVENT_MS);
  const title = `${event.title} (${clubName})`;
  const call = event.links?.find((l) => isCall(l.url))?.url;
  const note = event.description ?? "";
  const about = [
    note.length > LONGEST_NOTE ? `${note.slice(0, LONGEST_NOTE)}…` : note,
    (event.links ?? []).map((l) => (l.label ? `${l.label}: ${l.url}` : l.url)).join("\n"),
    `${window.location.origin}/club/${clubId}?tab=schedule&event=${event.id}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
  // encodeURIComponent, not URLSearchParams: Outlook shows its "+" for a space
  const query = (fields: Record<string, string | undefined>) =>
    Object.entries(fields)
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
      .join("&");
  const outlook = query({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: title,
    startdt: start.toISOString().replace(".000", ""),
    enddt: end.toISOString().replace(".000", ""),
    location: call,
    body: about,
  });

  const google: CalendarChoice = {
    key: "google",
    name: "Google Calendar",
    hint: "Opens filled in, ready to save",
    href: `https://calendar.google.com/calendar/render?${query({
      action: "TEMPLATE",
      text: title,
      dates: `${stamp(start)}/${stamp(end)}`,
      details: about,
      location: call,
    })}`,
  };
  const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
  const iphone = /iPhone|iPad/.test(navigator.userAgent);
  const file: CalendarChoice = {
    key: "file",
    name: apple ? "Apple Calendar" : "Another calendar app",
    hint: iphone ? "Opens on your phone, ready to add" : "Saves a file; open it to add the event",
    href: eventCalendarUrl(clubId, event.id),
    file: true,
  };
  const rest: CalendarChoice[] = [
    { key: "outlook", name: "Outlook.com", hint: "A personal account", href: `https://outlook.live.com/calendar/0/deeplink/compose?${outlook}` },
    { key: "office", name: "Outlook for work or school", hint: "A Microsoft 365 account", href: `https://outlook.office.com/calendar/0/deeplink/compose?${outlook}` },
  ];
  return apple ? [file, google, ...rest] : [google, ...rest, file];
}
