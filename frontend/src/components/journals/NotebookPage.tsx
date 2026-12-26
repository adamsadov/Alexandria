"use client";

/**
 * /journals/journal/<id>: one book's journal, as a notebook you write in.
 *
 *   green band: ← Your journals · Reading journal · *Dune* · Frank Herbert
 *
 *   ┌ the book ─────┐   ┌──────────── white ruled page ───────────┐┌p.18 ┐
 *   │ cover, title  │   │ ┃ Friday 3 December             p. 112  │├p.112┤  index tabs, one
 *   │ 4 entries     │   │ ┃ Thornfield at night ──────────────────│├p.214┤  per entry, in page
 *   │ notes reach   │   │ ┃ The house is too quiet. Every door ───│├ +   ┤  order; + writes a
 *   │ p. 214 of 592 │   │ ┃ ───────────────────────────────────── │└─────┘  new one
 *   │ [private ◯]   │   │ ┃ [Edit] [Tear out]      ‹ turn the page ›│
 *   └───────────────┘   └─────────────────────────────────────────┘
 *
 * The title and words sit on the ruling (every line is --line tall), with a
 * red margin line down the left. Writing happens on the same page: the title
 * and text become fields on the lines. On a phone the tabs run along the top.
 *
 * The URL keeps the open entry (?entry=<id>), and ?write=1 opens a blank page.
 * Other readers see a public journal's public entries, without the pen.
 */
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { BookCover } from "@/components/books/BookCover";
import { PrivacySwitch } from "@/components/shelves/ShelfFormDialog";
import { joinAuthors } from "@/lib/books";
import { useSession } from "@/lib/session";
import {
  createEntry,
  deleteEntry,
  deleteJournal,
  fetchEntries,
  fetchJournal,
  inBookOrder,
  JournalNotFoundError,
  setJournalPrivate,
  SignedOutError,
  updateEntry,
  writtenOn,
  type EntryDraft,
  setJournalColor,
  type Journal,
  type JournalColor,
  type JournalEntry,
} from "@/lib/journals";
import { CoverPicker } from "./CoverPicker";
import { JOURNAL_PRIVACY } from "./NewJournalDialog";
import { NotebookSkeleton } from "./JournalsSkeleton";
import styles from "./NotebookPage.module.css";

type Load =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "missing" }
  | { state: "failed" }
  | { state: "ready"; journal: Journal; entries: JournalEntry[] };

export function NotebookRoute({ id }: { id: string }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ state: "loading" });
    Promise.all([fetchJournal(id, controller.signal), fetchEntries(id, controller.signal)])
      .then(([journal, entries]) => setLoad({ state: "ready", journal, entries }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error instanceof SignedOutError) setLoad({ state: "signed-out" });
        else if (error instanceof JournalNotFoundError) setLoad({ state: "missing" });
        else setLoad({ state: "failed" });
      });
    return () => controller.abort();
  }, [id, attempt]);

  if (load.state === "loading") {
    return (
      <>
        <SiteHeader />
        <NotebookSkeleton />
      </>
    );
  }
  if (load.state === "signed-out") {
    return (
      <>
        <SiteHeader />
        <LostInStacks
          kicker="Members only"
          title="This notebook is under lock and key"
          body="Sign in to read and write your journals."
          action={{ label: "Sign in", href: `/auth/sign-in?next=/journals/journal/${id}` }}
        />
      </>
    );
  }
  if (load.state === "missing") {
    return (
      <>
        <SiteHeader />
        <LostInStacks
          kicker="Not on the shelf"
          title="We couldn't find that journal"
          body="It may have been thrown away, or its owner keeps it private."
          action={{ label: "Your journals", href: "/journals" }}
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
          title="We couldn't open the notebook"
          body="Something went wrong on our side. Try again in a moment."
          action={{ label: "Try again", onAction: () => setAttempt((n) => n + 1) }}
        />
      </>
    );
  }
  return <Notebook journal={load.journal} initialEntries={load.entries} />;
}

/* ------------------------------------------------------------------ the notebook */

/** What the page shows: an entry, a blank page being written, or an entry being rewritten */
type Sheet = { kind: "entry"; id: number } | { kind: "new" } | { kind: "edit"; id: number } | { kind: "blank" };
type Turn = "forward" | "back" | "none";

/** Each entry keeps its tab colour, whatever gets written around it */
const TAB_INKS = ["green", "red", "sage", "brass"] as const;

function Notebook({ journal: initialJournal, initialEntries }: { journal: Journal; initialEntries: JournalEntry[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useSession();
  const [journal, setJournal] = useState(initialJournal);
  const [entries, setEntries] = useState(initialEntries);
  const isOwner = !!user && user.id === journal.user_id;
  const ordered = useMemo(() => inBookOrder(entries), [entries]);

  const [sheet, setSheet] = useState<Sheet>(() => {
    if (params.get("write") && isOwner) return { kind: "new" };
    const wanted = Number(params.get("entry"));
    if (wanted && initialEntries.some((e) => e.id === wanted)) return { kind: "entry", id: wanted };
    const first = inBookOrder(initialEntries)[0];
    return first ? { kind: "entry", id: first.id } : { kind: "blank" };
  });
  const [turn, setTurn] = useState<Turn>("none");
  const [turnKey, setTurnKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [nudge, setNudge] = useState(0);
  const sheetRef = useRef<HTMLElement>(null);

  // ?write=1 opens a blank page once the session knows it's yours
  useEffect(() => {
    if (params.get("write") && isOwner) setSheet({ kind: "new" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner]);

  const currentId = sheet.kind === "entry" || sheet.kind === "edit" ? sheet.id : null;
  const current = currentId != null ? entries.find((e) => e.id === currentId) ?? null : null;
  const index = current ? ordered.findIndex((e) => e.id === current.id) : -1;

  // Keep the open entry in the URL, without a history entry per page turn
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("write");
    if (sheet.kind === "entry" || sheet.kind === "edit") url.searchParams.set("entry", String(sheet.id));
    else url.searchParams.delete("entry");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  }, [sheet]);

  // The open entry's tab stays in view (the tabs scroll sideways on a phone, down on a long journal)
  const tabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const tab = tabsRef.current?.querySelector<HTMLElement>("[data-active]");
    if (!tab) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    tab.scrollIntoView({ block: "nearest", inline: "nearest", behavior: still ? "auto" : "smooth" });
  }, [sheet]);

  // Writing with unsaved words: the page refuses to turn and gives a little shake
  useEffect(() => {
    if (!nudge || !sheetRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    sheetRef.current.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-6px)" },
        { transform: "translateX(5px)" },
        { transform: "translateX(-2px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 360, easing: "cubic-bezier(0.36, 0.07, 0.19, 0.97)" }
    );
  }, [nudge]);

  const turnTo = useCallback(
    (next: Sheet, direction?: Turn) => {
      if (dirty) {
        setNudge((n) => n + 1);
        return false;
      }
      let dir: Turn = direction ?? "none";
      if (!direction) {
        const from = index;
        const to = next.kind === "entry" ? ordered.findIndex((e) => e.id === next.id) : ordered.length;
        dir = to === from ? "none" : to > from ? "forward" : "back";
      }
      setTurn(dir);
      setTurnKey((k) => k + 1);
      setSheet(next);
      return true;
    },
    [dirty, index, ordered]
  );

  const book = journal.book_details;
  const authors = book?.authors?.length ? joinAuthors(book.authors) : null;
  const words = entries.reduce((sum, e) => sum + (e.word_count ?? 0), 0);
  const furthest = entries.reduce((max, e) => Math.max(max, e.page_num ?? 0), 0);
  const total = book?.page_count ?? null;

  async function save(draft: EntryDraft) {
    if (sheet.kind === "new") {
      const entry = await createEntry(journal.id, draft);
      setEntries((list) => [...list, entry]);
      setDirty(false);
      setTurn("forward");
      setTurnKey((k) => k + 1);
      setSheet({ kind: "entry", id: entry.id });
    } else if (sheet.kind === "edit") {
      const entry = await updateEntry(sheet.id, draft);
      setEntries((list) => list.map((e) => (e.id === entry.id ? entry : e)));
      setDirty(false);
      setTurn("none");
      setSheet({ kind: "entry", id: entry.id });
    }
  }

  async function tearOut(entry: JournalEntry) {
    await deleteEntry(entry.id);
    const rest = ordered.filter((e) => e.id !== entry.id);
    const neighbour = rest[Math.min(index, rest.length - 1)];
    setEntries((list) => list.filter((e) => e.id !== entry.id));
    setTurn("back");
    setTurnKey((k) => k + 1);
    setSheet(neighbour ? { kind: "entry", id: neighbour.id } : { kind: "blank" });
  }

  const writing = sheet.kind === "new" || sheet.kind === "edit";

  return (
    <>
      <SiteHeader />
      <div className={styles.page} id="content">
        <header className={styles.band}>
          <Image src="/landing/library-engraving.jpg" alt="" aria-hidden fill priority sizes="100vw" className={styles.bandArt} />
          <div className={styles.bandInner}>
            <Link href={isOwner ? "/journals" : `/journals/by/${journal.user_id}`} className={styles.back}>
              <ArrowLeft aria-hidden />
              {isOwner ? "Your journals" : `${journal.user_username}'s journals`}
            </Link>
            <p className={styles.kicker}>{isOwner ? "Your reading journal" : `${journal.user_username}'s reading journal`}</p>
            <h1 className={styles.title}>{book?.title ?? journal.book_title}</h1>
            {authors && <p className={styles.by}>{authors}</p>}
          </div>
        </header>

        <div className={styles.desk}>
          <aside className={styles.aside} aria-label="About this journal">
            <Link href={`/book/${journal.book_id}`} className={styles.bookLink}>
              <span className={styles.bookCover}>
                <BookCover src={book?.cover_url} title={book?.title} author={authors ?? undefined} />
              </span>
              <span className={styles.bookText}>
                <span className={styles.bookTitle}>{book?.title ?? journal.book_title}</span>
                {authors && <span className={styles.bookBy}>{authors}</span>}
                <span className={styles.bookOpen}>Open the book</span>
              </span>
            </Link>

            <dl className={styles.facts}>
              <div>
                <dt>Entries</dt>
                <dd>{entries.length}</dd>
              </div>
              <div>
                <dt>Words</dt>
                <dd>{words.toLocaleString("en-GB")}</dd>
              </div>
              <div>
                <dt>Started</dt>
                <dd>{writtenOn(journal.created_on)}</dd>
              </div>
            </dl>

            {total ? (
              <div className={styles.reach}>
                <p className={styles.reachText}>
                  {furthest ? (
                    <>
                      Your notes reach <strong>p. {furthest}</strong> of {total}
                    </>
                  ) : (
                    "No pages marked yet"
                  )}
                </p>
                <div className={styles.reachBar} aria-hidden>
                  <span style={{ width: `${Math.min(100, (furthest / total) * 100)}%` }} />
                  {ordered
                    .filter((e) => e.page_num)
                    .map((e) => (
                      <i key={e.id} style={{ left: `${Math.min(100, ((e.page_num ?? 0) / total) * 100)}%` }} />
                    ))}
                </div>
              </div>
            ) : null}

            {isOwner && <JournalTools journal={journal} onChange={setJournal} onDeleted={() => router.push("/journals")} />}
          </aside>

          <section className={styles.binder} aria-label="The notebook">
            <nav ref={tabsRef} className={styles.tabs} aria-label="Entries, in page order">
              <ol>
                {ordered.map((entry, i) => {
                  const active = current?.id === entry.id;
                  return (
                    <li key={entry.id} style={{ "--i": Math.min(i, 16) } as React.CSSProperties}>
                      <button
                        type="button"
                        className={styles.tab}
                        data-ink={TAB_INKS[entry.id % TAB_INKS.length]}
                        data-active={active || undefined}
                        aria-current={active ? "page" : undefined}
                        onClick={() => turnTo({ kind: "entry", id: entry.id })}
                        title={entry.title || "Untitled"}
                      >
                        <span className={styles.tabPage}>{entry.page_num ? `p. ${entry.page_num}` : "—"}</span>
                        <span className={styles.tabTitle}>{entry.title || "Untitled"}</span>
                      </button>
                    </li>
                  );
                })}
                {isOwner && (
                  <li style={{ "--i": Math.min(ordered.length, 16) } as React.CSSProperties}>
                    <button
                      type="button"
                      data-action="add"
                      className={`${styles.tab} ${styles.newTab}`}
                      data-active={sheet.kind === "new" || undefined}
                      onClick={() => turnTo({ kind: "new" }, "forward")}
                      aria-label="Write a new entry"
                    >
                      <Plus aria-hidden />
                      <span className={styles.tabTitle}>New entry</span>
                    </button>
                  </li>
                )}
              </ol>
            </nav>

            <article
              ref={sheetRef}
              key={turnKey}
              className={styles.sheet}
              data-turn={turn}
              data-writing={writing || undefined}
              aria-live="polite"
            >
              {sheet.kind === "blank" ? (
                <BlankPage isOwner={isOwner} onWrite={() => turnTo({ kind: "new" }, "forward")} />
              ) : writing ? (
                <WritePage
                  key={sheet.kind === "edit" ? sheet.id : "new"}
                  entry={sheet.kind === "edit" ? current : null}
                  maxPage={total}
                  defaultPage={furthest || null}
                  onDirty={setDirty}
                  onSave={save}
                  onCancel={() => {
                    setDirty(false);
                    setTurn(sheet.kind === "new" ? "back" : "none");
                    setTurnKey((k) => k + 1);
                    const back = sheet.kind === "edit" ? sheet.id : ordered[ordered.length - 1]?.id;
                    setSheet(back != null ? { kind: "entry", id: back } : { kind: "blank" });
                  }}
                />
              ) : current ? (
                <ReadPage
                  entry={current}
                  isOwner={isOwner}
                  position={{ index, count: ordered.length }}
                  onEdit={() => {
                    setTurn("none");
                    setSheet({ kind: "edit", id: current.id });
                  }}
                  onTearOut={() => tearOut(current)}
                  onPrev={index > 0 ? () => turnTo({ kind: "entry", id: ordered[index - 1].id }, "back") : undefined}
                  onNext={
                    index < ordered.length - 1
                      ? () => turnTo({ kind: "entry", id: ordered[index + 1].id }, "forward")
                      : undefined
                  }
                />
              ) : (
                <BlankPage isOwner={isOwner} onWrite={() => turnTo({ kind: "new" }, "forward")} />
              )}
            </article>
          </section>
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ reading a page */

function ReadPage({
  entry,
  isOwner,
  position,
  onEdit,
  onTearOut,
  onPrev,
  onNext,
}: {
  entry: JournalEntry;
  isOwner: boolean;
  position: { index: number; count: number };
  onEdit: () => void;
  onTearOut: () => Promise<void>;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edited = entry.updated_on.slice(0, 16) !== entry.created_on.slice(0, 16);

  async function tear() {
    setBusy(true);
    setError(null);
    try {
      await onTearOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't tear it out.");
      setBusy(false);
    }
  }

  return (
    <>
      <header className={styles.sheetHead}>
        <span className={styles.date}>
          {writtenOn(entry.created_on, true)}
          {edited && <span className={styles.edited}> · revised {writtenOn(entry.updated_on)}</span>}
        </span>
        {entry.page_num ? <span className={styles.pageStamp}>p. {entry.page_num}</span> : null}
      </header>
      <div className={styles.lines}>
        <h2 className={styles.entryTitle}>{entry.title || "Untitled"}</h2>
        <p className={styles.entryText}>{entry.content}</p>
      </div>
      <footer className={styles.sheetFoot}>
        <div className={styles.footInfo}>
          <span className={styles.wordCount}>
            {entry.word_count} {entry.word_count === 1 ? "word" : "words"}
          </span>
        </div>

        {isOwner &&
          (confirming ? (
            <div className={styles.confirm} role="alert">
              <span>Tear out this page? It can&apos;t be undone.</span>
              <button type="button" data-danger="solid" className={styles.tearButton} onClick={tear} disabled={busy}>
                {busy ? "Tearing it out" : "Tear it out"}
              </button>
              <button type="button" className={styles.ghost} onClick={() => setConfirming(false)} disabled={busy}>
                Keep it
              </button>
              {error && <span className={styles.error}>{error}</span>}
            </div>
          ) : (
            <div className={styles.tools}>
              <button type="button" data-action="edit" className={styles.ghost} onClick={onEdit}>
                <Pencil aria-hidden />
                Edit
              </button>
              <button type="button" data-action="delete" data-danger="soft" className={styles.ghost} onClick={() => setConfirming(true)}>
                <Trash2 aria-hidden />
                Tear out
              </button>
            </div>
          ))}

        <div className={styles.turns}>
          <button type="button" className={styles.turnButton} onClick={onPrev} disabled={!onPrev} aria-label="Previous entry">
            <ChevronLeft aria-hidden />
          </button>
          <span className={styles.folio}>
            {position.index + 1} of {position.count}
          </span>
          <button type="button" className={styles.turnButton} onClick={onNext} disabled={!onNext} aria-label="Next entry">
            <ChevronRight aria-hidden />
          </button>
        </div>
      </footer>
    </>
  );
}

/* ------------------------------------------------------------------ writing a page */

/**
 * A textarea that grows a whole ruled line at a time, so the words never
 * leave the lines. The line is the field's own line-height (--line in CSS).
 */
/** A fresh page offers this many empty lines to write on */
const WRITE_LINES = 18;

function useRuledGrow(value: string, minLines: number) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const line = parseFloat(getComputedStyle(el).lineHeight) || 32;
    el.style.height = "0px";
    // A few pixels of rounding are not another line
    const lines = Math.max(minLines, Math.ceil((el.scrollHeight - 4) / line));
    el.style.height = `${lines * line}px`;
  }, [value, minLines]);
  return ref;
}

function WritePage({
  entry,
  maxPage,
  defaultPage,
  onDirty,
  onSave,
  onCancel,
}: {
  entry: JournalEntry | null;
  maxPage: number | null;
  defaultPage: number | null;
  onDirty: (dirty: boolean) => void;
  onSave: (draft: EntryDraft) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(entry?.title ?? "");
  const [content, setContent] = useState(entry?.content ?? "");
  const [page, setPage] = useState(entry?.page_num ? String(entry.page_num) : defaultPage ? String(defaultPage) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRuledGrow(title, 1);
  const textRef = useRuledGrow(content, WRITE_LINES);
  const words = content.trim() ? content.trim().split(/\s+/).length : 0;

  const original = useRef({ title, content, page });
  useEffect(() => {
    const o = original.current;
    onDirty(title !== o.title || content !== o.content || page !== o.page);
  }, [title, content, page, onDirty]);

  useEffect(() => {
    (entry ? textRef : titleRef).current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!content.trim()) {
      setError("Write something first: even a line will do.");
      textRef.current?.focus();
      return;
    }
    const pageNum = page.trim() ? Number(page) : null;
    if (pageNum != null && (!Number.isInteger(pageNum) || pageNum < 1)) {
      setError("The page needs to be a whole number, 1 or more.");
      return;
    }
    if (pageNum != null && maxPage && pageNum > maxPage) {
      setError(`This book has ${maxPage} pages.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave({ title: title.trim(), content, page_num: pageNum });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the entry.");
      setBusy(false);
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      void submit();
    }
    if (e.key === "Escape") onCancel();
  }

  return (
    <form className={styles.writeForm} onSubmit={submit} onKeyDown={onKeyDown}>
      <header className={styles.sheetHead}>
        <span className={styles.date}>{entry ? writtenOn(entry.created_on, true) : writtenOn(new Date().toISOString(), true)}</span>
        <label className={styles.pageField}>
          <span>p.</span>
          <input
            inputMode="numeric"
            value={page}
            onChange={(e) => setPage(e.target.value.replace(/[^\d]/g, "").slice(0, 5))}
            placeholder="—"
            aria-label={maxPage ? `The page you were on, 1 to ${maxPage}` : "The page you were on"}
          />
        </label>
      </header>
      <div className={styles.lines}>
        <textarea
          ref={titleRef}
          className={`${styles.entryTitle} ${styles.titleInput}`}
          value={title}
          rows={1}
          maxLength={255}
          placeholder="A title, if it has one"
          aria-label="Title"
          onChange={(e) => setTitle(e.target.value.replace(/\n/g, ""))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              textRef.current?.focus();
            }
          }}
        />
        <textarea
          ref={textRef}
          className={`${styles.entryText} ${styles.textInput}`}
          value={content}
          placeholder="What's on your mind about it…"
          aria-label="Entry"
          onChange={(e) => setContent(e.target.value)}
        />
      </div>
      <footer className={styles.sheetFoot}>
        <span className={`${styles.footInfo} ${styles.wordCount}`} aria-live="polite">
          {words} {words === 1 ? "word" : "words"}
        </span>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.writeActions}>
          <span className={styles.hint}>Ctrl + Enter to save</span>
          <button type="button" className={styles.ghost} onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className={styles.saveButton} disabled={busy}>
            {busy ? "Saving" : entry ? "Save changes" : "Save the entry"}
          </button>
        </div>
      </footer>
    </form>
  );
}

/* ------------------------------------------------------------------ an empty notebook */

function BlankPage({ isOwner, onWrite }: { isOwner: boolean; onWrite: () => void }) {
  return (
    <>
      <header className={styles.sheetHead}>
        <span className={styles.date}>{isOwner ? "The first page" : "Nothing to read yet"}</span>
      </header>
      <div className={`${styles.lines} ${styles.blank}`}>
        <p className={styles.blankTitle}>{isOwner ? "A clean page, waiting for you" : "These pages are still blank"}</p>
        <p className={styles.blankText}>
          {isOwner
            ? "Write what struck you, what you guessed, what you'd ask the author. Mark the page you were on, so later you can see how your thinking moved through the book."
            : "Its keeper hasn't shared any entries yet."}
        </p>
        {isOwner && (
          <p className={styles.blankAction}>
            <button type="button" data-action="edit" className={styles.saveButton} onClick={onWrite}>
              <Pencil aria-hidden />
              Start writing
            </button>
          </p>
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ owner tools */

function JournalTools({
  journal,
  onChange,
  onDeleted,
}: {
  journal: Journal;
  onChange: (journal: Journal) => void;
  onDeleted: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function setPrivate(value: boolean) {
    setError(null);
    onChange({ ...journal, is_private: value });
    try {
      await setJournalPrivate(journal.id, value);
    } catch (err) {
      onChange({ ...journal, is_private: !value });
      setError(err instanceof Error ? err.message : "Couldn't change who can read it.");
    }
  }

  async function recolor(color: JournalColor) {
    const before = journal.color;
    if (color === before) return;
    setError(null);
    onChange({ ...journal, color });
    try {
      await setJournalColor(journal.id, color);
    } catch (err) {
      onChange({ ...journal, color: before });
      setError(err instanceof Error ? err.message : "Couldn't rebind it in that colour.");
    }
  }

  async function throwAway() {
    setBusy(true);
    setError(null);
    try {
      await deleteJournal(journal.id);
      onDeleted();
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Couldn't throw it away.");
    }
  }

  return (
    <div className={styles.ownerTools}>
      <CoverPicker value={journal.color ?? "green"} onChange={recolor} />
      <PrivacySwitch value={!!journal.is_private} onChange={setPrivate} copy={JOURNAL_PRIVACY} />
      {confirming ? (
        <div className={styles.confirm} role="alert">
          <span>Throw away the whole journal and every entry in it? This can&apos;t be undone.</span>
          <button type="button" data-danger="solid" className={styles.tearButton} onClick={throwAway} disabled={busy}>
            {busy ? "Throwing it away" : "Throw it away"}
          </button>
          <button type="button" className={styles.ghost} onClick={() => setConfirming(false)} disabled={busy}>
            Keep it
          </button>
        </div>
      ) : (
        <button type="button" data-action="delete" data-danger="solid" className={styles.ghost} onClick={() => setConfirming(true)}>
          <Trash2 aria-hidden />
          Throw away this journal
        </button>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
