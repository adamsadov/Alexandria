/**
 * The landing page (/). It shows the app with the app's own pieces: the club
 * calendar, the bookcase, the notebooks and the search box are the real
 * components, filled with the made-up readers in sample.ts.
 *
 *   Hero        the Great Library, with a shelf of real covers in front of it
 *   Catalogue   the search box, and covers drifting past
 *   Editions    one book's many covers, fanned out
 *   Clubs       the schedule and calendar, then a discussion with its spoilers covered
 *   Shelves     a bookcase
 *   Journals    four notebooks, and what's written in the open one
 *   Privacy     a sentence that hides itself, and three things you can lock
 *   Friends     what they're reading
 *   Stats       the year as piles of books, and the lantern
 *   Close       create an account
 */
import { SiteHeader } from "@/components/layout/SiteHeader";
import { Catalogue } from "./Catalogue";
import { Close } from "./Close";
import { Clubs } from "./Clubs";
import { Discussion } from "./Discussion";
import { Editions } from "./Editions";
import { Friends } from "./Friends";
import { Hero } from "./Hero";
import { Journals } from "./Journals";
import { LightOnly } from "./LightOnly";
import { Privacy } from "./Privacy";
import { Shelves } from "./Shelves";
import { Stats } from "./Stats";
import styles from "./Landing.module.css";

const LINKS = [
  { href: "#catalogue", label: "Books" },
  { href: "#clubs", label: "Clubs" },
  { href: "#shelves", label: "Shelves" },
  { href: "#journals", label: "Journals" },
  { href: "#stats", label: "Stats" },
];

export function Landing() {
  return (
    <div className={styles.page}>
      {/* Three bands cross the screen once as the page opens */}
      <div className={styles.sweep} aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <LightOnly />
      <SiteHeader links={LINKS} themed={false} />
      <div id="content">
        <Hero />
        <Catalogue />
        <Editions />
        <Clubs />
        <Discussion />
        <Shelves />
        <Journals />
        <Privacy />
        <Friends />
        <Stats />
        <Close />
      </div>
    </div>
  );
}
