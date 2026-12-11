"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import {
  AuthCard,
  authStyles as s,
  Field,
  FormErrors,
  STAMP_HOLD_MS,
  SubmitButton,
} from "@/components/auth/AuthCard";
import { useAuthDraft } from "@/components/auth/AuthStage";
import { AuthError, useSession } from "@/lib/session";

type Phase = "idle" | "submitting" | "admitted";

export default function SignUpPage() {
  const router = useRouter();
  const { signup, isAuthenticated, isLoaded } = useSession();
  const { email, setEmail } = useAuthDraft();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<AuthError[]>([]);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [shake, setShake] = useState(0);

  useEffect(() => {
    if (phase === "idle" && isLoaded && isAuthenticated) router.replace("/discovery");
  }, [phase, isLoaded, isAuthenticated, router]);

  function fail(list: AuthError[]) {
    setErrors(list);
    setShake((n) => n + 1);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      fail([{ message: "The two passwords don't match.", param: "confirm" }]);
      return;
    }
    setPhase("submitting");
    setErrors([]);
    const result = await signup(email, password);
    if (result.ok) {
      // Email verification is turned off: the user is already signed in.
      setPhase("admitted");
      setTimeout(() => router.replace("/profile"), STAMP_HOLD_MS);
      return;
    }
    setPhase("idle");
    if (result.pendingEmailVerification) setSentTo(email);
    else fail(result.errors);
  }

  if (sentTo) {
    return (
      <AuthCard title="Check your email" stamp="SENT">
        <p className={s.notice}>
          We sent a verification link to <strong>{sentTo}</strong>. Open it to finish
          making your reader&apos;s card.
        </p>
        {process.env.NODE_ENV !== "production" && (
          <p className={s.hint}>
            Local development: the email is printed in the Django server&apos;s terminal.
          </p>
        )}
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Join the library"
      subtitle="Track your reading, join book clubs, and share reviews."
      stamp={phase === "admitted" ? "ADMITTED" : undefined}
      shake={shake}
    >
      <form className={s.form} onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <Field label="Email" name="email" type="email" value={email} onChange={setEmail}
          errors={errors} autoComplete="email" autoFocus={!email} />
        <Field label="Password" name="password" type="password" value={password}
          onChange={setPassword} errors={errors} autoComplete="new-password" autoFocus={!!email} />
        <Field label="Confirm password" name="confirm" type="password" value={confirm}
          onChange={setConfirm} errors={errors} autoComplete="new-password" />
        <SubmitButton busy={phase === "submitting"} done={phase === "admitted"} busyLabel="Making your card">
          {phase === "admitted" ? "Welcome to Alexandria" : "Create account"}
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
