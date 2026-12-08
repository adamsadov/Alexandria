"use client";

/**
 * The site header, matching the landing page's (public/landing): the "A" tile
 * and name, plain words with a line that draws under them on hover, a Clubs
 * menu that opens after a moment of intent, one filled button, and a sheet
 * menu on tablets and phones. It also carries the theme toggle.
 *
 * Used on Discover for now; other pages move to it as they're rebuilt (they
 * still use components/layout/Header.tsx).
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { useSession } from "@/lib/session";
import styles from "./SiteHeader.module.css";

const LINKS = [
  { href: "/discovery", label: "Discover" },
  { href: "/shelves", label: "Shelves" },
  { href: "/club", label: "Clubs", menu: true },
  { href: "/journals", label: "Journals" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useSession();
  const [open, setOpen] = useState(false);
  const [clubsExpanded, setClubsExpanded] = useState(false);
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
          {LINKS.map((link) => (
            <div
              key={link.href}
              className={styles.item}
              data-expanded={(link.menu && clubsExpanded) || undefined}
            >
              <Link
                className={styles.link}
                href={link.href}
                aria-current={isCurrent(link.href) ? "page" : undefined}
              >
                {link.label}
                {link.menu && (
                  <svg className={styles.chev} viewBox="0 0 12 12" aria-hidden>
                    <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </Link>
              {link.menu && (
                <>
                  <button
                    type="button"
                    className={styles.expand}
                    aria-expanded={clubsExpanded}
                    aria-label={`${clubsExpanded ? "Hide" : "Show"} ${link.label} links`}
                    onClick={() => setClubsExpanded((v) => !v)}
                  >
                    <svg viewBox="0 0 12 12" aria-hidden>
                      <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <div className={styles.menu}>
                    <div className={styles.menuGrid}>
                      <div className={styles.menuCol}>
                        <p className={styles.menuLabel}>Your clubs</p>
                        <Link href="/club">
                          Book clubs<span>Your clubs, schedules and discussions</span>
                        </Link>
                        <Link href="/club">
                          Start a club<span>Read one book together, on one schedule</span>
                        </Link>
                      </div>
                      <div className={styles.menuCol}>
                        <p className={styles.menuLabel}>Readers</p>
                        <Link href="/community">
                          Community<span>Find readers and open clubs</span>
                        </Link>
                      </div>
                      <Link className={styles.menuCard} href="/journals">
                        <span className={styles.menuPanel} aria-hidden>
                          <span className={styles.menuPage}>
                            <b>p. 112</b>Red room scene, read twice.
                          </span>
                        </span>
                        <span className={styles.menuCardTitle}>Reading journals</span>
                        <span className={styles.menuCardText}>One for every book you read</span>
                      </Link>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </nav>

        <div className={styles.actions}>
          <ThemeToggle className={styles.theme} />
          {user ? (
            <>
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
