"use client";

import { useEffect, useState } from "react";
import { ReadingStreak } from "@/components/profile/ReadingStreak";
import { YearInBooks } from "@/components/stats/YearInBooks";
import { Stage } from "@/components/ui/Stage";
import { SAMPLE_STREAK } from "@/lib/profile";
import { YEAR } from "./sample";
import { Head } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Stats.module.css";

export function Stats() {
  // the streak counts back from today, so it's drawn in the browser
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <section id="stats" className={styles.stats} aria-labelledby="stats-h">
      <div className={shared.wrap}>
        <Head id="stats-h" title="Your year, in a pile">
          Every book you finish lands on its month. Thick ones look thick, and the colours give away what you&rsquo;ve been into.
        </Head>
        <div className={styles.panels}>
          <Stage className={styles.year} amount={0.3}>
            <YearInBooks books={YEAR} />
          </Stage>
          <Stage className={styles.streak} amount={0.3}>
            <h3>Keep the lantern lit</h3>
            <div className={styles.lantern}>{ready && <ReadingStreak streak={SAMPLE_STREAK} isYou name="You" />}</div>
          </Stage>
        </div>
      </div>
    </section>
  );
}
