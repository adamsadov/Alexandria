"use client";

/**
 * Edit your profile: picture, reader's name and bio. A native <dialog> in the
 * same frame as the shelves dialogs.
 *
 * In "setup" mode (a new account whose username is still its email) it asks
 * for a name first and starts with the name field empty.
 *
 * Picking a picture opens the cropper in place of the form (a round frame on
 * a square crop); "Use this picture" comes back here with the preview. It
 * uploads when you save, with its crop box, and Cancel leaves the old one.
 */
import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Camera, Check, Crop, X } from "lucide-react";
import { ImageCropper, usePicturePick } from "@/components/ui/ImageCropper";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { initials } from "@/lib/portraits";
import { PICTURE_FORMATS } from "@/lib/pictures";
import { BIO_MAX_LENGTH, ProfileFieldError, saveProfile, uploadPicture, type Profile } from "@/lib/profile";
import { mediaUrl } from "@/lib/api";
import styles from "./ProfileDialog.module.css";

type Phase = "idle" | "saving" | "saved";
type Errors = Partial<Record<"username" | "bio" | "picture" | "form", string>>;

export function EditProfileDialog({
  open,
  profile,
  setup = false,
  onClose,
  onSaved,
}: {
  open: boolean;
  profile: Profile;
  /** A new account: ask for a reader's name */
  setup?: boolean;
  onClose: () => void;
  onSaved: (changes: { username: string; bio: string; profile_pic?: string | null }) => void;
}) {
  const id = useId();
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [phase, setPhase] = useState<Phase>("idle");
  const [shake, setShake] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const busy = phase !== "idle";
  const pick = usePicturePick({
    onProblem: (problem) => {
      setErrors((e) => ({ ...e, picture: problem }));
      setShake((n) => n + 1);
    },
  });

  const { close, finish, dialogProps } = useModalDialog({
    open,
    canClose: !busy,
    focus: setup ? "input:not([type=file])" : "textarea",
    onOpen: () => {
      setUsername(setup ? "" : profile.username);
      setBio(profile.bio ?? "");
      pick.reset();
      setErrors({});
      setPhase("idle");
    },
  });

  useEffect(() => {
    if (!shake || !panel.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    panel.current.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-7px)" },
        { transform: "translateX(6px)" },
        { transform: "translateX(-3px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 380, easing: "cubic-bezier(0.36, 0.07, 0.19, 0.97)" }
    );
  }, [shake]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const name = username.trim();
    const found: Errors = {};
    if (!name) found.username = "Pick a name to read under.";
    else if (name.length > 150) found.username = "Keep it under 150 characters.";
    if (bio.trim().length > BIO_MAX_LENGTH) found.bio = `Keep it to ${BIO_MAX_LENGTH} characters.`;
    if (Object.keys(found).length) {
      setErrors(found);
      setShake((n) => n + 1);
      return;
    }

    setPhase("saving");
    setErrors({});
    try {
      await saveProfile({ username: name, bio });
      const picked = pick.picked;
      const profile_pic = picked ? await uploadPicture(picked.file, picked.crop) : undefined;
      setPhase("saved");
      window.setTimeout(() => {
        onSaved({ username: name, bio: bio.trim(), profile_pic });
        finish();
      }, 520);
    } catch (err) {
      setPhase("idle");
      const field = err instanceof ProfileFieldError ? err.field : null;
      setErrors({
        [field ?? "form"]: err instanceof Error ? err.message : "Your changes didn't save. Try again.",
      });
      setShake((n) => n + 1);
    }
  }

  const left = BIO_MAX_LENGTH - bio.trim().length;
  const shown = pick.picked?.preview ?? mediaUrl(profile.profile_pic);
  const label = {
    idle: setup ? "Start reading" : "Save changes",
    saving: "Saving",
    saved: "Saved",
  }[phase];

  return (
    <dialog {...dialogProps} className={styles.dialog} aria-labelledby={`${id}-title`} onClose={onClose}>
      <div className={styles.panel} ref={panel}>
        <header className={styles.head}>
          <h2 id={`${id}-title`} className={styles.title}>
            {setup ? "Welcome to the library" : "Edit your profile"}
          </h2>
          <button type="button" className={styles.close} onClick={close} aria-label="Close" disabled={busy}>
            <X aria-hidden />
          </button>
        </header>

        <input className={styles.fileInput} {...pick.inputProps} />

        {pick.framing && (
          <ImageCropper
            key={pick.framing.url}
            src={pick.framing.url}
            kind="profile"
            initialCrop={pick.initialCrop}
            onDone={(crop, preview) => {
              pick.done(crop, preview);
              setErrors((e) => ({ ...e, picture: undefined }));
            }}
            onCancel={pick.cancel}
            onChooseAnother={pick.choose}
            className={styles.form}
          />
        )}
        <form
          className={styles.form}
          onSubmit={onSubmit}
          noValidate
          hidden={!!pick.framing}
          style={pick.framing ? { display: "none" } : undefined}
        >
          {setup && (
            <p className={styles.hint}>Choose the name other readers will know you by. You can change it later.</p>
          )}

          <div className={styles.field} data-invalid={errors.picture ? "" : undefined}>
            <div className={styles.picture}>
              <button
                type="button"
                className={styles.avatarButton}
                onClick={pick.choose}
                disabled={busy}
                aria-label={shown ? "Change your picture" : "Add a picture"}
                aria-describedby={`${id}-picture-hint`}
              >
                {shown ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a local preview or an uploaded picture
                  <img key={shown} src={shown} alt="" />
                ) : (
                  <span className={styles.monogram} aria-hidden>
                    {initials(username || profile.username)}
                  </span>
                )}
                <span className={styles.camera} aria-hidden>
                  <Camera />
                </span>
              </button>
              <span className={styles.pictureText} id={`${id}-picture-hint`}>
                <strong>{pick.picked ? pick.picked.file.name : shown ? "Your picture" : "No picture yet"}</strong>
                <span>{PICTURE_FORMATS}, up to 5 MB.</span>
                {pick.picked && (
                  <button type="button" className={styles.reframe} onClick={pick.reframe} disabled={busy}>
                    <Crop aria-hidden />
                    Adjust the framing
                  </button>
                )}
              </span>
            </div>
            {errors.picture && (
              <span className={styles.fieldError} role="alert">
                {errors.picture}
              </span>
            )}
          </div>

          <div className={styles.field} data-invalid={errors.username ? "" : undefined}>
            <label htmlFor={`${id}-name`} className={styles.label}>
              Reader&rsquo;s name
            </label>
            <div className={styles.inputWrap}>
              <input
                id={`${id}-name`}
                className={styles.input}
                value={username}
                maxLength={150}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errors.username) setErrors((x) => ({ ...x, username: undefined }));
                }}
                placeholder="hypatia"
                autoComplete="username"
                spellCheck={false}
                aria-invalid={!!errors.username}
                aria-describedby={errors.username ? `${id}-name-error` : undefined}
              />
            </div>
            {errors.username && (
              <span id={`${id}-name-error`} className={styles.fieldError} role="alert">
                {errors.username}
              </span>
            )}
          </div>

          <div className={styles.field} data-invalid={errors.bio || left < 0 ? "" : undefined}>
            <div className={styles.labelRow}>
              <label htmlFor={`${id}-bio`} className={styles.label}>
                Bio <span className={styles.optional}>optional</span>
              </label>
              <span
                className={styles.counter}
                data-near={left <= 40 && left >= 0 ? "" : undefined}
                data-over={left < 0 ? "" : undefined}
                aria-live="polite"
              >
                {left < 0 ? `${-left} over` : `${left} left`}
              </span>
            </div>
            <div className={styles.inputWrap}>
              <textarea
                id={`${id}-bio`}
                className={styles.input}
                rows={4}
                value={bio}
                onChange={(e) => {
                  setBio(e.target.value);
                  if (errors.bio) setErrors((x) => ({ ...x, bio: undefined }));
                }}
                placeholder="What you read, where you read it, the book you'd save from a fire."
                aria-invalid={!!errors.bio || left < 0}
                aria-describedby={errors.bio ? `${id}-bio-error` : undefined}
              />
            </div>
            {errors.bio && (
              <span id={`${id}-bio-error`} className={styles.fieldError} role="alert">
                {errors.bio}
              </span>
            )}
          </div>

          {errors.form && (
            <p className={styles.alert} role="alert">
              {errors.form}
            </p>
          )}

          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={close} disabled={busy}>
              {setup ? "Later" : "Cancel"}
            </button>
            <button
              type="submit"
              className={styles.primary}
              disabled={busy}
              data-state={phase === "saved" ? "done" : phase === "saving" ? "busy" : undefined}
            >
              <span>{label}</span>
              <span className={styles.primaryIcon} aria-hidden>
                {phase === "saved" ? (
                  <Check />
                ) : phase === "saving" ? (
                  <span className={styles.dots}>
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  <ArrowRight />
                )}
              </span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
