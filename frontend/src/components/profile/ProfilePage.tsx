"use client";

/**
 * /profile/<id>: a reader's page.
 *
 *   ┌──────── band: their colour over their engraving ────── [Banner] ┐
 *   │ (portrait)  A reader since March 2025 · Name                     │
 *   └──────────────────────────────────────────────────────────────────┘
 *     (ring)      bio                                   ┌ favourite ┐
 *                 [Edit] [Friends] [Shelves] [Journals] └ bookplate ┘
 *          (theirs) [Add friend] [Shelves] [Journals]
 *   ── ledger: books read · shelves · journals · reviews · clubs ──
 *   ┌ reading stand ────────────────────┐  ┌ showcase     ┐
 *   │ shelves (fanned stacks)           │  │ lantern      │
 *   │ reviews                           │  │ reading stats│
 *   └───────────────────────────────────┘  │ book clubs   │
 *
 * The banner colour is also this page's accent (data-accent on <main>).
 *   (your own page) Close your account
 *
 * Shelves and Journals open that reader's own pages (yours, or a read-only
 * view of theirs). Friends (your own page, or /profile/<you>#friends) slides
 * in a panel with your friends, requests for you and a search for other
 * readers; it shows how many are waiting. On someone else's page, the
 * FriendButton adds them (or accepts, or removes). Achievements, the streak and reading stats are
 * placeholders until their backends exist (#63, #68, #64).
 */
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Camera, Feather, Library, Palette, Pencil, Trash2, Users } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { fetchRelationship, type Relationship } from "@/lib/friends";
import { FriendButton } from "./FriendButton";
import { useFriendRequests } from "./useFriendRequests";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { useSession } from "@/lib/session";
import { initials } from "@/lib/portraits";
import {
  avatarUrl,
  bannerColor,
  bannerEngraving,
  fetchProfile,
  fetchProfileClubs,
  fetchProfileReviews,
  journalsHref,
  memberSince,
  ProfileNotFoundError,
  SAMPLE_MEDALS,
  SAMPLE_SHOWCASE,
  SAMPLE_STREAK,
  shelvesHref,
  type Profile,
  type ProfileClub,
  type ProfileReview,
} from "@/lib/profile";
import { CloseAccountDialog } from "./CloseAccountDialog";
import { BannerDialog, Bookplate, PinBookDialog } from "./Customise";
import { ReadingStreak } from "./ReadingStreak";
import { ChooseMedalsDialog, MedalShowcase } from "./Showcase";
import { EditProfileDialog } from "./EditProfileDialog";
import { FriendsPanel } from "./FriendsPanel";
import {
  ClubList,
  ReadingStand,
  ReadingStats,
  ReviewList,
  SectionHead,
  ShelfStacks,
} from "./ProfileSections";
import { CountUp } from "@/components/ui/CountUp";
import styles from "./ProfilePage.module.css";

type Load =
  | { state: "loading" }
  | { state: "missing" }
  | { state: "failed" }
  | { state: "ready"; profile: Profile };

export function ProfileRoute({ id }: { id: string }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ state: "loading" });
    fetchProfile(id, controller.signal)
      .then((profile) => setLoad({ state: "ready", profile }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setLoad({ state: error instanceof ProfileNotFoundError ? "missing" : "failed" });
      });
    return () => controller.abort();
  }, [id, attempt]);

  return (
    <>
      <SiteHeader />
      {load.state === "loading" && <ProfileSkeleton />}
      {load.state === "missing" && (
        <LostInStacks
          kicker="No such reader"
          title="This reader isn't in the register"
          body="The account may have closed, or the link has a typo in it."
          action={{ label: "Back to Discover", href: "/discovery" }}
        />
      )}
      {load.state === "failed" && (
        <LostInStacks
          kicker="The register is stuck"
          title="We couldn't open this profile"
          body="Something went wrong on our side. Try again in a moment."
          action={{ label: "Try again", onAction: () => setAttempt((n) => n + 1) }}
        />
      )}
      {load.state === "ready" && <ProfilePage key={load.profile.id} initial={load.profile} />}
    </>
  );
}

export function ProfilePage({ initial }: { initial: Profile }) {
  const [profile, setProfile] = useState(initial);
  const [clubs, setClubs] = useState<ProfileClub[] | null>(null);
  const [reviews, setReviews] = useState<ProfileReview[] | null>(null);
  const [editing, setEditing] = useState<"edit" | "setup" | null>(initial.need_setup ? "setup" : null);
  const [closing, setClosing] = useState(false);
  const [customising, setCustomising] = useState<"banner" | "book" | "medals" | null>(null);
  const [friendsOpen, setFriendsOpen] = useState(false);
  // the showcase picks only live here until #63 stores them
  const [picks, setPicks] = useState(SAMPLE_SHOWCASE);
  const { isAuthenticated, refresh, logout } = useSession();
  const router = useRouter();
  const requests = useFriendRequests(profile.is_you && isAuthenticated);
  const waiting = requests?.incoming.length ?? 0;
  const [relationship, setRelationship] = useState<Relationship | null>(null);

  // someone else's page: where you stand with them
  useEffect(() => {
    if (profile.is_you || !isAuthenticated) return;
    const controller = new AbortController();
    fetchRelationship(profile.id, controller.signal).then(setRelationship, () => setRelationship(null));
    return () => controller.abort();
  }, [profile.id, profile.is_you, isAuthenticated]);

  useEffect(() => {
    const controller = new AbortController();
    if (isAuthenticated) fetchProfileClubs(profile.id, controller.signal).then(setClubs, () => setClubs([]));
    else setClubs([]);
    fetchProfileReviews(profile.id, controller.signal).then(setReviews, () => setReviews([]));
    return () => controller.abort();
  }, [profile.id, isAuthenticated]);

  // /profile/<you>#friends opens the Friends panel (on arrival, or when the hash changes)
  useEffect(() => {
    if (!profile.is_you) return;
    const check = () => {
      if (window.location.hash === "#friends") setFriendsOpen(true);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [profile.is_you]);

  const name = profile.username;
  const shelves = shelvesHref(profile);
  const journals = journalsHref(profile);
  const { counts } = profile;
  const color = bannerColor(profile.banner.color);
  const engraving = bannerEngraving(profile.banner.engraving);

  const ledger = [
    { label: counts.books_read === 1 ? "book read" : "books read", value: counts.books_read, href: shelves },
    { label: counts.shelves === 1 ? "shelf" : "shelves", value: counts.shelves, href: shelves },
    { label: counts.journals === 1 ? "journal" : "journals", value: counts.journals, href: journals },
    { label: counts.reviews === 1 ? "review" : "reviews", value: counts.reviews, href: "#reviews" },
    { label: counts.clubs === 1 ? "club" : "clubs", value: counts.clubs, href: "#clubs" },
  ];

  return (
    <main className={styles.page} data-accent={color.id}>
      <section
        className={styles.hero}
        aria-labelledby="profile-name"
        data-banner={color.id}
        style={{ "--ax-deep": color.deep, "--ax-deep-surface": color.surface } as React.CSSProperties}
      >
        <div className={styles.band} aria-hidden>
          <Image
            key={engraving.src}
            src={engraving.src}
            alt=""
            fill
            priority
            sizes="100vw"
            className={styles.bandImage}
            style={{ objectPosition: engraving.position }}
          />
        </div>

        {profile.is_you && (
          <button
            data-action="edit"
            type="button"
            className={styles.bannerButton}
            onClick={() => setCustomising("banner")}
            aria-label="Change your banner"
          >
            <Palette aria-hidden />
            <span>Banner</span>
          </button>
        )}

        <div className={styles.portraitCol}>
          <Portrait profile={profile} onChange={profile.is_you ? () => setEditing("edit") : undefined} />
        </div>

        <div className={styles.onBand}>
          <p className={styles.kicker}>A reader since {memberSince(profile.date_joined)}</p>
          <h1 id="profile-name" className={styles.name}>
            {name}
          </h1>
        </div>

        <div className={styles.rest}>
          <div className={styles.restMain}>
            {profile.bio ? (
              <p className={styles.bio}>{profile.bio}</p>
            ) : profile.is_you ? (
              <button type="button" className={styles.bioPrompt} onClick={() => setEditing("edit")}>
                <Feather aria-hidden />
                Add a few lines about yourself
              </button>
            ) : (
              <p className={styles.bioQuiet}>{name} hasn&rsquo;t written a bio yet.</p>
            )}

            <div className={styles.actions}>
              {profile.is_you && (
                <button data-action="edit" type="button" className={styles.primary} onClick={() => setEditing("edit")}>
                  <Pencil aria-hidden />
                  <span>Edit profile</span>
                </button>
              )}
              {profile.is_you && (
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => setFriendsOpen(true)}
                  aria-haspopup="dialog"
                  aria-label={waiting ? `Friends, ${waiting} ${waiting === 1 ? "request" : "requests"} waiting` : undefined}
                >
                  <Users aria-hidden />
                  <span>Friends</span>
                  {waiting > 0 && (
                    <span key={waiting} className={styles.waitingBadge} aria-hidden>
                      {waiting}
                    </span>
                  )}
                </button>
              )}
              {!profile.is_you && isAuthenticated && (
                relationship ? (
                  <FriendButton userId={profile.id} username={name} relationship={relationship} onChange={setRelationship} />
                ) : (
                  <span className={styles.friendSkeleton} aria-hidden />
                )
              )}
              <Link href={shelves} className={styles.secondary}>
                <Library aria-hidden />
                <span>{profile.is_you ? "Your shelves" : "Shelves"}</span>
                <ArrowRight aria-hidden className={styles.arrow} />
              </Link>
              <Link href={journals} className={styles.secondary}>
                <Feather aria-hidden />
                <span>{profile.is_you ? "Your journals" : "Journals"}</span>
                <ArrowRight aria-hidden className={styles.arrow} />
              </Link>
            </div>
          </div>

          <Bookplate book={profile.favorite_book} isYou={profile.is_you} name={name} onPin={() => setCustomising("book")} />
        </div>
      </section>

      <nav className={styles.ledger} aria-label={`${name} in numbers`}>
        {ledger.map((item, i) => (
          <Link key={item.label} href={item.href} className={styles.ledgerItem} style={{ "--i": i } as React.CSSProperties}>
            <span className={styles.ledgerValue}>
              <CountUp value={item.value} />
            </span>
            <span className={styles.ledgerLabel}>{item.label}</span>
          </Link>
        ))}
      </nav>

      <div className={styles.grid}>
        <div className={styles.main}>
          <section className={styles.section} aria-labelledby="reading">
            <SectionHead id="reading" kicker="On the reading stand" title="Currently reading" />
            <ReadingStand books={profile.currently_reading} isYou={profile.is_you} name={name} />
          </section>

          <section className={styles.section} aria-labelledby="shelves">
            <SectionHead
              id="shelves"
              kicker="The library"
              title="Shelves"
              action={{ label: profile.is_you ? "Walk your shelves" : "Walk the shelves", href: shelves }}
            />
            <ShelfStacks shelves={profile.shelves} href={shelves} isYou={profile.is_you} />
          </section>

          <section className={styles.section} aria-labelledby="reviews">
            <SectionHead id="reviews" kicker="In the margins" title="Reviews" />
            {reviews ? <ReviewList reviews={reviews} isYou={profile.is_you} name={name} /> : <ListSkeleton rows={2} />}
          </section>
        </div>

        <aside className={styles.side}>
          <section className={`${styles.section} ${styles.card}`} aria-labelledby="medals">
            <SectionHead id="medals" kicker="The showcase" title="Achievements" />
            <MedalShowcase medals={SAMPLE_MEDALS} picks={picks} isYou={profile.is_you} onChoose={() => setCustomising("medals")} />
          </section>

          <section className={`${styles.section} ${styles.card}`} aria-labelledby="streak">
            <SectionHead id="streak" kicker="Keeping the lantern lit" title="Reading streak" />
            <ReadingStreak streak={SAMPLE_STREAK} isYou={profile.is_you} name={name} />
          </section>

          <section className={`${styles.section} ${styles.card}`} aria-labelledby="stats">
            <SectionHead id="stats" kicker="This year" title="Reading stats" />
            <ReadingStats />
          </section>

          <section className={`${styles.section} ${styles.card}`} aria-labelledby="clubs">
            <SectionHead id="clubs" kicker="Reading together" title="Book clubs" />
            {clubs ? <ClubList clubs={clubs} isYou={profile.is_you} name={name} /> : <ListSkeleton rows={2} />}
          </section>
        </aside>
      </div>

      {profile.is_you && (
        <section className={styles.account} aria-labelledby="account">
          <div>
            <h2 id="account" className={styles.accountTitle}>
              Leaving the library?
            </h2>
            <p className={styles.accountText}>Closing your account deletes your shelves, journals and reviews for good.</p>
          </div>
          <button data-action="delete" data-danger="solid" type="button" className={styles.leave} onClick={() => setClosing(true)}>
            <Trash2 aria-hidden />
            <span>Close account</span>
          </button>
        </section>
      )}

      {profile.is_you && (
        <FriendsPanel
          open={friendsOpen}
          banner={color}
          onClose={() => {
            setFriendsOpen(false);
            // so a later #friends link opens it again
            if (window.location.hash === "#friends") {
              history.replaceState(history.state, "", window.location.pathname + window.location.search);
            }
          }}
        />
      )}
      {profile.is_you && (
        <>
          <EditProfileDialog
            open={editing !== null}
            setup={editing === "setup"}
            profile={profile}
            onClose={() => setEditing(null)}
            onSaved={(changes) => {
              setProfile((p) => ({
                ...p,
                username: changes.username,
                bio: changes.bio,
                need_setup: false,
                ...(changes.profile_pic !== undefined ? { profile_pic: changes.profile_pic } : {}),
              }));
              // the header shows the username
              void refresh();
            }}
          />
          <BannerDialog
            open={customising === "banner"}
            banner={profile.banner}
            name={name}
            onClose={() => setCustomising(null)}
            onSaved={(banner) => setProfile((p) => ({ ...p, banner }))}
          />
          <PinBookDialog
            open={customising === "book"}
            current={profile.favorite_book}
            onClose={() => setCustomising(null)}
            onSaved={(favorite_book) => setProfile((p) => ({ ...p, favorite_book }))}
          />
          <ChooseMedalsDialog
            open={customising === "medals"}
            medals={SAMPLE_MEDALS}
            picks={picks}
            onClose={() => setCustomising(null)}
            onSaved={setPicks}
          />
          <CloseAccountDialog
            open={closing}
            counts={counts}
            onClose={() => setClosing(false)}
            onClosed={async () => {
              await logout().catch(() => undefined);
              router.replace("/");
            }}
          />
        </>
      )}
    </main>
  );
}

/** A big round portrait in a gold ring; on your own page it's a button that opens Edit profile */
function Portrait({ profile, onChange }: { profile: Profile; onChange?: () => void }) {
  const src = avatarUrl(profile);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  const face = (
    <>
      <span className={styles.monogram} aria-hidden>
        {initials(profile.username)}
      </span>
      {src && !failed && (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded pictures are served from /media
        <img
          key={src}
          src={src}
          alt=""
          className={styles.portraitImage}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0) setLoaded(true);
          }}
        />
      )}
    </>
  );

  if (!onChange) {
    return (
      <div className={styles.portrait} data-loaded={loaded || undefined} role="img" aria-label={`${profile.username}'s picture`}>
        {face}
      </div>
    );
  }
  return (
    <button
      type="button"
      className={`${styles.portrait} ${styles.portraitButton}`}
      data-loaded={loaded || undefined}
      onClick={onChange}
      aria-label={src ? "Change your picture" : "Add a picture"}
    >
      {face}
      <span className={styles.portraitHint} aria-hidden>
        <Camera />
        <span>{src ? "Change picture" : "Add a picture"}</span>
      </span>
    </button>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className={styles.skList} aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className={styles.sk} />
      ))}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <main className={styles.page} aria-busy="true" aria-label="Loading the profile">
      <section className={styles.hero}>
        <div className={`${styles.band} ${styles.skBand}`} />
        <div className={styles.portraitCol}>
          <div className={`${styles.portrait} ${styles.skPortrait}`} />
        </div>
        <div className={styles.onBand}>
          <span className={`${styles.skDark} ${styles.skKicker}`} />
          <span className={`${styles.skDark} ${styles.skName}`} />
        </div>
        <div className={styles.rest}>
          <span className={`${styles.sk} ${styles.skLine}`} />
          <span className={`${styles.sk} ${styles.skLine} ${styles.skShort}`} />
          <span className={`${styles.sk} ${styles.skButtons}`} />
        </div>
      </section>
      <div className={styles.ledger}>
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className={`${styles.sk} ${styles.skLedger}`} />
        ))}
      </div>
      <div className={styles.grid}>
        <div className={styles.main}>
          <span className={`${styles.sk} ${styles.skBlock}`} />
          <span className={`${styles.sk} ${styles.skBlock}`} />
        </div>
        <div className={styles.side}>
          <span className={`${styles.sk} ${styles.skCard}`} />
          <span className={`${styles.sk} ${styles.skCard}`} />
        </div>
      </div>
    </main>
  );
}
