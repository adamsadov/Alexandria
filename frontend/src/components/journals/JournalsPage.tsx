"use client";

/**
 * /journals: a shelf of notebooks, one for each book you keep a journal on.
 *
 *   ┌──────── green band: "Your journals", how much you've written, [New journal] ───┐
 *   ┌─────────┐ ┌─────────┐ ┌─────────┐
 *   │ ▌┌───┐║ │ │ ▌┌───┐║ │ │ ▌┌───┐║ │   green cloth notebooks: the title and author stamped
 *   │ ▌│Dune▣ │ │ ▌│ ..║ │ │ ▌│ ..║ │   in gold foil, a red strap (with a brass lock when
 *   │ ▌└───┘║ │ │ ▌└───┘║ │ │ ▌└───┘║ │   the journal is private) and a ribbon hanging out.
 *   └──────┬──┘ └─────────┘ └─────────┘   Hovering opens the cover to show the ruled page;
 *                                          a locked one only rattles its lock.
 *   4 entries · written 2 days ago
 *
 * The palette button beside yours changes the cover without opening it.
 * Every notebook opens the journal (/journals/journal/<id>).
 */
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { Kicker } from "@/components/ui/Kicker";
import { joinAuthors } from "@/lib/books";
import {
  fetchMyJournals,
  setJournalColor,
  SignedOutError,
  sinceWritten,
  type JournalColor,
  type JournalSummary,
} from "@/lib/journals";
import { fetchProfile, ProfileNotFoundError } from "@/lib/profile";
import { NewJournalDialog } from "./NewJournalDialog";
import { Foil } from "./Foil";
import { RebindButton } from "./RebindButton";
import { JournalsSkeleton } from "./JournalsSkeleton";
import styles from "./JournalsPage.module.css";
import covers from "./covers.module.css";

type Reader = { id: number; username: string };
type Load =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "missing" }
  | { state: "failed" }
  | { state: "ready"; journals: JournalSummary[]; reader?: Reader };

/** Their name (and whether they're you), then their public journals */
async function fetchReaderJournals(readerId: string, signal: AbortSignal) {
  const [profile, journals] = await Promise.all([fetchProfile(readerId, signal), fetchMyJournals(signal, readerId)]);
  return { journals, reader: profile.is_you ? undefined : { id: profile.id, username: profile.username } };
}

export function JournalsRoute({ readerId }: { readerId?: string } = {}) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ state: "loading" });
    const loading = readerId
      ? fetchReaderJournals(readerId, controller.signal)
      : fetchMyJournals(controller.signal).then((journals) => ({ journals, reader: undefined }));
    loading
      .then(({ journals, reader }) => setLoad({ state: "ready", journals, reader }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setLoad({
          state:
            error instanceof SignedOutError
              ? "signed-out"
              : error instanceof ProfileNotFoundError
                ? "missing"
                : "failed",
        });
      });
    return () => controller.abort();
  }, [attempt, readerId]);

  if (load.state === "loading") {
    return (
      <>
        <SiteHeader />
        <JournalsSkeleton />
      </>
    );
  }
  if (load.state === "signed-out") {
    return (
      <>
        <SiteHeader />
        <LostInStacks
          kicker="Members only"
          title="Your notebooks are under lock and key"
          body="Sign in to keep a journal for each book: what you thought, and the page you were on when you thought it."
          action={{ label: "Sign in", href: "/auth/sign-in?next=/journals" }}
        />
      </>
    );
  }
  if (load.state === "missing") {
    return (
      <>
        <SiteHeader />
        <LostInStacks
          kicker="No such reader"
          title="These journals aren't in the register"
          body="There's no reader here by that number. The link may have a typo in it."
          action={{ label: "Back to Discover", href: "/discovery" }}
        />
      </>
    );
  }
  if (load.state === "failed") {
    return (
      <>
        <SiteHeader />
        <LostInStacks
          kicker="The ink ran dry"
          title="We couldn't bring out your journals"
          body="Something went wrong on our side. Try again in a moment."
          action={{ label: "Try again", onAction: () => setAttempt((n) => n + 1) }}
        />
      </>
    );
  }
  return <JournalsPage journals={load.journals} reader={load.reader} />;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const entryCount = (n: number) => `${n} ${n === 1 ? "entry" : "entries"}`;

/** Your journals; with `reader`, a read-only view of another reader's public ones */
function JournalsPage({ journals, reader }: { journals: JournalSummary[]; reader?: Reader }) {
  const [creating, setCreating] = useState(false);
  const entries = useMemo(() => journals.reduce((sum, j) => sum + j.entry_count, 0), [journals]);
  const sorted = useMemo(
    () =>
      [...journals].sort((a, b) =>
        (b.latest_entry?.updated_on ?? b.updated_on).localeCompare(a.latest_entry?.updated_on ?? a.updated_on),
      ),
    [journals],
  );

  return (
    <>
      <SiteHeader />
      <div className={styles.page} id="content">
        <header className={styles.band}>
          <Image
            src="/landing/library-engraving.jpg"
            alt=""
            aria-hidden
            fill
            priority
            sizes="100vw"
            className={styles.bandArt}
          />
          <div className={styles.bandInner}>
            <div>
              <Kicker on="band">The scriptorium</Kicker>
              <h1 className={styles.title}>{reader ? `${reader.username}'s journals` : "Your journals"}</h1>
              <p className={styles.counts}>
                {reader
                  ? journals.length
                    ? `${plural(journals.length, "notebook")} left open to read, ${entryCount(entries)} in all.`
                    : "Notebooks they've chosen to share show up here."
                  : journals.length
                    ? `${plural(journals.length, "notebook")}, ${entryCount(entries)} written in the margins of your reading.`
                    : "A notebook for every book: what you thought, and the page you were on when you thought it."}
              </p>
            </div>
            {reader ? (
              <Link href={`/profile/${reader.id}`} className={styles.newButton}>
                <span>{reader.username}&rsquo;s profile</span>
              </Link>
            ) : (
              <button data-action="add" type="button" className={styles.newButton} onClick={() => setCreating(true)}>
                <Plus aria-hidden />
                <span>New journal</span>
              </button>
            )}
          </div>
        </header>

        <div className={styles.desk}>
          {sorted.length ? (
            <>
              <div className={styles.deskHead}>
                <h2 className={styles.deskTitle}>{reader ? "On their desk" : "On your desk"}</h2>
                <p className={styles.deskNote}>Most recently written first</p>
              </div>
              <ul className={styles.notebooks}>
                {sorted.map((journal, i) => (
                  <li key={journal.id} style={{ "--i": Math.min(i, 14) } as React.CSSProperties}>
                    <NotebookCard journal={journal} mine={!reader} />
                  </li>
                ))}
              </ul>
            </>
          ) : reader ? (
            <div className={styles.empty}>
              <div className={styles.emptyBook} aria-hidden>
                <span className={styles.emptyLines} />
              </div>
              <div>
                <p className={styles.emptyTitle}>Nothing left open</p>
                <p className={styles.emptyBody}>
                  {reader.username} keeps their journals to themselves for now. Public ones will show up here.
                </p>
              </div>
            </div>
          ) : (
            <div className={styles.empty}>
              <div className={styles.emptyBook} aria-hidden>
                <span className={styles.emptyLines} />
              </div>
              <div>
                <p className={styles.emptyTitle}>A blank page, waiting</p>
                <p className={styles.emptyBody}>
                  Pick a book you&apos;re reading and start its journal. Write as you go, mark the page you were on, and
                  keep any entry to yourself.
                </p>
                <button
                  data-action="add"
                  type="button"
                  className={styles.emptyButton}
                  onClick={() => setCreating(true)}
                >
                  <Plus aria-hidden />
                  Start your first journal
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      {!reader && <NewJournalDialog open={creating} onClose={() => setCreating(false)} journals={journals} />}
    </>
  );
}

function NotebookCard({ journal, mine }: { journal: JournalSummary; mine: boolean }) {
  const [color, setColor] = useState<JournalColor>(journal.color ?? "green");
  // the cloth just replaced, peeling off the new one
  const [old, setOld] = useState<{ color: JournalColor; key: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latestPick = useRef(color);

  async function rebind(next: JournalColor) {
    if (next === color) return;
    const wear = (from: JournalColor, to: JournalColor) => {
      latestPick.current = to;
      setOld((o) => ({ color: from, key: (o?.key ?? 0) + 1 }));
      setColor(to);
    };
    setError(null);
    wear(color, next);
    try {
      await setJournalColor(journal.id, next);
    } catch (err) {
      // unless another colour has been picked since
      if (latestPick.current === next) wear(next, color);
      setError(err instanceof Error ? err.message : "Couldn't rebind it in that colour.");
    }
  }

  const book = journal.book_details;
  const authors = book?.authors?.length ? joinAuthors(book.authors) : null;
  const latest = journal.latest_entry;
  const title = book?.title ?? journal.book_title;
  return (
    <div className={styles.item}>
      <Link
        href={`/journals/journal/${journal.id}`}
        data-foil-host
        className={styles.card}
        data-locked={journal.is_private || undefined}
        data-mine={mine || undefined}
        aria-label={`${title} journal${journal.is_private ? ", private" : ""}`}
      >
        <span className={`${styles.notebook} ${covers.cloth}`} data-color={color} aria-hidden>
          {/* The back board, showing as a thin edge around the pages */}
          <span className={styles.backBoard} />
          <span className={styles.leaves}>
            <span className={styles.firstPage}>
              <span className={styles.firstLine}>{latest?.title || book?.title}</span>
            </span>
          </span>
          <span className={styles.cover}>
            {old && (
              <span
                key={old.key}
                className={`${styles.oldCloth} ${covers.cloth}`}
                data-color={old.color}
                onAnimationEnd={() => setOld(null)}
              />
            )}
            <span className={styles.spine} />
            {/* Stamped in gold foil, the way a cloth-bound notebook is titled */}
            <span className={styles.stamp}>
              <Foil className={styles.stampKicker}>Reading journal</Foil>
              {/* The glow is pale light: it only suits the dark green cloth */}
              <Foil shine={color === "green"} className={styles.stampTitle}>
                {title}
              </Foil>
              <span className={styles.stampRule} />
              {authors && <Foil className={styles.stampBy}>{authors}</Foil>}
            </span>
            <span className={styles.strap}>
              {journal.is_private && (
                <span className={styles.clasp}>
                  <span className={styles.shackle} />
                  <span className={styles.lockBody}>
                    <span className={styles.keyhole} />
                  </span>
                </span>
              )}
            </span>
          </span>
          <span className={styles.ribbon} />
        </span>
        <span className={styles.meta}>
          <span className={styles.metaCount}>
            {journal.entry_count ? entryCount(journal.entry_count) : "No entries yet"}
            {journal.is_private && <span className={styles.privateTag}>Private</span>}
          </span>
          <span className={styles.metaWhen}>
            {latest ? (
              <>
                <em>{latest.title || "Untitled"}</em>, written {sinceWritten(latest.updated_on)}
              </>
            ) : (
              `Started ${sinceWritten(journal.created_on)}`
            )}
          </span>
        </span>
      </Link>
      {mine && (
        <div className={styles.rebind}>
          <RebindButton title={title} color={color} error={error} onChange={rebind} />
        </div>
      )}
    </div>
  );
}
