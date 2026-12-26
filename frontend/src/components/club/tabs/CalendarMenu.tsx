"use client";

/**
 * "Add to my calendar": press it and say which one. Google and Outlook open
 * with the event filled in; the rest take the .ics file (lib/calendarLinks).
 */
import { useEffect } from "react";
import { ArrowUpRight, CalendarPlus, Download } from "lucide-react";
import { useFloatingPanel } from "@/components/ui/useFloatingPanel";
import { calendarChoices } from "@/lib/calendarLinks";
import type { ClubEvent } from "@/lib/clubRoom";
import styles from "./Events.module.css";

export function CalendarMenu({
  event,
  clubId,
  clubName,
  className,
}: {
  event: ClubEvent;
  clubId: number;
  clubName: string;
  className?: string;
}) {
  const panel = useFloatingPanel<HTMLButtonElement>();
  const { open, panel: menu } = panel;

  useEffect(() => {
    if (open) menu.current?.querySelector("a")?.focus({ preventScroll: true });
  }, [open, menu]);

  return (
    <>
      <button
        ref={panel.trigger}
        data-action="add"
        type="button"
        className={className ?? styles.calendarButton}
        aria-haspopup="dialog"
        aria-expanded={panel.open}
        onClick={panel.toggle}
      >
        <CalendarPlus aria-hidden />
        Add to my calendar
      </button>
      {panel.open && (
        <div {...panel.props} className={styles.calendars} role="dialog" aria-label="Which calendar do you use?">
          <p>Which calendar do you use?</p>
          <ul>
            {calendarChoices(event, clubId, clubName).map((c) => (
              <li key={c.key}>
                <a
                  href={c.href}
                  {...(c.file ? {} : { target: "_blank", rel: "noopener noreferrer" })}
                  onClick={() => panel.close()}
                >
                  <span>
                    <strong>{c.name}</strong>
                    <small>{c.hint}</small>
                  </span>
                  {c.file ? <Download aria-hidden /> : <ArrowUpRight aria-hidden />}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
