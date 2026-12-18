"use client";

/**
 * Making a profile your own:
 *
 *   BannerDialog    pick the banner's colour and engraving, with a live preview of the band
 *   Bookplate       the one pinned favourite book, beside the bio
 *   PinBookDialog   search the catalogue for that book (or take the pin out)
 *
 * Banner presets live in lib/profile.ts (BANNER_COLORS, BANNER_ENGRAVINGS);
 * the server only accepts those ids.
 */
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Check, Pin, Search, X } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { useModalDialog } from "@/components/ui/useModalDialog";
import {
  BANNER_COLORS,
  BANNER_ENGRAVINGS,
  bannerColor,
  bannerEngraving,
  saveBanner,
  saveFavoriteBook,
  type Banner,
  type ProfileBook,
} from "@/lib/profile";
import { searchCatalog, type BookResult } from "@/lib/search";
import dialog from "./ProfileDialog.module.css";
import styles from "./Customise.module.css";

type Phase = "idle" | "saving" | "saved";

function SaveButton({ phase, idle }: { phase: Phase; idle: string }) {
  return (
    <button
      type="submit"
      className={dialog.primary}
      disabled={phase !== "idle"}
      data-state={phase === "saved" ? "done" : phase === "saving" ? "busy" : undefined}
    >
      <span>{{ idle, saving: "Saving", saved: "Saved" }[phase]}</span>
      <span className={dialog.primaryIcon} aria-hidden>
        {phase === "saved" ? (
          <Check />
        ) : phase === "saving" ? (
          <span className={dialog.dots}>
            <i />
            <i />
            <i />
          </span>
        ) : (
          <ArrowRight />
        )}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------ banner */

/** The band as the page draws it: an engraving under a wash of the banner colour */
export function BannerPreview({ banner, name, small = false }: { banner: Banner; name?: string; small?: boolean }) {
  const color = bannerColor(banner.color);
  const engraving = bannerEngraving(banner.engraving);
  return (
    <span
      className={styles.preview}
      data-small={small || undefined}
      style={{ "--deep": color.deep, "--position": engraving.position } as React.CSSProperties}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a small static preview */}
      <img key={engraving.src} src={engraving.src} alt="" className={styles.previewImage} />
      {name && (
        <span className={styles.previewText}>
          <span className={styles.previewKicker}>A reader since 48 BC</span>
          <span className={styles.previewName}>{name}</span>
        </span>
      )}
    </span>
  );
}

export function BannerDialog({
  open,
  banner,
  name,
  onClose,
  onSaved,
}: {
  open: boolean;
  banner: Banner;
  name: string;
  onClose: () => void;
  onSaved: (banner: Banner) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<Banner>(banner);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const busy = phase !== "idle";
  const { close, finish, dialogProps } = useModalDialog({
    open,
    canClose: !busy,
    focus: "input:checked",
    onOpen: () => {
      setDraft(banner);
      setPhase("idle");
      setError(null);
    },
  });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (draft.color === banner.color && draft.engraving === banner.engraving) return close();
    setPhase("saving");
    setError(null);
    try {
      await saveBanner(draft);
      setPhase("saved");
      window.setTimeout(() => {
        onSaved(draft);
        finish();
      }, 480);
    } catch (err) {
      setPhase("idle");
      setError(err instanceof Error ? err.message : "Your banner didn't save. Try again.");
    }
  }

  return (
    <dialog {...dialogProps} className={`${dialog.dialog} ${styles.wide}`} aria-labelledby={`${id}-title`} onClose={onClose}>
      <div className={dialog.panel}>
        <header className={dialog.head}>
          <h2 id={`${id}-title`} className={dialog.title}>
            Your banner
          </h2>
          <button type="button" className={dialog.close} onClick={close} aria-label="Close" disabled={busy}>
            <X aria-hidden />
          </button>
        </header>

        <form className={dialog.form} onSubmit={onSubmit}>
          <BannerPreview banner={draft} name={name} />

          <fieldset className={styles.group}>
            <legend className={dialog.label}>Colour</legend>
            <div className={styles.swatches}>
              {BANNER_COLORS.map((color) => (
                <label key={color.id} className={styles.swatch} title={color.label}>
                  <input
                    type="radio"
                    name={`${id}-color`}
                    value={color.id}
                    checked={draft.color === color.id}
                    onChange={() => setDraft((d) => ({ ...d, color: color.id }))}
                    disabled={busy}
                  />
                  <span className={styles.swatchDot} style={{ "--swatch": color.deep } as React.CSSProperties} aria-hidden>
                    <Check />
                  </span>
                  <span className={styles.swatchName}>{color.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className={styles.group}>
            <legend className={dialog.label}>Engraving</legend>
            <div className={styles.engravings}>
              {BANNER_ENGRAVINGS.map((engraving) => (
                <label key={engraving.id} className={styles.engraving}>
                  <input
                    type="radio"
                    name={`${id}-engraving`}
                    value={engraving.id}
                    checked={draft.engraving === engraving.id}
                    onChange={() => setDraft((d) => ({ ...d, engraving: engraving.id }))}
                    disabled={busy}
                  />
                  <BannerPreview banner={{ color: draft.color, engraving: engraving.id }} small />
                  <span className={styles.engravingName}>{engraving.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {error && (
            <p className={dialog.alert} role="alert">
              {error}
            </p>
          )}

          <div className={dialog.actions}>
            <button type="button" className={dialog.secondary} onClick={close} disabled={busy}>
              Cancel
            </button>
            <SaveButton phase={phase} idle="Save banner" />
          </div>
        </form>
      </div>
    </dialog>
  );
}

/* ------------------------------------------------------------ favourite book */

export function Bookplate({
  book,
  isYou,
  name,
  onPin,
}: {
  book: ProfileBook | null;
  isYou: boolean;
  name: string;
  onPin: () => void;
}) {
  if (!book) {
    if (!isYou) return null;
    return (
      <button type="button" className={styles.pinPrompt} onClick={onPin}>
        <span className={styles.pinGhost} aria-hidden>
          <Pin />
        </span>
        <span>
          <strong>Pin a favourite book</strong>
          <span>The one you&rsquo;d save from a fire</span>
        </span>
      </button>
    );
  }
  const byline = book.authors.slice(0, 2).join(", ");
  return (
    <figure className={styles.bookplate}>
      <Link href={`/book/${encodeURIComponent(book.book_id)}`} className={styles.plateCover} aria-label={`${book.title}, ${name}'s favourite`}>
        <BookCover src={book.cover_url} title={book.title} author={byline} />
        <span className={styles.ribbon} aria-hidden />
      </Link>
      <figcaption className={styles.plateText}>
        <span className={styles.plateKicker}>{isYou ? "The one you’d save from a fire" : "The one they’d save from a fire"}</span>
        <Link href={`/book/${encodeURIComponent(book.book_id)}`} className={styles.plateTitle}>
          {book.title}
        </Link>
        {byline && <span className={styles.plateAuthor}>{byline}</span>}
        {isYou && (
          <button data-action="edit" type="button" className={styles.plateChange} onClick={onPin}>
            Change
          </button>
        )}
      </figcaption>
    </figure>
  );
}

export function PinBookDialog({
  open,
  current,
  onClose,
  onSaved,
}: {
  open: boolean;
  current: ProfileBook | null;
  onClose: () => void;
  onSaved: (book: ProfileBook | null) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const { close, finish, dialogProps } = useModalDialog({
    open,
    canClose: saving === null,
    focus: "input",
    onOpen: () => {
      setQuery("");
      setResults(null);
      setSaving(null);
      setError(null);
    },
  });

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const mine = ++request.current;
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchCatalog(q, { limit: 6, signal: controller.signal })
        .then(({ books }) => {
          if (mine === request.current) setResults(books);
        })
        .catch(() => {
          if (!controller.signal.aborted && mine === request.current) setResults([]);
        })
        .finally(() => {
          if (mine === request.current) setSearching(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  async function pin(book: BookResult | null) {
    setSaving(book?.book_id ?? "none");
    setError(null);
    try {
      await saveFavoriteBook(book?.book_id ?? null);
      onSaved(
        book ? { book_id: book.book_id, title: book.title, authors: book.authors, cover_url: book.cover_image } : null
      );
      finish();
    } catch (err) {
      setSaving(null);
      setError(err instanceof Error ? err.message : "Your favourite didn't save. Try again.");
    }
  }

  return (
    <dialog {...dialogProps} className={dialog.dialog} aria-labelledby={`${id}-title`} onClose={onClose}>
      <div className={dialog.panel}>
        <header className={dialog.head}>
          <h2 id={`${id}-title`} className={dialog.title}>
            {current ? "Change your favourite" : "Pin a favourite book"}
          </h2>
          <button type="button" className={dialog.close} onClick={close} aria-label="Close" disabled={saving !== null}>
            <X aria-hidden />
          </button>
        </header>

        <div className={dialog.form}>
          <p className={dialog.hint}>One book, pinned beside your bio for everyone who visits.</p>
          <div className={`${dialog.inputWrap} ${styles.searchWrap}`}>
            <Search aria-hidden className={styles.searchIcon} />
            <input
              className={dialog.input}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by title or author"
              aria-label="Search for a book"
              aria-controls={`${id}-results`}
              autoComplete="off"
            />
          </div>

          <ul id={`${id}-results`} className={styles.results} aria-busy={searching} aria-live="polite">
            {searching && !results && <li className={styles.resultsNote}>Looking along the shelves&hellip;</li>}
            {results?.length === 0 && <li className={styles.resultsNote}>Nothing by that name. Try another spelling.</li>}
            {results?.map((book, i) => (
              <li key={book.book_id} style={{ "--i": i } as React.CSSProperties}>
                <button
                  type="button"
                  className={styles.result}
                  onClick={() => pin(book)}
                  disabled={saving !== null}
                  data-current={current?.book_id === book.book_id || undefined}
                >
                  <span className={styles.resultCover}>
                    <BookCover src={book.cover_image} title={book.title} author={book.authors[0] ?? ""} />
                  </span>
                  <span className={styles.resultText}>
                    <span className={styles.resultTitle}>{book.title}</span>
                    <span className={styles.resultAuthor}>
                      {book.authors.slice(0, 2).join(", ")}
                      {book.year_published ? ` · ${book.year_published}` : ""}
                    </span>
                  </span>
                  <span className={styles.resultPin} aria-hidden>
                    {saving === book.book_id ? (
                      <span className={dialog.dots}>
                        <i />
                        <i />
                        <i />
                      </span>
                    ) : (
                      <Pin />
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {error && (
            <p className={dialog.alert} role="alert">
              {error}
            </p>
          )}

          <div className={dialog.actions}>
            {current && (
              <button type="button" className={`${dialog.secondary} ${styles.unpin}`} onClick={() => pin(null)} disabled={saving !== null}>
                Unpin {current.title.length > 24 ? "it" : current.title}
              </button>
            )}
            <button type="button" className={dialog.secondary} onClick={close} disabled={saving !== null}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
