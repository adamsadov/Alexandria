/** The shelves page while it loads: the same band and bookcases, with covers shimmering in place */
import Image from "next/image";
import { Kicker } from "@/components/ui/Kicker";
import page from "./ShelvesPage.module.css";
import styles from "./ShelvesSkeleton.module.css";

const ROWS = [6, 4, 7];

export function ShelvesSkeleton() {
  return (
    <div className={page.page} aria-busy="true" aria-label="Bringing out your shelves">
      <header className={page.band}>
        <Image src="/alexandria-library.jpg" alt="" aria-hidden fill priority sizes="100vw" className={page.bandArt} />
        <div className={page.bandInner}>
          <div>
            <Kicker on="band">The stacks</Kicker>
            <h1 className={page.title}>Your library</h1>
            <span className={`${styles.bar} ${styles.onDark}`} style={{ width: 190, marginTop: 18 }} />
          </div>
        </div>
      </header>
      <div className={page.rooms}>
        {[0, 1].map((room) => (
          <div key={room}>
            <div className={page.roomHead}>
              <div>
                <span className={styles.bar} style={{ width: 220, height: 28 }} />
                <span className={styles.bar} style={{ width: 340, marginTop: 10 }} />
              </div>
            </div>
            <div className={page.case}>
              <div className={page.cornice} />
              <div className={page.shelves}>
                {(room ? ROWS.slice(0, 1) : ROWS).map((n, r) => (
                  <div key={r} className={page.shelf}>
                    <div className={page.shelfInner}>
                      <div className={page.nook}>
                        <div className={page.row} style={{ overflow: "hidden" }}>
                          {Array.from({ length: n }, (_, i) => (
                            <span key={i} className={styles.cover} style={{ animationDelay: `${(r * 3 + i) * 70}ms` }} />
                          ))}
                        </div>
                      </div>
                      <div className={page.plank}>
                        <span className={`${styles.bar} ${styles.plate}`} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className={page.plinth} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
