"use client";

/**
 * Session state for the whole app, backed by django-allauth's headless API
 * (https://docs.allauth.org/en/latest/headless/openapi-specification/).
 *
 *   const { user, isLoaded, isAuthenticated, login, logout } = useSession();
 *
 * There are no tokens to store: login sets Django's session cookie, and every
 * `apiFetch` call sends it automatically.
 *
 * That cookie is shared by every tab on the site, so signing in or out in one
 * tab changes who the others are too. Each tab re-checks the session when it
 * comes back into view, and tabs tell each other when someone signs in or out
 * (a BroadcastChannel). If the account behind a tab has changed, the tab
 * reloads, so it never shows one reader's page while acting as another.
 */

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { apiFetch } from "./api";

const AUTH = "/_allauth/browser/v1/auth";

export interface SessionUser {
  id: number;
  email: string;
  username: string;
  display: string;
  has_usable_password: boolean;
}

export interface AuthError {
  message: string;
  code?: string;
  param?: string;
}

/** Outcome of a login/sign-up/verification call. */
export type AuthResult =
  | { ok: true; signedIn?: boolean }
  | { ok: false; pendingEmailVerification: true; errors?: undefined }
  | { ok: false; pendingEmailVerification?: false; errors: AuthError[] };

interface AllauthResponse {
  status: number;
  data?: {
    user?: SessionUser;
    flows?: { id: string; is_pending?: boolean }[];
  };
  meta?: { is_authenticated?: boolean };
  errors?: AuthError[];
}

interface SessionContextValue {
  user: SessionUser | null;
  /** False until the first session check has finished. */
  isLoaded: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AuthResult>;
  signup: (email: string, password: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  verifyEmail: (key: string) => Promise<AuthResult>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  resetPassword: (key: string, password: string) => Promise<AuthResult>;
  /** Re-reads the session from the server. */
  refresh: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

async function call(
  path: string,
  method: string,
  body?: unknown
): Promise<AllauthResponse> {
  const response = await apiFetch(`${AUTH}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  try {
    return (await response.json()) as AllauthResponse;
  } catch {
    return {
      status: response.status,
      errors: [{ message: "Unexpected response from the server." }],
    };
  }
}

function toResult(res: AllauthResponse): AuthResult {
  if (res.status === 200) return { ok: true };
  const pendingVerify = res.data?.flows?.some(
    (f) => f.id === "verify_email" && f.is_pending
  );
  if (pendingVerify) return { ok: false, pendingEmailVerification: true };
  return {
    ok: false,
    errors: res.errors?.length
      ? res.errors
      : [{ message: "Something went wrong. Please try again." }],
  };
}

/** Tabs tell each other here when someone signs in or out */
const SESSION_CHANNEL = "ax-session";
/** Coming back to a tab re-checks the session, at most this often */
const RECHECK_AFTER_MS = 2000;

function announce() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(SESSION_CHANNEL);
  channel.postMessage("changed");
  channel.close();
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  /** who this tab is showing pages for, once known (null: signed out) */
  const shownFor = useRef<number | null | undefined>(undefined);

  const apply = useCallback((res: AllauthResponse) => {
    const next = res.meta?.is_authenticated ? res.data?.user ?? null : null;
    shownFor.current = next?.id ?? null;
    setUser(next);
  }, []);

  // Another tab (or this one, long ago) changed who's signed in: if this tab
  // was showing someone else's pages, start it over as whoever it is now.
  useEffect(() => {
    let lastCheck = 0;
    const recheck = async (force = false) => {
      if (shownFor.current === undefined) return;
      if (!force && Date.now() - lastCheck < RECHECK_AFTER_MS) return;
      lastCheck = Date.now();
      try {
        const res = await call("/session", "GET");
        const now = res.meta?.is_authenticated ? res.data?.user?.id ?? null : null;
        if (now !== shownFor.current) window.location.reload();
      } catch {
        /* offline: check again next time */
      }
    };
    const onVisible = () => document.visibilityState === "visible" && recheck();
    const onFocus = () => recheck();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(SESSION_CHANNEL);
    if (channel) channel.onmessage = () => recheck(true);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      channel?.close();
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      apply(await call("/session", "GET"));
    } catch {
      shownFor.current = null;
      setUser(null);
    } finally {
      setIsLoaded(true);
    }
  }, [apply]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const run = useCallback(
    async (path: string, body: unknown) => {
      try {
        const res = await call(path, "POST", body);
        const before = shownFor.current;
        apply(res);
        if (shownFor.current !== before) announce();
        return toResult(res);
      } catch {
        return {
          ok: false as const,
          errors: [{ message: "Could not reach the server." }],
        };
      }
    },
    [apply]
  );

  const value = useMemo<SessionContextValue>(
    () => ({
      user,
      isLoaded,
      isAuthenticated: !!user,
      login: (email, password) => run("/login", { email, password }),
      signup: (email, password) => run("/signup", { email, password }),
      // The email is verified either way. allauth only signs the reader in when
      // the link is opened in the browser session that signed up; otherwise it
      // answers 401 with no errors, and they sign in themselves.
      verifyEmail: async (key) => {
        try {
          const res = await call("/email/verify", "POST", { key });
          apply(res);
          if (res.status === 401 && !res.errors?.length) return { ok: true, signedIn: false };
          const result = toResult(res);
          return result.ok ? { ok: true, signedIn: true } : result;
        } catch {
          return { ok: false, errors: [{ message: "Could not reach the server." }] };
        }
      },
      requestPasswordReset: (email) => run("/password/request", { email }),
      // A successful reset ends the session (allauth answers 401), so treat
      // "no errors" as success here.
      resetPassword: async (key, password) => {
        try {
          const res = await call("/password/reset", "POST", { key, password });
          apply(res);
          if (res.status === 401 && !res.errors?.length) return { ok: true };
          return toResult(res);
        } catch {
          return { ok: false, errors: [{ message: "Could not reach the server." }] };
        }
      },
      logout: async () => {
        try {
          await call("/session", "DELETE");
        } finally {
          shownFor.current = null;
          setUser(null);
          announce();
        }
      },
      refresh,
    }),
    [user, isLoaded, run, refresh, apply]
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
  return ctx;
}
