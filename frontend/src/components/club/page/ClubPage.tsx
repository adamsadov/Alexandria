"use client";

/**
 * /club/[id]: one club's reading room.
 *
 *   ┌──────── deep green band ──────────────┬─────────────────────────────────┐
 *   ← Book clubs                              ░░ the club's picture fills the  │
 *   READING ROOM · SINCE MARCH 2025           ░░ right of the band, full       │
 *   The Night Owls                            ░░ height, fading into the green │
 *   Slow reads, long talks…                   ░░ on its left and bottom, and   │
 *   12 members · Invite-only · 3 books        ░░ drifting slowly               │
 *   [Join the club] / [Leave]  [Run the club]  [⧉] [⚑]                         │
 *   └───────────────────────────────────────────────────────────────────────────┘
 *     ┌ Now reading ──────────────────────────────────────────────────────┐
 *     │ [cover] Dune · Frank Herbert      I'm on page [ 120 ] of 412 [Save]│
 *     │         Reading 1 Dec – 31 Jan    ▓▓▓▓▓░░░░ 29%                    │
 *     └───────────────────────────────────────────────────────────────────┘
 *   ( Announcements  Discussions  Schedule  Books  Members  About )   sticky, with a
 *                                                               sliding marker
 * The open tab is in the URL (?tab=schedule), so it can be linked to and Back
 * works. Your page drives the spoiler veils in Discussions, so saving it
 * reloads them.
 */
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookMarked,
  CalendarDays,
  Check,
  DoorOpen,
  Info,
  Link2,
  Lock,
  Minus,
  MessagesSquare,
  Plus,
  ScrollText,
  Settings2,
  Users,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { BookCover } from "@/components/books/BookCover";
import { joinAuthors } from "@/lib/books";
import { useSession } from "@/lib/session";
import {
  clubImage,
  ClubNotFoundError,
  fetchClub,
  monogram,
  plural,
  setMembership,
  SignedOutError,
  type ClubDetail,
} from "@/lib/clubs";
import { dayLabel, updateProgress } from "@/lib/clubRoom";
import { ReportButton } from "../room/Social";
import { ClubSettingsDialog } from "../ClubSettingsDialog";
import { AnnouncementsTab } from "../tabs/Announcements";
import { DiscussionsTab } from "../tabs/Discussions";
import { ScheduleTab } from "../tabs/Schedule";
import { BooksTab } from "../tabs/Books";
import { MembersTab } from "../tabs/Members";
import { AboutTab } from "../tabs/About";
import { Odometer } from "../room/Odometer";
import { ClubSkeleton } from "./ClubSkeleton";
import styles from "./ClubPage.module.css";

type Load =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "missing" }
  | { state: "failed" }
  | { state: "ready"; club: ClubDetail };

const TABS = [
  { value: "announcements", label: "Announcements", icon: ScrollText },
  { value: "discussions", label: "Discussions", icon: MessagesSquare },
  { value: "schedule", label: "Schedule", icon: CalendarDays },
  { value: "books", label: "Books", icon: BookMarked },
  { value: "members", label: "Members", icon: Users },
  { value: "about", label: "About", icon: Info },
] as const;
type Tab = (typeof TABS)[number]["value"];
const isTab = (v: string | null): v is Tab => TABS.some((t) => t.value === v);

export function ClubRoute({ id }: { id: string }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ state: "loading" });
    fetchClub(id, controller.signal)
      .then((club) => setLoad({ state: "ready", club }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setLoad({
          state:
            error instanceof SignedOutError ? "signed-out" : error instanceof ClubNotFoundError ? "missing" : "failed",
        });
      });
    return () => controller.abort();
  }, [id, attempt]);

  // The tabs change things (book, schedule, members) and ask for a fresh copy
  const refresh = useCallback(async () => {
    try {
      const club = await fetchClub(id);
      setLoad({ state: "ready", club });
    } catch {
      /* keep what's on screen */
    }
  }, [id]);

  if (load.state === "loading") {
    return (
      <>
        <SiteHeader />
        <ClubSkeleton />
      </>
    );
  }
  if (load.state === "ready") return <ClubPage club={load.club} onRefresh={refresh} />;

  const lost = {
    "signed-out": {
      kicker: "Members only",
      title: "This reading room is for members",
      body: "Sign in to see the club's schedule, its books and what everyone's saying.",
      action: { label: "Sign in", href: `/auth/sign-in?next=/club/${id}` },
    },
    missing: {
      kicker: "No such room",
      title: "This club isn't here",
      body: "It may have closed, or it's invite-only and you're not on the list yet.",
      action: { label: "See the clubs", href: "/club" },
    },
    failed: {
      kicker: "The door is stuck",
      title: "We couldn't open this club",
      body: "Something went wrong on our side. Try again in a moment.",
      action: { label: "Try again", onAction: () => setAttempt((n) => n + 1) },
    },
  }[load.state];
  return (
    <>
      <SiteHeader />
      <LostInStacks {...lost} />
    </>
  );
}

function monthYear(date: string | null | undefined) {
  if (!date) return null;
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

function ClubPage({ club, onRefresh }: { club: ClubDetail; onRefresh: () => Promise<void> }) {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useSession();
  const [tab, setTab] = useState<Tab>(() => {
    const asked = params.get("tab");
    if (params.get("post")) return "discussions";
    return isTab(asked) ? asked : "announcements";
  });
  const [direction, setDirection] = useState<"left" | "right">("right");
  const [busy, setBusy] = useState<"join" | "leave" | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [settings, setSettings] = useState(false);
  const copiedTimer = useRef<number | undefined>(undefined);

  const picture = clubImage(club);
  const isOwner = !!club.viewer_is_admin;
  const finished = club.reading_history?.length ?? 0;
  const since = monthYear(club.created_on);
  const imageFailed = params.get("image") === "failed";

  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  // Back and Forward move between tabs too
  useEffect(() => {
    const onPop = () => {
      const asked = new URLSearchParams(window.location.search).get("tab");
      setTab(isTab(asked) ? asked : "announcements");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function changeTab(value: Tab, scroll = false) {
    if (value === tab) return;
    const from = TABS.findIndex((t) => t.value === tab);
    const to = TABS.findIndex((t) => t.value === value);
    setDirection(to > from ? "right" : "left");
    setTab(value);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", value);
    url.searchParams.delete("post");
    window.history.pushState(null, "", url);
    if (scroll) document.getElementById("club-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function join() {
    setBusy("join");
    setError(null);
    try {
      await setMembership(club.id, true);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't join the club.");
    } finally {
      setBusy(null);
    }
  }

  async function leave() {
    setBusy("leave");
    setError(null);
    try {
      const { closed } = await setMembership(club.id, false);
      if (closed) {
        router.push("/club");
        return;
      }
      setConfirmLeave(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't leave the club.");
    } finally {
      setBusy(null);
    }
  }

  async function share() {
    const url = `${window.location.origin}/club/${club.id}`;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: club.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      /* the share sheet was dismissed */
    }
  }

  const leaveCopy =
    club.member_count <= 1
      ? "You're the last one here. Leaving closes the club."
      : isOwner && club.member_count > 1
        ? "Leave the club? If you're its only owner, the longest-standing member takes over."
        : "Leave the club? Your place in the discussions stays.";

  return (
    <>
      <SiteHeader />
      <div className={styles.page} id="content">
        <header className={styles.band}>
          <Image src="/landing/library-engraving.jpg" alt="" aria-hidden fill priority sizes="100vw" className={styles.bandArt} />
          {/* The club's picture fills the right of the band and fades into the green */}
          <div className={styles.portrait} data-empty={!picture || undefined} aria-hidden>
            {picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={picture} alt="" />
            ) : (
              <span className={styles.portraitMonogram}>{monogram(club.name)}</span>
            )}
          </div>
          <div className={styles.bandInner}>
            <div className={styles.identity}>
              <Link href="/club" className={styles.back}>
                <ArrowLeft aria-hidden />
                <span>Book clubs</span>
              </Link>
              <p className={styles.kicker}>
                Reading room{since ? ` · since ${since}` : ""}
              </p>
              <h1 className={styles.title}>{club.name}</h1>
              {club.club_desc && <p className={styles.desc}>{club.club_desc}</p>}
              <p className={styles.meta}>
                <span>
                  <Users aria-hidden />
                  {plural(club.member_count, "member")}
                </span>
                {club.is_private && (
                  <span>
                    <Lock aria-hidden />
                    Invite-only
                  </span>
                )}
                {finished > 0 && <span>{plural(finished, "book")} finished</span>}
                {isOwner && <span className={styles.youOwn}>You own this club</span>}
              </p>

              <div className={styles.actions}>
                {club.is_user_member ? (
                  confirmLeave ? (
                    <div className={styles.confirm} role="group" aria-label="Leave this club?">
                      <span className={styles.confirmText}>{leaveCopy}</span>
                      <button
                        type="button"
                        className={styles.ghost}
                        onClick={() => setConfirmLeave(false)}
                        disabled={!!busy}
                        autoFocus
                      >
                        Stay
                      </button>
                      <button type="button" className={styles.danger} onClick={leave} disabled={!!busy}>
                        <DoorOpen aria-hidden />
                        {busy === "leave" ? "Leaving" : club.member_count <= 1 ? "Close it" : "Leave"}
                      </button>
                    </div>
                  ) : (
                    <button type="button" className={styles.leave} onClick={() => setConfirmLeave(true)}>
                      <span className={styles.door} aria-hidden>
                        <DoorOpen />
                      </span>
                      <span>Leave</span>
                    </button>
                  )
                ) : (
                  <button data-action="add" type="button" className={styles.join} onClick={join} disabled={!!busy || !!club.is_private}>
                    <Plus aria-hidden />
                    <span>
                      {club.is_private ? "Invite-only" : busy === "join" ? "Pulling up a chair" : "Join the club"}
                    </span>
                  </button>
                )}
                {!confirmLeave && isOwner && (
                  <button type="button" className={styles.ghost} onClick={() => setSettings(true)}>
                    <Settings2 aria-hidden />
                    <span>Run the club</span>
                  </button>
                )}
                {!confirmLeave && (
                  <button
                    type="button"
                    className={styles.iconButton}
                    onClick={share}
                    aria-label={copied ? "Link copied" : "Copy a link to this club"}
                    data-done={copied || undefined}
                  >
                    {copied ? <Check aria-hidden /> : <Link2 aria-hidden />}
                    <span className={styles.tip} aria-hidden>
                      {copied ? "Link copied" : "Copy link"}
                    </span>
                  </button>
                )}
                {!confirmLeave && !isOwner && <ReportButton kind="club" target={club.id} className={styles.reportClub} />}
              </div>
              {(error || imageFailed) && (
                <p className={styles.alert} role="alert">
                  {error ?? "The club is up, but its picture didn't upload. Try again from Run the club."}
                </p>
              )}
            </div>

          </div>
        </header>

        <div className={styles.body}>
          <NowReading club={club} onSaved={onRefresh} onOpenSchedule={() => changeTab("schedule", true)} />

          <TabBar tab={tab} onChange={(t) => changeTab(t)} />

          <div className={styles.panel} id="club-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            <div key={tab} className={styles.content} data-dir={direction}>
              {tab === "announcements" && <AnnouncementsTab clubId={club.id} isOwner={isOwner} />}
              {tab === "discussions" && <DiscussionsTab key={club.viewer_page ?? 0} club={club} />}
              {tab === "schedule" && <ScheduleTab club={club} isOwner={isOwner} onChanged={() => void onRefresh()} />}
              {tab === "books" && <BooksTab club={club} isOwner={isOwner} onChanged={onRefresh} />}
              {tab === "members" && (
                <MembersTab club={club} isOwner={isOwner} viewerId={user?.id ?? null} onChanged={() => void onRefresh()} />
              )}
              {tab === "about" && <AboutTab club={club} isOwner={isOwner} onChanged={onRefresh} />}
            </div>
          </div>
        </div>
      </div>
      {isOwner && (
        <ClubSettingsDialog
          open={settings}
          club={club}
          onClose={() => setSettings(false)}
          onSaved={onRefresh}
          onJump={(t) => isTab(t) && changeTab(t, true)}
        />
      )}
    </>
  );
}

/** The tab row: sticky under the site header, with a marker that glides to the open tab */
function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const [marker, setMarker] = useState<{ x: number; w: number } | null>(null);

  const measure = useCallback(() => {
    const el = list.current?.querySelector<HTMLElement>(`[data-tab="${tab}"]`);
    if (el) setMarker({ x: el.offsetLeft, w: el.offsetWidth });
  }, [tab]);

  useLayoutEffect(() => {
    measure();
    const el = list.current?.querySelector<HTMLElement>(`[data-tab="${tab}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [measure, tab]);

  useEffect(() => {
    const observer = new ResizeObserver(measure);
    if (list.current) observer.observe(list.current);
    return () => observer.disconnect();
  }, [measure]);

  function onKey(e: React.KeyboardEvent) {
    const i = TABS.findIndex((t) => t.value === tab);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : null;
    if (next == null) return;
    e.preventDefault();
    const value = TABS[(next + TABS.length) % TABS.length].value;
    onChange(value);
    list.current?.querySelector<HTMLElement>(`[data-tab="${value}"]`)?.focus();
  }

  return (
    <nav className={styles.tabBar} id="club-tabs" aria-label="Club sections">
      <div className={styles.tabList} role="tablist" ref={list} onKeyDown={onKey}>
        {marker && (
          <span
            className={styles.marker}
            aria-hidden
            style={{ transform: `translateX(${marker.x}px)`, width: marker.w }}
          />
        )}
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = t.value === tab;
          return (
            <button
              key={t.value}
              id={`tab-${t.value}`}
              type="button"
              role="tab"
              data-tab={t.value}
              aria-selected={active}
              aria-controls="club-panel"
              tabIndex={active ? 0 : -1}
              className={styles.tab}
              onClick={() => onChange(t.value)}
            >
              <Icon aria-hidden />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * The club's book on a lectern card: the schedule's dates, the next stop, and
 * your page, which you can change right here.
 */
function NowReading({
  club,
  onSaved,
  onOpenSchedule,
}: {
  club: ClubDetail;
  onSaved: () => Promise<void>;
  onOpenSchedule: () => void;
}) {
  const book = club.book_details;
  const schedule = club.reading_schedules;
  const milestones = schedule?.milestones ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const next = milestones.find((m) => m.target_date && m.target_date >= today);
  const total = book?.page_count || milestones.at(-1)?.page_end || null;
  const saved = club.viewer_page ?? 0;
  const [page, setPage] = useState(String(saved));
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [typing, setTyping] = useState(false);

  useEffect(() => setPage(String(club.viewer_page ?? 0)), [club.viewer_page]);

  if (!book) {
    return (
      <section className={styles.lectern} data-empty aria-label="Now reading">
        <span className={styles.noBook} aria-hidden />
        <div className={styles.lecternText}>
          <h2 className={styles.lecternTitle}>Choosing the next book</h2>
          <p className={styles.lecternNote}>
            {club.viewer_is_admin
              ? "Pick one from the Books tab and everyone's on the same page."
              : "The club hasn't picked its book yet. Check back soon."}
          </p>
        </div>
      </section>
    );
  }

  const authors = book.authors?.length ? joinAuthors(book.authors) : null;
  const value = Math.max(0, Math.min(Number(page) || 0, total ?? 20000));
  const percent = total ? Math.min(100, Math.round((value / total) * 100)) : null;
  const dirty = value !== saved;
  const range = schedule && `${dayLabel(schedule.start_date)} – ${dayLabel(schedule.end_date)}`;

  async function save(nextPage = value) {
    setState("saving");
    try {
      await updateProgress(club.id, nextPage);
      await onSaved();
      setState("saved");
      window.setTimeout(() => setState((s) => (s === "saved" ? "idle" : s)), 2400);
    } catch {
      setState("error");
    }
  }

  const nudge = (delta: number) => setPage(String(Math.max(0, Math.min(value + delta, total ?? 20000))));

  return (
    <section className={styles.lectern} aria-label="Now reading">
      <Link href={`/book/${book.book_id}`} className={styles.lecternCover} aria-label={`Open ${book.title}`}>
        <BookCover src={book.cover_url} title={book.title} author={authors ?? undefined} priority />
      </Link>
      <div className={styles.lecternText}>
        <p className={styles.lecternKicker}>Now reading</p>
        <h2 className={styles.lecternTitle}>
          <Link href={`/book/${book.book_id}`}>{book.title}</Link>
        </h2>
        {authors && <p className={styles.lecternBy}>{authors}</p>}
        <p className={styles.lecternNote}>
          {range && (
            <button type="button" className={styles.noteLink} onClick={onOpenSchedule}>
              Reading {range}
            </button>
          )}
          {next && (
            <span>
              Next stop: {next.title}
              {next.target_date && ` by ${dayLabel(next.target_date)}`}
            </span>
          )}
          {!range && !next && <span>No schedule yet: read at your own pace.</span>}
        </p>
      </div>

      {club.is_user_member && (
        <form
          className={styles.progress}
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty) void save();
          }}
        >
          <label className={styles.pageLabel} htmlFor="my-page">
            I&apos;m on page
          </label>
          <div className={styles.pageControl}>
            <button type="button" className={styles.step} onClick={() => nudge(-10)} aria-label="Back 10 pages">
              <Minus aria-hidden />
            </button>
            {/* The counter rolls its digits; focus it to type a page */}
            <span className={styles.pageField} data-typing={typing || undefined}>
              <input
                id="my-page"
                className={styles.pageInput}
                inputMode="numeric"
                value={page}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                onChange={(e) => {
                  setPage(e.target.value.replace(/\D/g, "").slice(0, 5));
                  if (state !== "saving") setState("idle");
                }}
                aria-describedby="my-page-of"
              />
              <Odometer value={value} className={styles.pageReels} />
            </span>
            <button type="button" className={styles.step} onClick={() => nudge(10)} aria-label="Forward 10 pages">
              <Plus aria-hidden />
            </button>
            {total && (
              <span className={styles.pageOf} id="my-page-of">
                of <span className={styles.pageTotal}>{total}</span>
              </span>
            )}
            <button
              type="submit"
              className={styles.savePage}
              data-state={state}
              disabled={!dirty || state === "saving"}
              aria-live="polite"
            >
              {state === "saving" ? "Saving" : state === "saved" ? <><Check aria-hidden /> Saved</> : state === "error" ? "Try again" : "Save"}
            </button>
          </div>
          {percent != null && (
            <div className={styles.track} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="How far you've read">
              <span style={{ width: `${percent}%` }} />
            </div>
          )}
          <p className={styles.progressText}>
            {state === "saved"
              ? `Discussions up to page ${saved} are clear for you now.`
              : value
                ? `${percent != null ? `${percent}% of the way. ` : ""}Talk past page ${saved || 0} stays blurred.`
                : "Set your page so the club's spoilers stay hidden."}
          </p>
        </form>
      )}
    </section>
  );
}
