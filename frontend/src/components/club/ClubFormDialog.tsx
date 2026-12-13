"use client";

/**
 * Start a club. A native <dialog> in the same frame as the shelf dialogs:
 *
 *   [crest]  Name ______________                 (the crest is the picture:
 *            Description ________                 click to choose one)
 *   The first book   [search the catalogue…]
 *   [public/private padlock switch]
 *                                   [Cancel] [Start the club →]
 *
 * Saving makes the club (you become its first admin), uploads the picture,
 * then opens the club's page.
 */
import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ImagePlus, X } from "lucide-react";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { BookSearch } from "@/components/search/BookSearch";
import { PrivacySwitch } from "@/components/shelves/ShelfFormDialog";
import type { BookResult } from "@/lib/search";
import { createClub, monogram } from "@/lib/clubs";
import form from "@/components/shelves/ShelfFormDialog.module.css";
import styles from "./ClubFormDialog.module.css";

const NAME_MAX = 100;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
export const IMAGE_MAX = 5 * 1024 * 1024;

export const CLUB_PRIVACY = {
  label: "Make this club invite-only",
  public: "Open club",
  private: "Invite-only club",
  publicHint: "Anyone can find it and join.",
  privateHint: "Hidden from the list. Members bring members.",
};

type Phase = "idle" | "saving" | "saved";

export function ClubFormDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const id = useId();
  const router = useRouter();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [book, setBook] = useState<BookResult | null>(null);
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const fileInput = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [shake, setShake] = useState(0);
  const busy = phase !== "idle";

  const { close, dialogProps } = useModalDialog({
    open,
    canClose: !busy,
    focus: "input:not([type=file])",
    onOpen: () => {
      setName("");
      setDesc("");
      setIsPrivate(false);
      setBook(null);
      setImage(null);
      setPreview(null);
      setNameError(null);
      setError(null);
      setPhase("idle");
    },
  });

  // Let go of the preview's object URL when it changes or the dialog goes
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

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

  function pickImage(file: File | undefined) {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      setError("That picture needs to be a JPEG, PNG, GIF or WebP.");
      return;
    }
    if (file.size > IMAGE_MAX) {
      setError("That picture is over 5 MB. Try a smaller one.");
      return;
    }
    setError(null);
    setImage(file);
    setPreview(URL.createObjectURL(file));
  }

  function clearImage() {
    setImage(null);
    setPreview(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Give the club a name.");
      setShake((n) => n + 1);
      return;
    }
    setPhase("saving");
    setError(null);
    try {
      const club = await createClub(
        { name: trimmed, club_desc: desc.trim(), is_private: isPrivate, book: book?.id ?? null },
        image
      );
      setPhase("saved");
      window.setTimeout(() => router.push(`/club/${club.id}${club.imageFailed ? "?image=failed" : ""}`), 420);
    } catch (err) {
      setPhase("idle");
      setError(err instanceof Error ? err.message : "Couldn't start the club. Try again.");
      setShake((n) => n + 1);
    }
  }

  const label = { idle: "Start the club", saving: "Starting it", saved: "Started" }[phase];

  return (
    <dialog
      {...dialogProps}
      className={`${form.dialog} ${styles.dialog}`}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
    >
      <div className={form.panel} ref={panel}>
        <header className={form.head}>
          <h2 id={`${id}-title`} className={form.title}>
            A new book club
          </h2>
          <button type="button" className={form.close} onClick={close} aria-label="Close" disabled={busy}>
            <X aria-hidden />
          </button>
        </header>

        <form className={form.form} onSubmit={onSubmit} noValidate>
          <div className={styles.identity}>
            <div className={styles.crestPick}>
              <button
                type="button"
                className={styles.crest}
                onClick={() => fileInput.current?.click()}
                aria-label={image ? "Choose a different picture" : "Choose a picture for the club"}
                disabled={busy}
              >
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview} alt="" />
                ) : (
                  <span className={styles.monogram} aria-hidden>
                    {name.trim() ? monogram(name) : <ImagePlus />}
                  </span>
                )}
                <span className={styles.crestHint} aria-hidden>
                  {image ? "Change" : "Picture"}
                </span>
              </button>
              {image && (
                <button type="button" className={styles.crestClear} onClick={clearImage} disabled={busy}>
                  Remove
                </button>
              )}
              <input
                ref={fileInput}
                type="file"
                accept={IMAGE_TYPES.join(",")}
                className={styles.file}
                tabIndex={-1}
                aria-hidden
                onChange={(e) => pickImage(e.target.files?.[0])}
              />
            </div>

            <div className={styles.identityFields}>
              <div className={form.field} data-invalid={nameError ? "" : undefined}>
                <label htmlFor={`${id}-name`} className={form.label}>
                  Name
                </label>
                <div className={form.inputWrap}>
                  <input
                    id={`${id}-name`}
                    className={form.input}
                    value={name}
                    maxLength={NAME_MAX}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (nameError) setNameError(null);
                    }}
                    placeholder="The Midnight Readers"
                    autoComplete="off"
                    aria-invalid={!!nameError}
                    aria-describedby={nameError ? `${id}-name-error` : undefined}
                  />
                </div>
                {nameError && (
                  <span id={`${id}-name-error`} className={form.fieldError}>
                    {nameError}
                  </span>
                )}
              </div>
              <div className={form.field}>
                <label htmlFor={`${id}-desc`} className={form.label}>
                  What it&apos;s about <span className={form.optional}>optional</span>
                </label>
                <div className={form.inputWrap}>
                  <textarea
                    id={`${id}-desc`}
                    className={form.input}
                    value={desc}
                    rows={2}
                    onChange={(e) => setDesc(e.target.value)}
                    placeholder="Slow reads, long talks, strong tea"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className={form.field}>
            <BookSearch
              mode="pick"
              label="The first book"
              showLabel
              placeholder="Search the catalogue, or choose one later"
              selected={book}
              onSelect={setBook}
              onClear={() => setBook(null)}
              disabled={busy}
              limit={5}
            />
          </div>

          <PrivacySwitch value={isPrivate} onChange={setIsPrivate} copy={CLUB_PRIVACY} />

          {error && (
            <p className={form.alert} role="alert">
              {error}
            </p>
          )}

          <div className={form.actions}>
            <button type="button" className={form.secondary} onClick={close} disabled={busy}>
              Cancel
            </button>
            <button
              type="submit"
              className={form.primary}
              disabled={busy}
              data-state={phase === "saved" ? "done" : phase === "saving" ? "busy" : undefined}
            >
              <span>{label}</span>
              <span className={form.primaryIcon} aria-hidden>
                {phase === "saved" ? (
                  <Check />
                ) : phase === "saving" ? (
                  <span className={form.dots}>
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
