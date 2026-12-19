"use client";

/**
 * Invite readers to a club (Members tab → Invite readers).
 *
 *   ┌ Invite to Night Readers ─────────────────── × ┐
 *   │ [🔍 Find a reader by name                   ] │
 *   │ YOUR FRIENDS                                   │   ← or, with a query, the readers matching it
 *   │ (gw) gwen                          [Invite]    │
 *   │ (mi) milo                        In the club   │
 *   │ WAITING ON 2                                   │   ← invites still open, to take back
 *   │ (ot) otto · invited by you 2h ago  [Take back] │
 *   └────────────────────────────────────────────────┘
 *
 * Invites go out at once and the row turns to "Invited". Search waits for a
 * short pause in typing. InviteRule is the owners' "who can invite" choice
 * in the club's settings.
 */
import { useEffect, useId, useRef, useState } from "react";
import { Check, Search, UserPlus, X } from "lucide-react";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { ago } from "@/lib/clubRoom";
import {
  cancelInvite,
  fetchCandidates,
  fetchSentInvites,
  InviteError,
  sendInvite,
  type InviteCandidate,
  type SentInvite,
} from "@/lib/invites";
import { ReaderAvatar } from "./room/Social";
import form from "@/components/shelves/ShelfFormDialog.module.css";
import styles from "./InviteDialog.module.css";

const SEARCH_DELAY_MS = 220;

export function InviteDialog({
  open,
  onClose,
  clubId,
  clubName,
  viewerId,
}: {
  open: boolean;
  onClose: () => void;
  clubId: number;
  clubName: string;
  viewerId: number | null;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<InviteCandidate[] | "error" | null>(null);
  const [sent, setSent] = useState<SentInvite[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { close, dialogProps } = useModalDialog({
    open,
    focus: "input",
    onOpen: () => {
      setQuery("");
      setProblem(null);
    },
  });

  // the invites still open
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetchSentInvites(clubId, controller.signal).then(setSent, () => {});
    return () => controller.abort();
  }, [open, clubId]);

  // your friends, or the readers matching the query
  const q = query.trim();
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        fetchCandidates(clubId, q, controller.signal).then(setPeople, () => {
          if (!controller.signal.aborted) setPeople("error");
        });
      },
      q ? SEARCH_DELAY_MS : 0
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, clubId, q]);

  const setStatus = (userId: number, club_status: InviteCandidate["club_status"]) =>
    setPeople((list) => (Array.isArray(list) ? list.map((p) => (p.id === userId ? { ...p, club_status } : p)) : list));

  const invite = async (reader: InviteCandidate) => {
    setBusy(reader.id);
    setProblem(null);
    try {
      const made = await sendInvite(clubId, reader.id);
      setStatus(reader.id, "invited");
      setSent((list) => [made, ...list.filter((s) => s.id !== made.id)]);
    } catch (e) {
      setProblem(e instanceof InviteError ? e.message : "Couldn't send the invite.");
    } finally {
      setBusy(null);
    }
  };

  const takeBack = async (invite: SentInvite) => {
    setBusy(invite.reader.id);
    setProblem(null);
    try {
      await cancelInvite(clubId, invite.id);
      setSent((list) => list.filter((s) => s.id !== invite.id));
      setStatus(invite.reader.id, "none");
    } catch (e) {
      setProblem(e instanceof InviteError ? e.message : "Couldn't take the invite back.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <dialog {...dialogProps} className={`${form.dialog} ${styles.dialog}`} aria-labelledby={`${id}-t`} onClose={onClose}>
      <div className={`${form.panel} ${styles.panel}`}>
        <header className={form.head}>
          <h2 id={`${id}-t`} className={form.title}>
            Invite to <em className={styles.clubName}>{clubName}</em>
          </h2>
          <button type="button" className={form.close} onClick={close} aria-label="Close">
            <X aria-hidden />
          </button>
        </header>

        <div className={styles.searchBar}>
          <Search aria-hidden className={styles.searchIcon} />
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
            maxLength={60}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <p className={styles.problem} role="status">
          {problem}
        </p>

        <div className={styles.body}>
          <section aria-label={q ? "Readers found" : "Your friends"}>
            <p className={styles.sectionHead}>{q ? `Readers matching “${q}”` : "Your friends"}</p>
            {people === null ? (
              <ul className={styles.list} aria-hidden>
                {[0, 1, 2].map((i) => (
                  <li key={i} className={styles.skRow} style={{ "--i": i } as React.CSSProperties}>
                    <span />
                    <span />
                  </li>
                ))}
              </ul>
            ) : people === "error" ? (
              <p className={styles.quiet}>We couldn&rsquo;t look for readers just now.</p>
            ) : people.length === 0 ? (
              <p className={styles.quiet}>
                {q ? "No reader by that name." : "Your friends will show up here. Find anyone else by name above."}
              </p>
            ) : (
              <ul className={styles.list} key={q}>
                {people
                  .filter((p) => p.id !== viewerId)
                  .map((p, i) => (
                    <li key={p.id} className={styles.row} style={{ "--i": Math.min(i, 10) } as React.CSSProperties}>
                      <ReaderAvatar name={p.username} src={p.profile_pic} size={40} />
                      <span className={styles.who}>
                        <span className={styles.name}>{p.username}</span>
                        {p.shared_clubs > 0 && (
                          <span className={styles.meta}>
                            {p.shared_clubs} {p.shared_clubs === 1 ? "club" : "clubs"} in common
                          </span>
                        )}
                      </span>
                      <span key={p.club_status} className={styles.state}>
                        {p.club_status === "member" ? (
                          <span className={styles.note}>In the club</span>
                        ) : p.club_status === "invited" ? (
                          <span className={styles.invited}>
                            <Check aria-hidden className={styles.tick} />
                            Invited
                          </span>
                        ) : (
                          <button
                            type="button"
                            className={styles.invite}
                            disabled={busy === p.id}
                            onClick={() => invite(p)}
                            aria-label={`Invite ${p.username}`}
                          >
                            <UserPlus aria-hidden />
                            Invite
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
              </ul>
            )}
          </section>

          {sent.length > 0 && (
            <section aria-label="Invites waiting for an answer" className={styles.waiting}>
              <p className={styles.sectionHead}>Waiting on {sent.length}</p>
              <ul className={styles.list}>
                {sent.map((s, i) => (
                  <li key={s.id} className={styles.row} style={{ "--i": Math.min(i, 10) } as React.CSSProperties}>
                    <ReaderAvatar name={s.reader.username} src={s.reader.profile_pic} size={40} />
                    <span className={styles.who}>
                      <span className={styles.name}>{s.reader.username}</span>
                      <span className={styles.meta}>
                        Invited by {s.sender.id === viewerId ? "you" : s.sender.username} {ago(s.created_on)}
                      </span>
                    </span>
                    {/* you see your own invites, or (owners) all of them: either way you can take them back */}
                    <button
                        type="button"
                        className={styles.takeBack}
                        disabled={busy === s.reader.id}
                        onClick={() => takeBack(s)}
                        aria-label={`Take back the invite to ${s.reader.username}`}
                      >
                        Take back
                      </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </dialog>
  );
}

/** Owners choose who can invite: everyone in the club, or only the owners */
export function InviteRule({ value, onChange }: { value: boolean; onChange: (membersCanInvite: boolean) => void }) {
  const id = useId();
  return (
    <fieldset className={styles.rule}>
      <legend className={styles.ruleLabel}>Who can invite readers</legend>
      <div className={styles.segments} role="radiogroup" aria-labelledby={`${id}-l`}>
        {[
          { on: true, label: "Any member" },
          { on: false, label: "Owners only" },
        ].map((o) => (
          <button
            key={String(o.on)}
            type="button"
            role="radio"
            aria-checked={value === o.on}
            className={styles.segment}
            onClick={() => onChange(o.on)}
          >
            {o.label}
          </button>
        ))}
        <span className={styles.slider} data-right={!value || undefined} aria-hidden />
      </div>
      <span id={`${id}-l`} className={styles.srOnly}>
        Who can invite readers
      </span>
    </fieldset>
  );
}
