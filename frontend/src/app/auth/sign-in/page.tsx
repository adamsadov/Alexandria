"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import {
  AuthCard,
  authStyles as s,
  Field,
  FormErrors,
  safeNext,
  STAMP_HOLD_MS,
  SubmitButton,
} from "@/components/auth/AuthCard";
import { useAuthDraft } from "@/components/auth/AuthStage";
import { AuthError, useSession } from "@/lib/session";

type Phase = "idle" | "submitting" | "admitted";

function SignInForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const { login, isAuthenticated, isLoaded } = useSession();
  const { email, setEmail } = useAuthDraft();

  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<AuthError[]>([]);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [shake, setShake] = useState(0);

  // Already signed in when the page opened: go straight on. (After signing in
  // here, the stamp gets its moment first; see onSubmit.)
  useEffect(() => {
    if (phase === "idle" && isLoaded && isAuthenticated) router.replace(next);
  }, [phase, isLoaded, isAuthenticated, next, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setPhase("submitting");
    setErrors([]);
    const result = await login(email, password);
    if (result.ok) {
      setPhase("admitted");
      setTimeout(() => router.replace(next), STAMP_HOLD_MS);
      return;
    }
    setPhase("idle");
    if (result.pendingEmailVerification) {
      setNeedsVerification(true);
    } else {
      setErrors(result.errors);
      setShake((n) => n + 1);
    }
  }

  if (needsVerification) {
    return (
      <AuthCard title="Verify your email" stamp="SENT">
        <p className={s.notice}>
          Your email address hasn&apos;t been verified yet. We&apos;ve sent a new link to{" "}
          <strong>{email}</strong>.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to pick up where you left off."
      stamp={phase === "admitted" ? "ADMITTED" : undefined}
      shake={shake}
    >
      <form className={s.form} onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <Field label="Email" name="email" type="email" value={email} onChange={setEmail}
          errors={errors} autoComplete="email" autoFocus={!email} />
        <Field label="Password" name="password" type="password" value={password}
          onChange={setPassword} errors={errors} autoComplete="current-password"
          autoFocus={!!email}
          aside={
            <Link href="/auth/forgot-password" className={s.smallLink}>
              Forgot password?
            </Link>
          } />
        <SubmitButton busy={phase === "submitting"} done={phase === "admitted"} busyLabel="Checking your card">
          {phase === "admitted" ? "Welcome back" : "Sign in"}
        </SubmitButton>
      </form>
    </AuthCard>
  );
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
