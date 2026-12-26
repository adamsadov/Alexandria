"use client";

/**
 * /club/[id]: one club's reading room.
 *
 *   ┌──────── deep green band ──────────────┬─────────────────────────────────┐
 *   ← Book clubs                              ░░ the club's picture fills the  │
 *   READING ROOM · SINCE MARCH 2025           ░░ right of the band, full       │
 *   The Night Owls                            ░░ height, fading into the green │
 *   Slow reads, long talks…                   ░░ on its left and bottom, and   │
 *   12 members · Invite-only · 3 books        ░░                               │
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
  Bell,
  BellOff,
  BookMarked,
  CalendarDays,
  DoorOpen,
  Info,
  Lock,
  MessagesSquare,
  Plus,
  ScrollText,
  Settings2,
  UserPlus,
  Users,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { BookCover } from "@/components/books/BookCover";
import { PageProgress } from "@/components/books/PageProgress";
import { joinAuthors } from "@/lib/books";
import { useSmoothHeight } from "@/hooks/useSmoothHeight";
import { useSession } from "@/lib/session";
import {
  CLUB_MUTE_CHANGED,
  clubImage,
  ClubNotFoundError,
  fetchClub,
  monogram,
  muteClub,
  plural,
  setMembership,
  SignedOutError,
  type ClubDetail,
} from "@/lib/clubs";
import { dayLabel } from "@/lib/clubRoom";
import { ReportButton } from "../room/Social";
import { InviteDialog } from "../InviteDialog";
import { ClubSettingsDialog } from "../ClubSettingsDialog";
import { AnnouncementsTab } from "../tabs/Announcements";
import { DiscussionsTab } from "../tabs/Discussions";
import { ScheduleTab } from "../tabs/Schedule";
import { BooksTab } from "../tabs/Books";
import { MembersTab } from "../tabs/Members";
import { AboutTab } from "../tabs/About";
import { ClubSkeleton } from "./ClubSkeleton";
import styles from "./ClubPage.module.css";

/** Focus a question's first answer as it opens, without the page scrolling to it */
const focusStill = (el: HTMLButtonElement | null) => el?.focus({ preventScroll: true });

/**
 * The band grows while a question is open. Its pictures are cropped from a
 * point part-way down, so they'd slide as it grows; this takes that slide back
 * out. `grown` is how much taller the band is than with just the buttons.
 */
function holdPictures(band: HTMLElement, grown: number) {
  band.style.setProperty("--grown", `${grown}px`);
  band.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
    img.style.objectPosition = "";
    if (!grown || !img.naturalWidth) return;
    const [x, y] = getComputedStyle(img).objectPosition.split(" ");
    const crop = parseFloat(y) / 100;
    const spare = (img.naturalHeight * img.clientWidth) / img.naturalWidth - img.clientHeight; // hidden above and below
    const shift = Math.min(crop * grown, (1 - crop) * spare); // never past the picture's own bottom edge
    if (shift > 0) img.style.objectPosition = `${x} calc(${y} - ${shift}px)`;
  });
}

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
  const [busy, setBusy] = useState<"join" | "leave" | "mute" | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choosingMute, setChoosingMute] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [settings, setSettings] = useState(false);

  const picture = clubImage(club);
  const isOwner = !!club.viewer_is_admin; // a club can have several owners
  const mute = club.viewer_mute;
  const asking = confirmLeave || choosingMute; // a question has taken the buttons' place
  const actions = useSmoothHeight<HTMLDivElement>(confirmLeave ? "leave" : choosingMute ? "mute" : "buttons");
  const finished = club.reading_history?.length ?? 0;
  const since = monthYear(club.created_on);
  const imageFailed = params.get("image") === "failed";

  // Runs before each frame of the glide is painted, so the pictures never slip
  const rest = useRef(0); // the height of just the buttons
  useEffect(() => {
    const el = actions.current;
    const band = el?.closest("header");
    if (!el || !band) return;
    const watch = new ResizeObserver(() => {
      const gliding = el.style.overflowY === "clip"; // set by useSmoothHeight
      if (!asking && !gliding) rest.current = el.offsetHeight;
      holdPictures(band, Math.max(0, el.offsetHeight - rest.current));
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [actions, asking]);

  // Muted or unmuted, here or from the bell
  useEffect(() => {
    const onMute = () => void onRefresh();
    window.addEventListener(CLUB_MUTE_CHANGED, onMute);
    return () => window.removeEventListener(CLUB_MUTE_CHANGED, onMute);
  }, [onRefresh]);

  // A link to another tab of this same club (from the bell) moves there too
  const linkedTab = params.get("tab");
  useEffect(() => {
    if (isTab(linkedTab)) setTab(linkedTab);
  }, [linkedTab]);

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
    else glideToTop();
  }

  /**
   * Scrolled down when the tab changes: glide back to the top. The panel
   * keeps its old height until the glide ends, so a shorter tab can't make
   * the page shrink under you and jump.
   */
  function glideToTop() {
    if (window.scrollY <= 0) return;
    const panel = document.getElementById("club-panel");
    if (panel) panel.style.minHeight = `${panel.offsetHeight}px`;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      window.removeEventListener("scrollend", release);
      if (panel) panel.style.minHeight = "";
    };
    window.addEventListener("scrollend", release);
    window.setTimeout(release, 1400);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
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

  async function changeMute(until: "week" | "forever" | null) {
    setBusy("mute");
    setError(null);
    try {
      await muteClub(club.id, until);
      setChoosingMute(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change that.");
    } finally {
      setBusy(null);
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
                {mute && (
                  <span>
                    <BellOff aria-hidden />
                    {mute.until ? `Muted until ${dayLabel(mute.until)}` : "Muted"}
                  </span>
                )}
              </p>

              <div className={styles.actions} ref={actions}>
                {!asking && isOwner && (
                  <>
                    <button type="button" className={styles.run} onClick={() => setSettings(true)} aria-haspopup="dialog">
                      <Settings2 aria-hidden />
                      <span>Run the club</span>
                    </button>
                    <button type="button" className={styles.ghost} onClick={() => setInviting(true)} aria-haspopup="dialog">
                      <UserPlus aria-hidden />
                      <span>Invite readers</span>
                    </button>
                  </>
                )}
                {!asking && club.is_user_member && (
                  <button
                    type="button"
                    className={styles.ghost}
                    onClick={() => (mute ? void changeMute(null) : setChoosingMute(true))}
                    disabled={!!busy}
                  >
                    {mute ? <Bell aria-hidden /> : <BellOff aria-hidden />}
                    <span>{mute ? "Unmute" : "Mute"}</span>
                  </button>
                )}
                {choosingMute && (
                  <div className={styles.muteChoice} role="group" aria-label="Mute this club">
                    <span className={styles.confirmText}>
                      Stop this club&apos;s announcements and events reaching your noticeboard? You stay a member.
                    </span>
                    <button type="button" className={styles.ghost} onClick={() => changeMute("week")} disabled={!!busy} ref={focusStill}>
                      For a week
                    </button>
                    <button type="button" className={styles.ghost} onClick={() => changeMute("forever")} disabled={!!busy}>
                      Until I unmute
                    </button>
                    <button type="button" className={styles.never} onClick={() => setChoosingMute(false)} disabled={!!busy}>
                      Never mind
                    </button>
                  </div>
                )}
                {choosingMute ? null : club.is_user_member ? (
                  confirmLeave ? (
                    <div className={styles.confirm} role="group" aria-label="Leave this club?">
                      <span className={styles.confirmText}>{leaveCopy}</span>
                      <button
                        type="button"
                        className={styles.ghost}
                        onClick={() => setConfirmLeave(false)}
                        disabled={!!busy}
                        ref={focusStill}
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
                {!asking && !isOwner && <ReportButton kind="club" target={club.id} className={styles.reportClub} />}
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
        <InviteDialog
          open={inviting}
          onClose={() => setInviting(false)}
          clubId={club.id}
          clubName={club.name}
          viewerId={user?.id ?? null}
        />
      )}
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
  const range = schedule && `${dayLabel(schedule.start_date)} – ${dayLabel(schedule.end_date)}`;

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
        <PageProgress
          className={styles.progress}
          bookId={book.book_id}
          page={club.viewer_page ?? 0}
          total={total}
          spoilers
          onSaved={() => void onSaved()}
        />
      )}
    </section>
  );
}
