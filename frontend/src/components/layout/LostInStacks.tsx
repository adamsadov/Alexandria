"use client";

/**
 * A full-height "we couldn't find it" panel on the green band with the library
 * engraving: for a book, author or edition that isn't in the catalogue, or a
 * page that failed to load. Give it either a link (href) or a button (onAction).
 */
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, RotateCw } from "lucide-react";
import styles from "./LostInStacks.module.css";

type Props = {
  kicker: string;
  title: string;
  body: string;
  action: { label: string; href: string } | { label: string; onAction: () => void };
};

export function LostInStacks({ kicker, title, body, action }: Props) {
  return (
    <section className={styles.lost}>
      <Image src="/landing/library-engraving.jpg" alt="" aria-hidden fill sizes="100vw" className={styles.art} />
      <div className={styles.text}>
        <p className={styles.kicker}>{kicker}</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.body}>{body}</p>
        {"href" in action ? (
          <Link href={action.href} className={styles.button}>
            <span>{action.label}</span>
            <ArrowRight aria-hidden />
          </Link>
        ) : (
          <button type="button" className={styles.button} onClick={action.onAction}>
            <RotateCw aria-hidden />
            <span>{action.label}</span>
          </button>
        )}
      </div>
    </section>
  );
}

export default LostInStacks;
