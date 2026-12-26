"use client";

/**
 * Who's in the club, and how far everyone has read.
 *
 *   Where everyone is                                   Dune · 412 pages
 *   p.1 ──(A)────(B)(C)──────────────(D)──────────────── p.412
 *
 *   (A) Ava    Owner         ▓▓▓▓▓░░░░░  page 120 · 29%     [⋯]
 *   (B) Ben    You           ▓▓▓░░░░░░░  page 80
 *
 * Owners can make someone else an owner, step them back down, or remove them.
 * Members (or only owners, as the club decides) can invite readers
 * (InviteDialog); a reader who accepts appears here.
 * Saving your page (in the Now reading card) moves you live: your marker
 * slides along the track, your bar grows, your page rolls, and the list
 * re-sorts with the rows gliding to their new places.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Crown, MoreHorizontal, UserMinus, UserCheck, UserPlus, UserX } from "lucide-react";
import { FRIENDS_CHANGED } from "@/lib/friends";
import { InviteDialog } from "../InviteDialog";
import type { ClubDetail } from "@/lib/clubs";
import { plural } from "@/lib/clubs";
import { dayLabel, fetchMembers, removeMember, setOwner, type Member } from "@/lib/clubRoom";
import { Odometer } from "../room/Odometer";
import { ReaderAvatar } from "../room/Social";
import { MembersSkeleton } from "./TabSkeletons";
import styles from "./Members.module.css";

export function MembersTab({
  club,
  isOwner,
  viewerId,
  onChanged,
}: {
  club: ClubDetail;
  isOwner: boolean;
  viewerId: number | null;
  onChanged: () => void;
}) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [version, setVersion] = useState(0);
  const total = club.book_details?.page_count ?? null;
  const canInvite = !!club.is_user_member && (isOwner || club.members_can_invite !== false);

  useEffect(() => {
    const controller = new AbortController();
    fetchMembers(club.id, controller.signal)
      .then(setMembers)
      .catch((err) => !controller.signal.aborted && setError(err.message));
    return () => controller.abort();
  }, [club.id, version]);

  // someone accepted an invite (the bell heard about it): show them
  useEffect(() => {
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener(FRIENDS_CHANGED, refresh);
    return () => window.removeEventListener(FRIENDS_CHANGED, refresh);
  }, []);

  // Your page saved elsewhere on the page: move you without refetching everyone
  const viewerPage = club.viewer_page;
  useEffect(() => {
    if (viewerPage == null || viewerId == null) return;
    setMembers((list) =>
      list?.map((m) => (m.user === viewerId && m.current_page !== viewerPage ? { ...m, current_page: viewerPage } : m)) ?? list
    );
  }, [viewerPage, viewerId]);

  // Rows that change place glide there (FLIP): measure before and after each render
  const listRef = useRef<HTMLOListElement>(null);
  const lastTops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tops = new Map<string, number>();
    for (const row of Array.from(list.children) as HTMLElement[]) {
      const id = row.dataset.id ?? "";
      tops.set(id, row.offsetTop);
      const before = lastTops.current.get(id);
      if (!still && before !== undefined && before !== row.offsetTop) {
        row.animate([{ transform: `translateY(${before - row.offsetTop}px)` }, { transform: "none" }], {
          duration: 520,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        });
      }
    }
    lastTops.current = tops;
  });

  if (error && !members) return <p className={styles.error}>{error}</p>;
  if (!members) return <MembersSkeleton />;

  const sorted = [...members].sort(
    (a, b) => Number(!!b.is_admin) - Number(!!a.is_admin) || (b.current_page ?? 0) - (a.current_page ?? 0)
  );
  const owners = members.filter((m) => m.is_admin).length;
  // Readers on the same page share one marker: the first one's face, "+N"
  const groups: Member[][] = [];
  for (const m of [...members].sort((a, b) => (a.current_page ?? 0) - (b.current_page ?? 0))) {
    const last = groups[groups.length - 1];
    if (last && (last[0].current_page ?? 0) === (m.current_page ?? 0)) last.push(m);
    else groups.push([m]);
  }
  for (const g of groups) g.sort((a, b) => Number(b.user === viewerId) - Number(a.user === viewerId));
  const pct = (m: Member) => (total ? Math.min(100, Math.round(((m.current_page ?? 0) / total) * 100)) : 0);

  return (
    <div className={styles.members}>
      {club.book_details && total ? (
        <section className={styles.race} aria-labelledby="race-heading">
          <div className={styles.raceHead}>
            <h2 id="race-heading" className={styles.heading}>
              Where everyone is
            </h2>
            <p className={styles.raceBook}>
              <em>{club.book_details.title}</em> · {total} pages
            </p>
          </div>
          <div className={styles.track}>
            <span className={styles.trackLine} aria-hidden />
            {groups.map((group, i) => {
              const [first, ...rest] = group;
              const page = first.current_page ?? 0;
              const you = group.some((m) => m.user === viewerId);
              const label = `${first.username}${rest.length ? ` and ${rest.length} more` : ""}, page ${page}`;
              return (
                <span
                  key={you ? "you" : first.id}
                  className={styles.marker}
                  data-you={you || undefined}
                  data-lane={i % 2}
                  style={{ "--at": `${pct(first)}%`, "--i": i } as React.CSSProperties}
                  tabIndex={0}
                  aria-label={label}
                >
                  <span className={styles.face}>
                    <ReaderAvatar name={first.username} src={first.profile_pic} size={30} />
                    {rest.length > 0 && <span className={styles.more}>+{rest.length}</span>}
                  </span>
                  <span className={styles.tag} role="tooltip">
                    <strong>{first.username}</strong>
                    {rest.length > 0 && <span> and {rest.length} more</span>}
                    <em>p. {page}</em>
                  </span>
                </span>
              );
            })}
            <span className={styles.trackStart}>p. 1</span>
            <span className={styles.trackEnd}>p. {total}</span>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="members-heading">
        <div className={styles.listHead}>
          <h2 id="members-heading" className={styles.heading}>
            {plural(members.length, "member")}
          </h2>
          <p className={styles.sub}>{plural(owners, "owner")} running the club</p>
          {canInvite && (
            <button type="button" className={styles.inviteButton} onClick={() => setInviting(true)} aria-haspopup="dialog">
              <UserPlus aria-hidden />
              Invite readers
            </button>
          )}
        </div>
        <ol className={styles.list} ref={listRef}>
          {sorted.map((m, i) => (
            <MemberRow
              key={m.id}
              member={m}
              index={i}
              total={total}
              percent={pct(m)}
              isYou={m.user === viewerId}
              canManage={isOwner && m.user !== viewerId}
              lastOwner={!!m.is_admin && owners <= 1}
              clubId={club.id}
              onChange={(next) => {
                setMembers((list) =>
                  next ? (list ?? []).map((x) => (x.id === next.id ? next : x)) : (list ?? []).filter((x) => x.id !== m.id)
                );
                onChanged();
              }}
            />
          ))}
        </ol>
      </section>
      {canInvite && (
        <InviteDialog
          open={inviting}
          onClose={() => setInviting(false)}
          clubId={club.id}
          clubName={club.name}
          viewerId={viewerId}
        />
      )}
    </div>
  );
}

function MemberRow({
  member,
  index,
  total,
  percent,
  isYou,
  canManage,
  lastOwner,
  clubId,
  onChange,
}: {
  member: Member;
  index: number;
  total: number | null;
  percent: number;
  isYou: boolean;
  canManage: boolean;
  lastOwner: boolean;
  clubId: number;
  onChange: (next: Member | null) => void;
}) {
  const [menu, setMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);

  async function run(action: () => Promise<Member | null>) {
    setBusy(true);
    setError(null);
    setMenu(false);
    try {
      onChange(await action());
      setConfirming(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  const page = member.current_page ?? 0;

  return (
    <li className={styles.row} data-id={member.id} data-you={isYou || undefined} style={{ "--i": Math.min(index, 12) } as React.CSSProperties}>
      <ReaderAvatar name={member.username} src={member.profile_pic} size={44} />
      <div className={styles.who}>
        <p className={styles.name}>
          {member.username}
          {member.is_admin && (
            <span className={styles.ownerTag}>
              <Crown aria-hidden />
              Owner
            </span>
          )}
          {isYou && <span className={styles.youTag}>You</span>}
        </p>
        <p className={styles.joined}>Joined {dayLabel(member.join_date)}</p>
      </div>
      <div className={styles.progress}>
        {total ? (
          <>
            <div className={styles.bar} aria-hidden>
              <span style={{ width: `${percent}%` }} />
            </div>
            <p className={styles.page}>
              {page ? (
                <>
                  Page{" "}
                  <strong>
                    <Odometer value={page} />
                    <span className={styles.srOnly}>{page}</span>
                  </strong>{" "}
                  <span>· {percent}%</span>
                </>
              ) : (
                "Not started"
              )}
            </p>
          </>
        ) : (
          <p className={styles.page}>{page ? `Page ${page}` : member.reading_status}</p>
        )}
      </div>
      {canManage && (
        <div className={styles.manage} ref={wrap}>
          {confirming ? (
            <span className={styles.confirm}>
              Remove {member.username}?
              <button data-danger="solid" type="button" className={styles.danger} onClick={() => run(async () => (await removeMember(clubId, member.id), null))} disabled={busy}>
                Remove
              </button>
              <button type="button" className={styles.plain} onClick={() => setConfirming(false)}>
                Keep
              </button>
            </span>
          ) : (
            <>
              <button
                type="button"
                className={styles.menuButton}
                aria-label={`Manage ${member.username}`}
                aria-expanded={menu}
                onClick={() => setMenu((m) => !m)}
                disabled={busy}
              >
                <MoreHorizontal aria-hidden />
              </button>
              {menu && (
                <div className={styles.menu} role="menu">
                  {member.is_admin ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => run(() => setOwner(clubId, member.id, false))}
                      disabled={lastOwner}
                      title={lastOwner ? "A club needs at least one owner" : undefined}
                    >
                      <UserMinus aria-hidden />
                      Step down as owner
                    </button>
                  ) : (
                    <button type="button" role="menuitem" onClick={() => run(() => setOwner(clubId, member.id, true))}>
                      <UserCheck aria-hidden />
                      Make an owner
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuDanger}
                    disabled={!!member.is_admin}
                    title={member.is_admin ? "Step them down as owner first" : undefined}
                    onClick={() => {
                      setMenu(false);
                      setConfirming(true);
                    }}
                  >
                    <UserX aria-hidden />
                    Remove from the club
                  </button>
                </div>
              )}
            </>
          )}
          {error && (
            <span className={styles.rowError} role="alert">
              {error}
            </span>
          )}
        </div>
      )}
    </li>
  );
}
