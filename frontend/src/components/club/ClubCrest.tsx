/** A club's picture worn as a crest: a rounded seal with a brass rim, or its monogram when it has no picture */
import { clubImage, monogram } from "@/lib/clubs";
import styles from "./ClubCrest.module.css";

export function ClubCrest({
  club,
  size = 44,
  className,
}: {
  club: { name: string; club_image?: string | null };
  size?: number;
  className?: string;
}) {
  const src = clubImage(club);
  return (
    <span
      className={[styles.crest, className].filter(Boolean).join(" ")}
      style={{ "--size": `${size}px` } as React.CSSProperties}
      aria-hidden
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" />
      ) : (
        <span className={styles.monogram}>{monogram(club.name)}</span>
      )}
    </span>
  );
}
