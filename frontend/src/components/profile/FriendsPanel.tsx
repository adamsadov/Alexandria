"use client";

/**
 * Your friends, and finding other readers: a panel that slides in from the
 * right of your profile page (Friends button, or /profile/<you>#friends).
 *
 *   ┌───────────── engraving band ──┐
 *   │ YOUR CIRCLE                 × │
 *   │ Friends                       │
 *   ├─[ 🔍 Find a reader by name ]──┤
 *   │ ASKING TO JOIN YOUR CIRCLE    │   ← friend requests for you
 *   │ (ce) celsus     [Accept] [×]  │
 *   │ (ad) Ada · 12 books · 2 clubs │   ← your friends, or with a query,
 *   │ (ze) zeno            [+ Add]  │     the readers matching it
 *   └───────────────────────────────┘
 *
 * The band takes the profile's banner colour over the library engraving.
 * It's a native <dialog>: focus stays inside, Escape or a click beside it
 * closes it, and focus goes back to the button that opened it. Typing
 * searches after a short pause; ↓ and ↑ move between the input and the
 * results. Search results carry a FriendButton (Add / Requested / Accept);
 * removing a friend is on their profile.
 */
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import { ago } from "@/lib/clubRoom";
import { FRIENDS_CHANGED, type FriendRequest } from "@/lib/friends";
import { ReaderAvatar } from "@/components/club/room/Social";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { fetchFriends, knownSearch, searchReaders, SlowDownError, type ReaderCard } from "@/lib/people";
import { lineFor, voice } from "@/lib/voice";
import { FriendButton } from "./FriendButton";
import styles from "./FriendsPanel.module.css";
import { useFriendRequests } from "./useFriendRequests";

/** How long typing has to pause before it searches */
const SEARCH_DELAY_MS = 220;

type Search =
  | { state: "idle" }
  | { state: "loading"; query: string; results?: ReaderCard[] }
  | { state: "done"; query: string; results: ReaderCard[] }
  | { state: "error"; query: string; slowDown: boolean };

export function FriendsPanel({
  open,
  onClose,
  banner,
}: {
  open: boolean;
  onClose: () => void;
  /** The profile's banner colour: the panel's band (and the green bits in it) take it on */
  banner?: { deep: string; surface: string };
}) {
  const id = useId();
  const [friends, setFriends] = useState<ReaderCard[] | "error" | null>(null);
  const [query, setQuery] = useState("");
  // each time it opens: your friends, with an empty search
  const { close, dialogProps } = useModalDialog({ open, focus: "input", onOpen: () => setQuery("") });
  const [search, setSearch] = useState<Search>({ state: "idle" });
  const [attempt, setAttempt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const requests = useFriendRequests(open);

  // a friend accepted (or removed) anywhere: the list catches up
  useEffect(() => {
    if (!open) return;
    const refresh = () => setAttempt((n) => n + 1);
    window.addEventListener(FRIENDS_CHANGED, refresh);
    return () => window.removeEventListener(FRIENDS_CHANGED, refresh);
  }, [open]);

  // Your friends, fetched each time the panel opens
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetchFriends(controller.signal).then(setFriends, () => {
      // keep the list from last time if there was one
      if (!controller.signal.aborted) setFriends((f) => (Array.isArray(f) ? f : "error"));
    });
    return () => controller.abort();
  }, [open, attempt]);

  // Search as you type, after a short pause
  const q = query.trim();
  useEffect(() => {
    if (!q) {
      setSearch({ state: "idle" });
      return;
    }
    const cached = knownSearch(q);
    if (cached) {
      setSearch({ state: "done", query: q, results: cached });
      return;
    }
    setSearch((s) => ({ state: "loading", query: q, results: "results" in s ? s.results : undefined }));
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchReaders(q, controller.signal).then(
        (results) => setSearch({ state: "done", query: q, results }),
        (e) => {
          if (!controller.signal.aborted) setSearch({ state: "error", query: q, slowDown: e instanceof SlowDownError });
        }
      );
    }, SEARCH_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [q, attempt]);

  const retry = useCallback(() => {
    setFriends((f) => (f === "error" ? null : f));
    setAttempt((n) => n + 1);
  }, []);

  // ↓ from the input goes to the first result; ↑ / ↓ move through them; ↑ from the first goes back
  const rows = () => Array.from(listRef.current?.querySelectorAll<HTMLAnchorElement>("[data-row]") ?? []);
  const fromInput = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      rows()[0]?.focus();
    }
  };
  const fromList = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const all = rows();
    const at = all.indexOf(document.activeElement as HTMLAnchorElement);
    if (at < 0) return;
    e.preventDefault();
    if (e.key === "ArrowDown") all[Math.min(at + 1, all.length - 1)]?.focus();
    else if (at === 0) inputRef.current?.focus();
    else all[at - 1]?.focus();
  };

  const friendCount = Array.isArray(friends) ? friends.length : null;

  return (
    <dialog
      {...dialogProps}
      className={styles.drawer}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      style={banner ? ({ "--ax-deep": banner.deep, "--ax-deep-surface": banner.surface } as React.CSSProperties) : undefined}
    >
      <div className={styles.panel}>
        <header className={styles.head}>
          <p className={styles.kicker}>Your circle</p>
          <h2 id={`${id}-title`} className={styles.title}>
            Friends
            {friendCount ? <span className={styles.count}>{friendCount}</span> : null}
          </h2>
          <button type="button" className={styles.close} onClick={close} aria-label="Close">
            <X aria-hidden />
          </button>
        </header>

        <div className={styles.searchBar} data-busy={search.state === "loading" || undefined}>
          <Search aria-hidden className={styles.searchIcon} />
          <span className={styles.spinner} aria-hidden />
          <label htmlFor={`${id}-q`} className={styles.srOnly}>
            Find a reader by name
          </label>
          <input
            ref={inputRef}
            id={`${id}-q`}
            type="search"
            className={styles.input}
            placeholder="Find a reader by name"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            maxLength={60}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={fromInput}
          />
          {/* always rendered so it can spin in and out; hidden from keyboards when empty */}
          <button
            type="button"
            className={styles.clear}
            data-shown={query ? true : undefined}
            tabIndex={query ? undefined : -1}
            aria-hidden={query ? undefined : true}
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="Clear the search"
          >
            <X aria-hidden />
          </button>
        </div>

        <div className={styles.body} ref={listRef} onKeyDown={fromList}>
          {q ? (
            <Results search={search} query={q} onRetry={retry} onPick={close} />
          ) : (
            <>
              {requests && (requests.incoming.length > 0 || requests.outgoing.length > 0) && (
                <Requests incoming={requests.incoming} outgoing={requests.outgoing} onPick={close} />
              )}
              <Friends friends={friends} onRetry={retry} onPick={close} onFind={() => inputRef.current?.focus()} />
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

/* ------------------------------------------------------------- results */

function Results({
  search,
  query,
  onRetry,
  onPick,
}: {
  search: Search;
  query: string;
  onRetry: () => void;
  onPick: () => void;
}) {
  const results = search.state === "done" || search.state === "loading" ? search.results : undefined;

  return (
    <section aria-label="Readers found" className={styles.section}>
      <p className={styles.sectionHead} aria-live="polite">
        {search.state === "error"
          ? null
          : results
            ? `${results.length} ${results.length === 1 ? "reader" : "readers"} matching “${query}”`
            : `Looking for “${query}”…`}
      </p>

      {search.state === "error" ? (
        <Quiet
          title={search.slowDown ? "Easy there, scholar" : "The register wouldn't open"}
          line={search.slowDown ? "That was a lot of searching at once. Try again in a moment." : "We couldn't search just now."}
          action={{ label: "Try again", onClick: onRetry }}
        />
      ) : !results ? (
        <RowSkeletons />
      ) : results.length === 0 ? (
        <Quiet
          title={lineFor(voice.readersEmpty, query)}
          line="Check the spelling, or try the start of their name."
        />
      ) : (
        <ul className={styles.list} key={search.state === "done" ? search.query : undefined} data-stale={search.state === "loading" || undefined}>
          {results.map((r, i) => (
            <ReaderRow key={r.id} reader={r} index={i} query={query} onPick={onPick} withButton />
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------ requests */

function Requests({
  incoming,
  outgoing,
  onPick,
}: {
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  onPick: () => void;
}) {
  return (
    <>
      {incoming.length > 0 && (
        <section aria-label="Friend requests for you" className={`${styles.section} ${styles.requests}`}>
          <p className={styles.sectionHead}>
            <span className={styles.pulse} aria-hidden />
            {incoming.length === 1 ? "Asking to join your circle" : `${incoming.length} asking to join your circle`}
          </p>
          <ul className={styles.list}>
            {incoming.map((r, i) => (
              <RequestRow key={r.id} request={r} index={i} onPick={onPick} status="request_received" />
            ))}
          </ul>
        </section>
      )}
      {outgoing.length > 0 && (
        <details className={`${styles.section} ${styles.waiting}`}>
          <summary className={styles.sectionHead}>
            Waiting on {outgoing.length} {outgoing.length === 1 ? "reply" : "replies"}
          </summary>
          <ul className={styles.list}>
            {outgoing.map((r, i) => (
              <RequestRow key={r.id} request={r} index={i} onPick={onPick} status="request_sent" />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function RequestRow({
  request,
  index,
  status,
  onPick,
}: {
  request: FriendRequest;
  index: number;
  status: "request_received" | "request_sent";
  onPick: () => void;
}) {
  const { reader } = request;
  return (
    <li className={`${styles.item} ${styles.withButton}`} style={{ "--i": Math.min(index, 10) } as React.CSSProperties}>
      <Link href={`/profile/${reader.id}`} className={styles.row} data-row onClick={onPick}>
        <span className={styles.avatar}>
          <ReaderAvatar name={reader.username} src={reader.profile_pic} size={46} />
        </span>
        <span className={styles.who}>
          <span className={styles.name}>
            <span className={styles.nameText}>{reader.username}</span>
          </span>
          <span className={styles.meta}>
            {status === "request_received" ? "Asked" : "You asked"} {ago(request.created_on)}
          </span>
        </span>
      </Link>
      <span className={styles.rowAction}>
        <FriendButton size="row" userId={reader.id} username={reader.username}
          relationship={{ status, request_id: request.id }} />
      </span>
    </li>
  );
}

/* ------------------------------------------------------------- friends */

function Friends({
  friends,
  onRetry,
  onPick,
  onFind,
}: {
  friends: ReaderCard[] | "error" | null;
  onRetry: () => void;
  onPick: () => void;
  onFind: () => void;
}) {
  return (
    <section aria-label="Your friends" className={styles.section}>
      {friends === null ? (
        <RowSkeletons />
      ) : friends === "error" ? (
        <Quiet title="Your circle wouldn't load" line="We couldn't fetch your friends just now." action={{ label: "Try again", onClick: onRetry }} />
      ) : friends.length === 0 ? (
        <Quiet
          art={<EmptyTable />}
          title="Your circle is still empty"
          line="A reading room is better with company. Find a reader by name above."
          action={{ label: "Find a reader", onClick: onFind }}
        />
      ) : (
        <ul className={styles.list}>
          {friends.map((f, i) => (
            <ReaderRow key={f.id} reader={f} index={i} onPick={onPick} />
          ))}
        </ul>
      )}
    </section>
  );
}

/* ----------------------------------------------------------------- row */

function ReaderRow({
  reader,
  index,
  query,
  onPick,
  withButton = false,
}: {
  reader: ReaderCard;
  index: number;
  query?: string;
  onPick: () => void;
  /** Search results: Add / Requested / Accept at the end of the row */
  withButton?: boolean;
}) {
  const button = withButton && reader.relationship.status !== "friends";
  const { books_read: books, clubs } = reader.counts;
  const meta = [
    `${books} ${books === 1 ? "book" : "books"} read`,
    `${clubs} ${clubs === 1 ? "club" : "clubs"}`,
  ].join(" · ");
  const badge = reader.is_friend
    ? query
      ? "Friend"
      : null
    : reader.shared_clubs
      ? `${reader.shared_clubs} ${reader.shared_clubs === 1 ? "club" : "clubs"} in common`
      : null;

  return (
    <li className={`${styles.item} ${button ? styles.withButton : ""}`} style={{ "--i": Math.min(index, 10) } as React.CSSProperties}>
      <Link href={`/profile/${reader.id}`} className={styles.row} data-row onClick={onPick}>
        <span className={styles.avatar}>
          <ReaderAvatar name={reader.username} src={reader.profile_pic} size={46} />
        </span>
        <span className={styles.who}>
          <span className={styles.name}>
            <span className={styles.nameText}>
              <Highlight text={reader.username} query={query} />
            </span>
            {badge && <span className={styles.badge}>{badge}</span>}
          </span>
          <span className={styles.meta}>
            {!query && reader.friends_since ? `Friends since ${since(reader.friends_since)} · ` : ""}
            {meta}
          </span>
          {reader.bio && <span className={styles.bio}>{reader.bio}</span>}
        </span>
        {!button && <ArrowRight aria-hidden className={styles.go} />}
      </Link>
      {button && (
        <span className={styles.rowAction}>
          <FriendButton size="row" userId={reader.id} username={reader.username} relationship={reader.relationship} />
        </span>
      )}
    </li>
  );
}

/** The username with the part that matches the query marked */
function Highlight({ text, query }: { text: string; query?: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (!query || at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className={styles.mark}>{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}

function since(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

/* ------------------------------------------------------------- bits */

function Quiet({
  title,
  line,
  art,
  action,
}: {
  title: string;
  line: string;
  art?: React.ReactNode;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className={styles.quiet}>
      {art}
      <p className={styles.quietTitle}>{title}</p>
      <p className={styles.quietLine}>{line}</p>
      {action && (
        <button type="button" className={styles.quietAction} onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}

/**
 * No friends yet: an empty reading table, two chairs pulled out, a book left
 * open and a candle still burning, as if waiting for someone to sit down.
 */
function EmptyTable() {
  const glow = `${useId()}-glow`;
  return (
    <svg className={styles.emptyArt} viewBox="0 0 160 104" aria-hidden>
      <defs>
        <radialGradient id={glow}>
          <stop offset="0" stopColor="var(--ax-gold)" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="var(--ax-gold)" stopOpacity="0.18" />
          <stop offset="1" stopColor="var(--ax-gold)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className={styles.glow} cx="104" cy="39" r="30" fill={`url(#${glow})`} />
      <path className={styles.floor} d="M14 92 H146" />
      {/* the table */}
      <path className={styles.wood} d="M48 62 H112 M54 62 V92 M106 62 V92 M50 66 H110" />
      {/* the chairs, pulled out on either side */}
      <path className={styles.wood} d="M20 34 V92 M20 66 H38 M38 66 V92 M20 42 H26 M20 50 H26" />
      <path className={styles.wood} d="M140 34 V92 M140 66 H122 M122 66 V92 M140 42 H134 M140 50 H134" />
      {/* a book left open */}
      <path className={styles.page} d="M62 61 Q68 55 76 58 Q84 55 90 61" />
      <path className={styles.page} d="M76 58 V61" />
      {/* the candle */}
      <rect className={styles.candle} x="101" y="46" width="6" height="15" rx="1.5" />
      <path className={styles.wick} d="M104 46 V43" />
      <path className={styles.flame} d="M104 32 C100.5 37 101 41.5 104 43 C107 41.5 107.5 37 104 32 Z" />
    </svg>
  );
}

function RowSkeletons() {
  return (
    <ul className={styles.list} aria-hidden>
      {[0, 1, 2].map((i) => (
        <li key={i} className={styles.skRow} style={{ "--i": i } as React.CSSProperties}>
          <span className={styles.skAvatar} />
          <span className={styles.skLines}>
            <span />
            <span />
          </span>
        </li>
      ))}
    </ul>
  );
}
