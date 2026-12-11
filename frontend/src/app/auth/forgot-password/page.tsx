"use client";

import { FormEvent, useState } from "react";
import {
  AuthCard,
  authStyles as s,
  CardLink,
  Field,
  FormErrors,
  SubmitButton,
} from "@/components/auth/AuthCard";
import { useAuthDraft } from "@/components/auth/AuthStage";
import { AuthError, useSession } from "@/lib/session";

export default function ForgotPasswordPage() {
  const { requestPasswordReset } = useSession();
  const { email, setEmail } = useAuthDraft();
  const [errors, setErrors] = useState<AuthError[]>([]);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [shake, setShake] = useState(0);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrors([]);
    const result = await requestPasswordReset(email);
    setSubmitting(false);
    if (result.ok) setSent(true);
    else if (result.errors) {
      setErrors(result.errors);
      setShake((n) => n + 1);
    }
  }

  return (
    <AuthCard
      title="Reset your password"
      subtitle={sent ? undefined : "Enter your email and we'll send you a link to choose a new one."}
      stamp={sent ? "SENT" : undefined}
      shake={shake}
      footer={<CardLink href="/auth/sign-in">Back to sign in</CardLink>}
    >
      {sent ? (
        <p className={s.notice}>
          If an account exists for <strong>{email}</strong>, a reset link is on its way.
        </p>
      ) : (
        <form className={s.form} onSubmit={onSubmit} noValidate>
          <FormErrors errors={errors} />
          <Field label="Email" name="email" type="email" value={email} onChange={setEmail}
            errors={errors} autoComplete="email" autoFocus />
          <SubmitButton busy={submitting} busyLabel="Sending">
            Send reset link
          </SubmitButton>
        </form>
      )}
    </AuthCard>
  );
}
