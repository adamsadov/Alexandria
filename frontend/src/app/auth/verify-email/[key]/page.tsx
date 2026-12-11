"use client";

import { useRouter } from "next/navigation";
import { use, useEffect, useRef, useState } from "react";
import { AuthCard, authStyles as s, CardLink } from "@/components/auth/AuthCard";
import { useSession } from "@/lib/session";

export default function VerifyEmailPage({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const key = decodeURIComponent(use(params).key);
  const { verifyEmail } = useSession();
  const router = useRouter();
  const [state, setState] = useState<"verifying" | "done" | "verified" | "failed">("verifying");
  const [message, setMessage] = useState("");
  const started = useRef(false);

  useEffect(() => {
    // Keys are single-use; don't submit twice under React strict mode.
    if (started.current) return;
    started.current = true;
    verifyEmail(key).then((result) => {
      if (result.ok && result.signedIn) {
        setState("done");
        // New accounts go to their profile to pick a username.
        setTimeout(() => router.replace("/profile"), 1600);
      } else if (result.ok) {
        // Verified, but opened outside the browser that signed up
        setState("verified");
      } else {
        setState("failed");
        setMessage(result.errors?.[0]?.message ?? "This link is invalid or has expired.");
      }
    });
  }, [key, verifyEmail, router]);

  if (state === "verifying") {
    return (
      <AuthCard title="Verifying your email…">
        <p className={s.notice}>Checking your link with the librarian.</p>
      </AuthCard>
    );
  }
  if (state === "done") {
    return (
      <AuthCard title="Email verified" stamp="VERIFIED">
        <p className={s.notice}>You&apos;re all set. Taking you to your profile…</p>
      </AuthCard>
    );
  }
  if (state === "verified") {
    return (
      <AuthCard
        title="Email verified"
        stamp="VERIFIED"
        footer={<CardLink href="/auth/sign-in">Sign in to your new account</CardLink>}
      >
        <p className={s.notice}>Your reader&apos;s card is ready. Sign in to start using it.</p>
      </AuthCard>
    );
  }
  return (
    <AuthCard
      title="Couldn't verify email"
      footer={<CardLink href="/auth/sign-in">Go to sign in</CardLink>}
    >
      <div className={s.alert} role="alert">
        {message}
      </div>
    </AuthCard>
  );
}
