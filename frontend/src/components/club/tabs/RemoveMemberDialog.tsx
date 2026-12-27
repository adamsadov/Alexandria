"use client";

/** The question before an owner removes someone from the club (Members.tsx). */
import { useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { removeMember, type Member } from "@/lib/clubRoom";
import form from "@/components/shelves/ShelfFormDialog.module.css";
import { ReaderAvatar } from "../room/Social";
import styles from "./Members.module.css";

export function RemoveMemberDialog({
  member,
  clubId,
  isPrivate,
  onClose,
  onRemoved,
}: {
  /** Who it's about; null closes it */
  member: Member | null;
  clubId: number;
  isPrivate: boolean;
  onClose: () => void;
  onRemoved: (member: Member) => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // stays up while the dialog animates shut
  const last = useRef(member);
  if (member) last.current = member;
  const who = last.current;

  const { close, finish, dialogProps } = useModalDialog({
    open: !!member,
    canClose: !busy,
    focus: "[data-keep]",
    onOpen: () => {
      setBusy(false);
      setError(null);
    },
  });

  async function remove() {
    if (!who) return;
    setBusy(true);
    setError(null);
    try {
      await removeMember(clubId, who.id);
      onRemoved(who);
      finish();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove them.");
      setBusy(false);
    }
  }

  return (
    <dialog {...dialogProps} className={form.dialog} aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} onClose={onClose}>
      <div className={form.panel}>
        {who && (
          <>
            <header className={form.head}>
              <h2 id={`${id}-t`} className={form.title}>
                Remove from the club?
              </h2>
              <button type="button" className={form.close} onClick={close} aria-label="Close" disabled={busy}>
                <X aria-hidden />
              </button>
            </header>
            <div className={form.form}>
              <div className={styles.leaving}>
                <ReaderAvatar name={who.username} src={who.profile_pic} size={52} />
                <p id={`${id}-d`}>
                  <strong>{who.username}</strong> will lose their place and their replies to events.{" "}
                  {isPrivate ? "They'll need a new invite to come back." : "They can join again whenever they like."}
                </p>
              </div>
              {error && (
                <p className={form.alert} role="alert">
                  {error}
                </p>
              )}
              <div className={form.actions}>
                <button data-keep type="button" className={form.secondary} onClick={close} disabled={busy}>
                  Keep them
                </button>
                <button
                  data-danger="solid"
                  type="button"
                  className={`${form.danger} ${styles.removeThem}`}
                  onClick={remove}
                  disabled={busy}
                >
                  {busy ? "Removing" : "Remove"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
