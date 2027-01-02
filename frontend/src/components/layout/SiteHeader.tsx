"use client";

/**
 * The site header, on the landing page too: the "A" tile
 * and name, plain words with a line that draws under them on hover, one
 * filled button, and a sheet menu on tablets and phones. It also carries the theme toggle
 * and, when you're signed in, the notification bell (NotificationBell.tsx).
 *
 * Used on Discover for now; other pages move to it as they're rebuilt (they
 * still use components/layout/Header.tsx).
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { useSession } from "@/lib/session";
import { NotificationBell } from "./NotificationBell";
import styles from "./SiteHeader.module.css";

const LINKS = [
  { href: "/discovery", label: "Discover" },
  { href: "/shelves", label: "Shelves" },
  { href: "/club", label: "Clubs" },
  { href: "/journals", label: "Journals" },
];

/** `links`: the landing page puts its own sections here. `themed` false: no light/dark switch */
export function SiteHeader({ links = LINKS, themed = true }: { links?: { href: string; label: string }[]; themed?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useSession();
  const [open, setOpen] = useState(false);
  const sheetId = useId();

  // The sheet: lock the page behind it, close on Escape and on navigation.
  useEffect(() => {
    document.body.classList.toggle(styles.locked, open);
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove(styles.locked);
    };
  }, [open]);

  useEffect(() => setOpen(false), [pathname]);

  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const signOut = async () => {
    await logout();
    router.push("/");
  };

  return (
    <header className={styles.nav} data-open={open || undefined}>
      <div className={styles.bar}>
        <a className={styles.skip} href="#content">
          Skip to content
        </a>
        <Link className={styles.logo} href="/">
          <span className={styles.mark} aria-hidden>
            A
          </span>
          Alexandria
        </Link>

        <nav className={styles.links} id={sheetId} aria-label="Main">
          {links.map((link) => (
            <div key={link.href} className={styles.item}>
              <Link
                className={styles.link}
                href={link.href}
                onClick={() => setOpen(false)}
                aria-current={isCurrent(link.href) ? "page" : undefined}
              >
                {link.label}
              </Link>
            </div>
          ))}
        </nav>

        <div className={styles.actions}>
          {themed && <ThemeToggle className={styles.theme} />}
          {user ? (
            <>
              <NotificationBell userId={user.id} />
              <Link className={styles.link} href={`/profile/${user.id}`}>
                My profile
              </Link>
              <button type="button" className={styles.button} onClick={signOut}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link className={styles.link} href="/auth/sign-in">
                Sign in
              </Link>
              <Link className={styles.button} href="/auth/sign-up">
                Create an account
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={sheetId}
          aria-label={open ? "Close menu" : "Menu"}
          onClick={() => setOpen((v) => !v)}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
            {open ? (
              <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            ) : (
              <path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>
    </header>
  );
}

export default SiteHeader;
