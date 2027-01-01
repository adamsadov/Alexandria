import Image from "next/image";
import Link from "next/link";
import { Rise } from "@/components/ui/Stage";
import { JoinButton } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Close.module.css";

export function Close() {
  return (
    <footer className={styles.close}>
      <Image src="/banners/stars.jpg" alt="" fill sizes="100vw" className={styles.art} />
      <div className={shared.wrap}>
        <Rise>
          <div className={styles.call}>
            <h2 className={styles.title}>Put your first book on a shelf</h2>
            <p>The first Library of Alexandria tried to collect every book in the world. You can start with one.</p>
            <JoinButton onDeep />
          </div>
        </Rise>
        <div className={styles.foot}>
          <p>&copy; 2026 Alexandria</p>
          <nav aria-label="Footer">
            <Link href="/discovery">Discover</Link>
            <Link href="/auth/sign-in">Sign in</Link>
          </nav>
          <p>Engravings and paintings from Wikimedia Commons, public domain and CC0. Covers from Open Library.</p>
        </div>
      </div>
    </footer>
  );
}
