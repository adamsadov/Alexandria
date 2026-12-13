"use client";

/**
 * About the club: its own page, written by the owners in Markdown, beside a
 * card of plain facts. Owners edit it in place (Write / Preview).
 */
import { useState } from "react";
import dynamic from "next/dynamic";
import { CalendarDays, Lock, Pencil, Unlock, Users } from "lucide-react";
import { plural, type ClubDetail } from "@/lib/clubs";
import { updateClub } from "@/lib/clubRoom";
import { ReportButton } from "../room/Social";
import styles from "./About.module.css";

const Markdown = dynamic(() => import("react-markdown"), { ssr: false });

export function AboutTab({ club, isOwner, onChanged }: { club: ClubDetail; isOwner: boolean; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(club.about_content ?? "");
  const [mode, setMode] = useState<"write" | "preview">("write");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const about = club.about_content?.trim();
  const since = club.created_on
    ? new Date(club.created_on).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : null;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await updateClub(club.id, { about_content: draft });
      await onChanged();
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the page.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.about}>
      <article className={styles.page}>
        <div className={styles.pageHead}>
          <h2 className={styles.heading}>About {club.name}</h2>
          {isOwner && !editing && (
            <button data-action="edit"
              type="button"
              className={styles.edit}
              onClick={() => {
                setDraft(club.about_content ?? "");
                setMode("write");
                setEditing(true);
              }}
            >
              <Pencil aria-hidden />
              {about ? "Edit" : "Write it"}
            </button>
          )}
        </div>

        {editing ? (
          <div className={styles.editor}>
            <div className={styles.modes} role="tablist" aria-label="Editor">
              {(["write", "preview"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  className={styles.mode}
                  onClick={() => setMode(m)}
                >
                  {m === "write" ? "Write" : "Preview"}
                </button>
              ))}
              <span className={styles.hint}>Markdown works: **bold**, _italics_, # headings, - lists</span>
            </div>
            {mode === "write" ? (
              <textarea
                className={styles.textarea}
                value={draft}
                rows={14}
                maxLength={20000}
                autoFocus
                aria-label="About the club"
                placeholder={"# Welcome\n\nWho the club is for, how often you meet, house rules…"}
                onChange={(e) => setDraft(e.target.value)}
              />
            ) : (
              <div className={`${styles.prose} ${styles.preview}`}>
                {draft.trim() ? <Markdown>{draft}</Markdown> : <p className={styles.quiet}>Nothing to preview yet.</p>}
              </div>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            <div className={styles.actions}>
              <button type="button" className={styles.secondary} onClick={() => setEditing(false)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className={styles.primary} onClick={save} disabled={busy}>
                {busy ? "Saving" : "Save the page"}
              </button>
            </div>
          </div>
        ) : about ? (
          <div className={styles.prose}>
            <Markdown>{about}</Markdown>
          </div>
        ) : (
          <p className={styles.quiet}>
            {club.club_desc ||
              (isOwner
                ? "Tell readers who the club is for, how often you meet and what the house rules are."
                : "The owners haven't written this page yet.")}
          </p>
        )}
      </article>

      <aside className={styles.facts} aria-label="The club in brief">
        <dl>
          <div>
            <dt>
              <Users aria-hidden /> Members
            </dt>
            <dd>{plural(club.member_count, "reader")}</dd>
          </div>
          <div>
            <dt>{club.is_private ? <Lock aria-hidden /> : <Unlock aria-hidden />} Access</dt>
            <dd>{club.is_private ? "Invite-only" : "Open to anyone"}</dd>
          </div>
          {since && (
            <div>
              <dt>
                <CalendarDays aria-hidden /> Founded
              </dt>
              <dd>{since}</dd>
            </div>
          )}
        </dl>
        <ReportButton kind="club" target={club.id} label className={styles.report} />
      </aside>
    </div>
  );
}
