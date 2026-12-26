"use client";

/**
 * Run the club (owners only): its picture, name, description and whether it's
 * open or invite-only, in the same frame as "Start a club".
 *
 *   [picture]  Name ______________
 *              Description ________
 *   [open / invite-only switch]
 *   Where the rest lives: book → Books, dates → Schedule, announcements,
 *   members, the About page → their tabs.
 *   [Close the club]                         [Cancel] [Save changes]
 *
 * "Close the club" asks once more, then deletes it and goes back to /club.
 */
import { FormEvent, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ImagePlus, Trash2, X } from "lucide-react";
import { ImageCropper, usePicturePick } from "@/components/ui/ImageCropper";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { PrivacySwitch } from "@/components/shelves/ShelfFormDialog";
import { clubImage, monogram, type ClubDetail } from "@/lib/clubs";
import { deleteClub, updateClub, uploadClubImage } from "@/lib/clubRoom";
import { CLUB_PRIVACY } from "./ClubFormDialog";
import { InviteRule } from "./InviteDialog";
import form from "@/components/shelves/ShelfFormDialog.module.css";
import styles from "./ClubFormDialog.module.css";

type Phase = "idle" | "saving" | "saved" | "closing";

export function ClubSettingsDialog({
  open,
  club,
  onClose,
  onSaved,
  onJump,
}: {
  open: boolean;
  club: ClubDetail;
  onClose: () => void;
  onSaved: () => Promise<void>;
  /** Go to one of the club's tabs (and close this) */
  onJump: (tab: string) => void;
}) {
  const id = useId();
  const router = useRouter();
  const [name, setName] = useState(club.name);
  const [desc, setDesc] = useState(club.club_desc ?? "");
  const [isPrivate, setIsPrivate] = useState(!!club.is_private);
  const [membersInvite, setMembersInvite] = useState(club.members_can_invite !== false);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [confirmClose, setConfirmClose] = useState(false);
  const busy = phase === "saving" || phase === "closing";
  const pick = usePicturePick({ onProblem: setError });
  const current = pick.picked?.preview ?? clubImage(club);

  const { close, dialogProps } = useModalDialog({
    open,
    canClose: !busy,
    focus: "input:not([type=file])",
    onOpen: () => {
      setName(club.name);
      setDesc(club.club_desc ?? "");
      setIsPrivate(!!club.is_private);
      setMembersInvite(club.members_can_invite !== false);
      pick.reset();
      setError(null);
      setPhase("idle");
      setConfirmClose(false);
    },
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("The club needs a name.");
    setPhase("saving");
    setError(null);
    try {
      await updateClub(club.id, {
        name: name.trim(),
        club_desc: desc.trim(),
        is_private: isPrivate,
        members_can_invite: membersInvite,
      });
      if (pick.picked) await uploadClubImage(club.id, pick.picked.file, pick.picked.crop);
      await onSaved();
      setPhase("saved");
      window.setTimeout(close, 380);
    } catch (err) {
      setPhase("idle");
      setError(err instanceof Error ? err.message : "Couldn't save the club.");
    }
  }

  async function closeClub() {
    setPhase("closing");
    setError(null);
    try {
      await deleteClub(club.id);
      router.push("/club");
    } catch (err) {
      setPhase("idle");
      setError(err instanceof Error ? err.message : "Couldn't close the club.");
    }
  }

  const jump = (tab: string) => {
    onJump(tab);
    close();
  };

  return (
    <dialog {...dialogProps} className={`${form.dialog} ${styles.dialog}`} aria-labelledby={`${id}-t`} onClose={onClose}>
      <div className={form.panel}>
        <header className={form.head}>
          <h2 id={`${id}-t`} className={form.title}>
            Run the club
          </h2>
          <button type="button" className={form.close} onClick={close} aria-label="Close" disabled={busy}>
            <X aria-hidden />
          </button>
        </header>

        <input className={styles.file} {...pick.inputProps} />

        {pick.framing && (
          <ImageCropper
            key={pick.framing.url}
            src={pick.framing.url}
            kind="club"
            name={name}
            initialCrop={pick.initialCrop}
            onDone={(crop, preview) => {
              pick.done(crop, preview);
              setError(null);
            }}
            onCancel={pick.cancel}
            onChooseAnother={pick.choose}
            className={form.form}
          />
        )}
        <form
          className={form.form}
          onSubmit={onSubmit}
          noValidate
          hidden={!!pick.framing}
          style={pick.framing ? { display: "none" } : undefined}
        >
          <div className={styles.identity}>
            <div className={styles.crestPick}>
              <button
                type="button"
                className={styles.crest}
                onClick={pick.choose}
                aria-label="Choose a new picture for the club"
                disabled={busy}
              >
                {current ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={current} alt="" />
                ) : (
                  <span className={styles.monogram} aria-hidden>
                    {name.trim() ? monogram(name) : <ImagePlus />}
                  </span>
                )}
                <span className={styles.crestHint} aria-hidden>
                  Change
                </span>
              </button>
              {pick.picked && (
                <span className={styles.crestTools}>
                  <button type="button" className={styles.crestClear} onClick={pick.reframe} disabled={busy}>
                    Adjust
                  </button>
                  <button type="button" className={styles.crestClear} onClick={pick.clear} disabled={busy}>
                    Undo
                  </button>
                </span>
              )}
            </div>
            <div className={styles.identityFields}>
              <div className={form.field}>
                <label htmlFor={`${id}-n`} className={form.label}>
                  Name
                </label>
                <div className={form.inputWrap}>
                  <input
                    id={`${id}-n`}
                    className={form.input}
                    value={name}
                    maxLength={100}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className={form.field}>
                <label htmlFor={`${id}-d`} className={form.label}>
                  What it&apos;s about <span className={form.optional}>optional</span>
                </label>
                <div className={form.inputWrap}>
                  <textarea
                    id={`${id}-d`}
                    className={form.input}
                    rows={2}
                    maxLength={500}
                    value={desc}
                    onChange={(e) => setDesc(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          <PrivacySwitch value={isPrivate} onChange={setIsPrivate} copy={CLUB_PRIVACY} />
          <InviteRule value={membersInvite} onChange={setMembersInvite} />

          <p className={styles.jumps}>
            Everything else is changed where it lives:{" "}
            <button type="button" onClick={() => jump("books")}>
              the book
            </button>
            ,{" "}
            <button type="button" onClick={() => jump("schedule")}>
              the schedule
            </button>
            ,{" "}
            <button type="button" onClick={() => jump("announcements")}>
              announcements
            </button>
            ,{" "}
            <button type="button" onClick={() => jump("members")}>
              members
            </button>{" "}
            and{" "}
            <button type="button" onClick={() => jump("about")}>
              the About page
            </button>
            .
          </p>

          {error && (
            <p className={form.alert} role="alert">
              {error}
            </p>
          )}

          {confirmClose ? (
            <div className={form.confirm} role="group" aria-label="Close the club?">
              <p className={form.confirmText}>
                Close <strong>{club.name}</strong> for good? Its discussions, announcements and schedule go with it.
                This can&apos;t be undone.
              </p>
              <div className={form.actions}>
                <button type="button" className={form.secondary} onClick={() => setConfirmClose(false)} disabled={busy}>
                  Keep it open
                </button>
                <button data-action="delete" data-danger="solid" type="button" className={form.danger} onClick={closeClub} disabled={busy}>
                  <Trash2 aria-hidden />
                  <span>{phase === "closing" ? "Closing" : "Close the club"}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className={form.actions}>
              <button
                data-action="delete"
                data-danger="solid"
                type="button"
                className={form.remove}
                onClick={() => setConfirmClose(true)}
                disabled={busy}
              >
                <Trash2 aria-hidden />
                <span>Close the club</span>
              </button>
              <button type="button" className={form.secondary} onClick={close} disabled={busy}>
                Cancel
              </button>
              <button
                type="submit"
                className={form.primary}
                disabled={busy}
                data-state={phase === "saved" ? "done" : phase === "saving" ? "busy" : undefined}
              >
                <span>
                  {
                    {
                      idle: "Save changes",
                      saving: "Saving",
                      saved: "Saved",
                      closing: "Save changes",
                    }[phase]
                  }
                </span>
                <span className={form.primaryIcon} aria-hidden>
                  {phase === "saved" ? <Check /> : <ArrowRight />}
                </span>
              </button>
            </div>
          )}
        </form>
      </div>
    </dialog>
  );
}
