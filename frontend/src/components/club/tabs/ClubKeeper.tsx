/**
 * Who keeps the club, as a bookplate: the owner's portrait, name and a line
 * about them. The whole plate opens their profile; co-owners are links of
 * their own along the foot.
 *
 *   ╔══════════════════════════════════════╗
 *   ║  ( portrait )   KEPT BY              ║
 *   ║                 ava_reads            ║
 *   ║                 Tea, and long novels ║
 *   ║                 See their profile →  ║
 *   ║ ──────────────────────────────────── ║
 *   ║  With  (B) benji  (D) dov            ║
 *   ╚══════════════════════════════════════╝
 */
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ClubDetail } from "@/lib/clubs";
import { ReaderAvatar } from "../room/Social";
import styles from "./ClubKeeper.module.css";

export function ClubKeeper({ owners, viewerId }: { owners: ClubDetail["owners"]; viewerId: number | null }) {
  const [owner, ...others] = owners;
  if (!owner) return null;
  const you = owner.user === viewerId;
  return (
    <section className={styles.plate} aria-label="Who runs the club">
      <div className={styles.owner}>
        <span className={styles.portrait}>
          <ReaderAvatar name={owner.username} src={owner.profile_pic} size={104} />
        </span>
        <div className={styles.words}>
          <p className={styles.kicker}>Kept by</p>
          <h3 className={styles.name}>
            <Link href={`/profile/${owner.user}`}>{owner.username}</Link>
          </h3>
          <p className={styles.bio}>
            {owner.bio || (you ? "That's you. Your bio would go here." : "Owner of the club")}
          </p>
          <span className={styles.visit} aria-hidden>
            {you ? "Your profile" : "See their profile"}
            <ArrowRight />
          </span>
        </div>
      </div>
      {others.length > 0 && (
        <div className={styles.others}>
          <span id="co-owners">{others.length === 1 ? "Co-owner" : "Co-owners"}</span>
          <ul aria-labelledby="co-owners">
            {others.map((o) => (
              <li key={o.user}>
                <Link href={`/profile/${o.user}`}>
                  <ReaderAvatar name={o.username} src={o.profile_pic} size={28} />
                  <span>{o.username}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
