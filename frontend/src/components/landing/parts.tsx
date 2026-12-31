"use client";

/** Small pieces every section of the landing page uses */
import Link from "next/link";
import type { ReactNode } from "react";
import { Rise } from "@/components/ui/Stage";
import { useSession } from "@/lib/session";
import styles from "./Landing.module.css";

export function Head({ id, title, children, centre = false }: { id: string; title: string; children?: ReactNode; centre?: boolean }) {
  return (
    <Rise>
      <div className={styles.head} data-centre={centre || undefined}>
        <h2 id={id} className={styles.h2}>
          {title}
        </h2>
        {children && <p className={styles.lede}>{children}</p>}
      </div>
    </Rise>
  );
}

/** "Create an account", or the way back to your shelves when you're signed in */
export function JoinButton({ onDeep = false }: { onDeep?: boolean }) {
  const { user } = useSession();
  return (
    <Link href={user ? "/shelves" : "/auth/sign-up"} className={styles.button} data-deep={onDeep || undefined}>
      {user ? "Open your shelves" : "Create an account"}
    </Link>
  );
}
