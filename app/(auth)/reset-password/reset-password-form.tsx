"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { requestPasswordReset } from "@/lib/auth/actions";
import type { AuthFormState } from "@/lib/auth/form-state";
import { AuthForm, Field, SubmitButton } from "../form-ui";

const initialState: AuthFormState = {};

export function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordReset, initialState);
  const [email, setEmail] = useState("");

  return (
    <AuthForm action={formAction} state={state} pending={pending}>
      <Field id="email" label="Email" type="email" autoComplete="email"
        value={email} onChange={(event) => setEmail(event.target.value)} readOnly={pending} />
      <SubmitButton pending={pending}>Kirim tautan reset</SubmitButton>
      <p className="text-sm text-[var(--bp-muted)]">
        <Link href="/login" className="auth-link">
          Kembali ke halaman masuk
        </Link>
      </p>
    </AuthForm>
  );
}
