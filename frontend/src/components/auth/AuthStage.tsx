"use client";

/**
 * The frame every /auth page sits in: the site header, a green panel with the
 * library engraving and a line for the page, and the reader's card on the
 * right. It lives in app/auth/layout.tsx, so it stays mounted while the reader
 * moves between sign in and sign up: the switch slides instead of the whole
 * page reloading, and the email they typed comes with them.
 */
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import styles from "./AuthStage.module.css";

type Scene = { title: string; body: string };

const SCENES: { match: string; scene: Scene }[] = [
  {
    match: "/auth/sign-in",
    scene: {
      title: "The reading room is open",
      body: "Your shelves, your clubs and the book on your nightstand are where you left them.",
    },
  },
  {
    match: "/auth/sign-up",
    scene: {
      title: "Take out a reader's card",
      body: "Keep track of what you read, write in your journal, and argue about endings with your book club.",
    },
  },
  {
    match: "/auth/forgot-password",
    scene: {
      title: "Misplaced your key?",
      body: "It happens to the best scholars. We'll send a new one to your inbox.",
    },
  },
  {
    match: "/auth/reset-password",
    scene: {
      title: "Cut a new key",
      body: "Choose a new password and the doors will open again.",
    },
  },
  {
    match: "/auth/verify-email",
    scene: {
      title: "Sealing your card",
      body: "One moment while the librarian checks your letter.",
    },
  },
];

const FALLBACK: Scene = SCENES[0].scene;

/** What the reader typed, kept while they move between the auth pages. */
type Draft = { email: string; setEmail: (email: string) => void };
const DraftContext = createContext<Draft | null>(null);

export function useAuthDraft(): Draft {
  const draft = useContext(DraftContext);
  if (!draft) throw new Error("useAuthDraft must be used inside AuthStage");
  return draft;
}

export function AuthStage({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [email, setEmail] = useState("");
  const draft = useMemo(() => ({ email, setEmail }), [email]);

  const scene = SCENES.find((s) => pathname.startsWith(s.match))?.scene ?? FALLBACK;
  const mode = pathname.startsWith("/auth/sign-up")
    ? "sign-up"
    : pathname.startsWith("/auth/sign-in")
      ? "sign-in"
      : null;

  return (
    <DraftContext.Provider value={draft}>
      <SiteHeader />
      <div className={styles.stage} id="content">
        <section className={styles.panel} aria-hidden="true">
          <Image
            src="/landing/library-engraving.jpg"
            alt=""
            fill
            priority
            sizes="(max-width: 860px) 100vw, 50vw"
            className={styles.art}
          />
          <div className={styles.panelText} key={scene.title}>
            <p className={styles.panelTitle}>
              {scene.title.split(" ").map((word, i) => (
                <span key={i} className={styles.word} style={{ "--i": i } as React.CSSProperties}>
                  {word}{" "}
                </span>
              ))}
            </p>
            <p className={styles.panelBody}>{scene.body}</p>
          </div>
        </section>

        <div className={styles.desk}>
          <div className={styles.column}>
            {mode && <ModeSwitch mode={mode} />}
            <div className={styles.swap} key={pathname}>
              {children}
            </div>
          </div>
        </div>
      </div>
    </DraftContext.Provider>
  );
}

type Mode = "sign-in" | "sign-up";

function ModeSwitch({ mode }: { mode: Mode }) {
  // Slide the pill on click, not when the next page has loaded
  const [shown, setShown] = useState<Mode>(mode);
  useEffect(() => setShown(mode), [mode]);

  return (
    <nav className={styles.switch} data-mode={shown} aria-label="Sign in or create an account">
      <span className={styles.pill} aria-hidden />
      <Link
        href="/auth/sign-in"
        className={styles.tab}
        aria-current={mode === "sign-in" ? "page" : undefined}
        onClick={() => setShown("sign-in")}
        replace
        scroll={false}
      >
        Sign in
      </Link>
      <Link
        href="/auth/sign-up"
        className={styles.tab}
        aria-current={mode === "sign-up" ? "page" : undefined}
        onClick={() => setShown("sign-up")}
        replace
        scroll={false}
      >
        Create account
      </Link>
    </nav>
  );
}
