"use client";

/**
 * /club/[id]: one club's reading room.
 *
 *   ┌──────── green band (the club's picture behind it) ───────────────────────┐
 *   ← Book clubs
 *   ◈  The Night Owls                                   [Join] / [Leave] [Share]
 *      Slow reads, long talks…
 *      12 members · Invite-only · Since March 2025 · 3 books finished
 *   └───────────────────────────────────────────────────────────────────────────┘
 *     ┌ Now reading ─────────────────────────────────────────────────────────┐
 *     │ [cover] Dune · Frank Herbert       1 Dec – 31 Jan                   │
 *     │         Next: Part two by 14 Dec   ▓▓▓▓▓░░░░ you're on page 120 of 412 │
 *     └──────────────────────────────────────────────────────────────────────┘
 *   Announcements  Discussions  Schedule  Books  Members  About   (tabs)
 *
 * The tabs' insides are the existing club components, dressed in the palette
 * by ClubPage.module.css (.panel); they get their own rebuilds next.
 */
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Link2, Lock, LogOut, Plus, Users } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { BookCover } from "@/components/books/BookCover";
import { joinAuthors } from "@/lib/books";
import {
  clubImage,
  ClubNotFoundError,
  fetchClub,
  plural,
  setMembership,
  SignedOutError,
  type ClubDetail,
} from "@/lib/clubs";
import { ClubCrest } from "../ClubCrest";
import { DiscussionsTab } from "../discussion/DiscussionsTab";
import { ReadingScheduleTab } from "../schedule/ReadingScheduleTab";
import { BooksTab } from "../books/BooksTab";
import { MembersTab } from "../members/MembersTab";
import { AboutTab } from "../about/AboutTab";
import { BookClubAnnouncementSection } from "../announcements/BookClubAnnouncementSection";
import { ClubSkeleton } from "./ClubSkeleton";
import styles from "./ClubPage.module.css";

type Load =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "missing" }
  | { state: "failed" }
  | { state: "ready"; club: ClubDetail };

const TABS = [
  { value: "announcements", label: "Announcements" },
  { value: "discussions", label: "Discussions" },
  { value: "reading-schedule", label: "Schedule" },
  { value: "books", label: "Books" },
  { value: "members", label: "Members" },
  { value: "about", label: "About" },
] as const;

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

  // The tabs change things (book, schedule, about) and ask for a fresh copy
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

function shortDate(date: string | null | undefined) {
  if (!date) return null;
  const d = new Date(date.length === 10 ? `${date}T00:00:00` : date);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function ClubPage({ club, onRefresh }: { club: ClubDetail; onRefresh: () => Promise<void> }) {
  const router = useRouter();
  const params = useSearchParams();
  const [tab, setTab] = useState("announcements");
  const [busy, setBusy] = useState<"join" | "leave" | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<number | undefined>(undefined);

  const art = clubImage(club) ?? "/alexandria-library.jpg";
  const isAdmin = !!club.viewer_is_admin;
  const finished = club.reading_history?.length ?? 0;
  const since = monthYear(club.created_on);
  const imageFailed = params.get("image") === "failed";

  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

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

  const changeTab = (value: string) => {
    setTab(value);
    if (value === "books") void onRefresh();
  };

  return (
    <>
      <SiteHeader />
      <div className={styles.page} id="content">
        <header className={styles.band}>
          {/* The club's own picture is blurred and washed into the band; the library engraving stands in otherwise */}
          <Image
            src={art}
            alt=""
            aria-hidden
            fill
            priority
            sizes="100vw"
            unoptimized={art.startsWith("http") || art.startsWith("/media")}
            className={styles.bandArt}
            data-own={art !== "/alexandria-library.jpg" || undefined}
          />
          <div className={styles.bandInner}>
            <Link href="/club" className={styles.back}>
              <ArrowLeft aria-hidden />
              <span>Book clubs</span>
            </Link>
            <div className={styles.identity}>
              <ClubCrest club={club} size={88} className={styles.crest} />
              <div className={styles.titles}>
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
                  {since && <span>Since {since}</span>}
                  {finished > 0 && <span>{plural(finished, "book")} finished</span>}
                </p>
              </div>
              <div className={styles.actions}>
                {club.is_user_member ? (
                  confirmLeave ? (
                    <div className={styles.confirm} role="group" aria-label="Leave this club?">
                      <span className={styles.confirmText}>
                        {club.member_count <= 1 ? "You're the last one here. Leaving closes the club." : "Leave the club?"}
                      </span>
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
                        {busy === "leave" ? "Leaving" : club.member_count <= 1 ? "Close it" : "Leave"}
                      </button>
                    </div>
                  ) : (
                    <button type="button" className={styles.ghost} onClick={() => setConfirmLeave(true)}>
                      <LogOut aria-hidden />
                      <span>Leave</span>
                    </button>
                  )
                ) : (
                  <button type="button" className={styles.join} onClick={join} disabled={!!busy}>
                    <Plus aria-hidden />
                    <span>{busy === "join" ? "Pulling up a chair" : "Join the club"}</span>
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
              </div>
            </div>
            {(error || imageFailed) && (
              <p className={styles.alert} role="alert">
                {error ?? "The club is up, but its picture didn't upload. You can add it again from About."}
              </p>
            )}
          </div>
        </header>

        <div className={styles.body}>
          <NowReading club={club} />

          <Tabs value={tab} onValueChange={changeTab} className={styles.tabs}>
            <TabsList className={styles.tabList} aria-label="Club sections">
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value} className={styles.tab}>
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <div className={styles.panel}>
              <TabsContent value="announcements" className={styles.content}>
                <BookClubAnnouncementSection clubId={club.id} />
              </TabsContent>
              <TabsContent value="discussions" className={styles.content}>
                <DiscussionsTab clubData={club} clubId={String(club.id)} onRefresh={onRefresh} />
              </TabsContent>
              <TabsContent value="reading-schedule" className={styles.content}>
                <ReadingScheduleTab clubData={club} clubId={String(club.id)} isAdmin={isAdmin} onRefresh={onRefresh} />
              </TabsContent>
              <TabsContent value="books" className={styles.content}>
                <BooksTab clubData={club} clubId={String(club.id)} isAdmin={isAdmin} onRefresh={onRefresh} />
              </TabsContent>
              <TabsContent value="members" className={styles.content}>
                <MembersTab clubData={club} clubId={String(club.id)} isAdmin={isAdmin} onRefresh={onRefresh} />
              </TabsContent>
              <TabsContent value="about" className={styles.content}>
                <AboutTab clubData={club} isAdmin={isAdmin} onUpdateClub={onRefresh} />
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>
    </>
  );
}

/** The club's book on a lectern card: the schedule's dates, the next stop and how far you've got */
function NowReading({ club }: { club: ClubDetail }) {
  const book = club.book_details;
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
  const schedule = club.reading_schedules;
  const milestones = schedule?.milestones ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const next = milestones.find((m) => m.target_date && m.target_date >= today);
  const total = book.page_count || milestones.at(-1)?.page_end || null;
  const page = club.viewer_page ?? null;
  const percent = total && page != null ? Math.min(100, Math.round((page / total) * 100)) : null;
  const range = schedule && [shortDate(schedule.start_date), shortDate(schedule.end_date)].filter(Boolean).join(" – ");

  return (
    <section className={styles.lectern} aria-label="Now reading">
      <Link href={`/book/${book.book_id}`} className={styles.lecternCover} aria-label={`Open ${book.title}`}>
        <BookCover src={book.cover_url} title={book.title} author={authors ?? undefined} priority />
      </Link>
      <div className={styles.lecternText}>
        <h2 className={styles.lecternTitle}>
          <Link href={`/book/${book.book_id}`}>{book.title}</Link>
        </h2>
        {authors && <p className={styles.lecternBy}>{authors}</p>}
        <p className={styles.lecternNote}>
          {range && <span>Reading {range}</span>}
          {next && (
            <span>
              Next: {next.title}
              {next.target_date && ` by ${shortDate(next.target_date)}`}
            </span>
          )}
          {!range && !next && <span>No schedule yet: read at your own pace.</span>}
        </p>
      </div>
      {club.is_user_member && percent != null && (
        <div className={styles.progress}>
          <div
            className={styles.track}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label="How far you've read"
          >
            <span style={{ width: `${percent}%` }} />
          </div>
          <p className={styles.progressText}>
            {page ? (
              <>
                Page <strong>{page}</strong> of {total} <span>· {percent}%</span>
              </>
            ) : (
              "You haven't started yet"
            )}
          </p>
        </div>
      )}
    </section>
  );
}
