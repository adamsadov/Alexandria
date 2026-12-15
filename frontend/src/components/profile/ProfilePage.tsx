"use client";

/**
 * /profile/<id>: a reader's page.
 *
 *   ┌───────────── green band (library engraving) ─────────────┐
 *   │ (portrait)  A reader since March 2025 · Name             │
 *   └──────────────────────────────────────────────────────────┘
 *     (ring)      bio                       [Edit] [Shelves] [Journals]
 *   ── ledger: books read · shelves · journals · reviews · clubs ──
 *   ┌ reading stand ────────────────────┐  ┌ achievements ┐
 *   │ shelves (fanned stacks)           │  │ reading stats│
 *   │ reviews                           │  │ book clubs   │
 *   └───────────────────────────────────┘  └──────────────┘
 *   (your own page) Close your account
 *
 * Shelves and Journals open that reader's own pages (yours, or a read-only
 * view of theirs). Achievements and reading stats are placeholders until
 * their backends exist (#63, #64).
 */
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Camera, Feather, Library, Pencil, Trash2 } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { useSession } from "@/lib/session";
import { initials } from "@/lib/portraits";
import {
  avatarUrl,
  fetchProfile,
  fetchProfileClubs,
  fetchProfileReviews,
  journalsHref,
  memberSince,
  ProfileNotFoundError,
  shelvesHref,
  type Profile,
  type ProfileClub,
  type ProfileReview,
} from "@/lib/profile";
import { CloseAccountDialog } from "./CloseAccountDialog";
import { EditProfileDialog } from "./EditProfileDialog";
import {
  ClubList,
  CountUp,
  Medals,
  ReadingStand,
  ReadingStats,
  ReviewList,
  SectionHead,
  ShelfStacks,
} from "./ProfileSections";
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
  const { isAuthenticated, refresh, logout } = useSession();
  const router = useRouter();

  useEffect(() => {
    const controller = new AbortController();
    if (isAuthenticated) fetchProfileClubs(profile.id, controller.signal).then(setClubs, () => setClubs([]));
    else setClubs([]);
    fetchProfileReviews(profile.id, controller.signal).then(setReviews, () => setReviews([]));
    return () => controller.abort();
  }, [profile.id, isAuthenticated]);

  const name = profile.username;
  const shelves = shelvesHref(profile);
  const journals = journalsHref(profile);
  const { counts } = profile;

  const ledger = [
    { label: counts.books_read === 1 ? "book read" : "books read", value: counts.books_read, href: shelves },
    { label: counts.shelves === 1 ? "shelf" : "shelves", value: counts.shelves, href: shelves },
    { label: counts.journals === 1 ? "journal" : "journals", value: counts.journals, href: journals },
    { label: counts.reviews === 1 ? "review" : "reviews", value: counts.reviews, href: "#reviews" },
    { label: counts.clubs === 1 ? "club" : "clubs", value: counts.clubs, href: "#clubs" },
  ];

  return (
    <main className={styles.page}>
      <section className={styles.hero} aria-labelledby="profile-name">
        <div className={styles.band} aria-hidden>
          <Image src="/landing/library-engraving.jpg" alt="" fill priority sizes="100vw" className={styles.bandImage} />
        </div>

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
            <Medals />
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
          <button data-action="delete" type="button" className={styles.leave} onClick={() => setClosing(true)}>
            <Trash2 aria-hidden />
            <span>Close account</span>
          </button>
        </section>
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
