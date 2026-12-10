"use client";

/**
 * Loads a book (or an edition) and shows the book page, with a skeleton while
 * it loads and a proper page when it isn't in the catalogue.
 */
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, RotateCw } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { BookPageData, fetchBookPage, NotFoundError } from "@/lib/bookPage";
import { BookPage } from "./BookPage";
import styles from "./BookRoute.module.css";

type State = { status: "loading" } | { status: "ready"; book: BookPageData } | { status: "missing" } | { status: "error" };

export function BookRoute({ kind, id }: { kind: "book" | "edition"; id: string }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    fetchBookPage(kind, id, controller.signal)
      .then((book) => setState({ status: "ready", book }))
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setState({ status: err instanceof NotFoundError ? "missing" : "error" });
      });
    return () => controller.abort();
  }, [kind, id, attempt]);

  if (state.status === "ready") return <BookPage book={state.book} />;

  return (
    <div className={styles.page}>
      <SiteHeader />
      <main id="content">
        {state.status === "loading" ? (
          <Skeleton />
        ) : (
          <section className={styles.lost}>
            <Image src="/landing/library-engraving.jpg" alt="" aria-hidden fill sizes="100vw" className={styles.lostArt} />
            <div className={styles.lostText}>
              <p className={styles.kicker}>{state.status === "missing" ? "Lost to the fire, it seems" : "A draught in the stacks"}</p>
              <h1 className={styles.lostTitle}>
                {state.status === "missing"
                  ? `This ${kind === "book" ? "book" : "edition"} isn't in our catalogue`
                  : "We couldn't fetch this book"}
              </h1>
              <p className={styles.lostBody}>
                {state.status === "missing"
                  ? "The link may be old, or the volume never reached Alexandria. Try searching for it by title or author."
                  : "Something went wrong on our side. Give it another try in a moment."}
              </p>
              {state.status === "missing" ? (
                <Link href="/discovery" className={styles.button}>
                  <span>Browse the shelves</span>
                  <ArrowRight aria-hidden />
                </Link>
              ) : (
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => {
                    setState({ status: "loading" });
                    setAttempt((n) => n + 1);
                  }}
                >
                  <RotateCw aria-hidden />
                  <span>Try again</span>
                </button>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function Skeleton() {
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label="Loading the book">
      <div className={styles.skBand} />
      <div className={styles.skHero}>
        <span className={`${styles.sk} ${styles.skCover}`} />
        <div className={styles.skOnBand}>
          <span className={styles.skDark} style={{ width: 200, height: 18 }} />
          <span className={styles.skDark} style={{ width: "70%", height: 64 }} />
          <span className={styles.skDark} style={{ width: 220, height: 22 }} />
        </div>
        <div className={styles.skRest}>
          <span className={styles.sk} style={{ width: "55%", height: 16 }} />
          <span className={styles.sk} style={{ width: "min(520px, 100%)", height: 54, borderRadius: 12 }} />
          <span className={styles.sk} style={{ width: "min(400px, 100%)", height: 46, borderRadius: 12 }} />
          <span className={styles.sk} style={{ width: 180, height: 24, marginTop: 14 }} />
          <span className={styles.sk} style={{ width: "100%", height: 13 }} />
          <span className={styles.sk} style={{ width: "96%", height: 13 }} />
          <span className={styles.sk} style={{ width: "88%", height: 13 }} />
          <span className={styles.sk} style={{ width: "60%", height: 13 }} />
        </div>
      </div>
    </div>
  );
}

export default BookRoute;
