"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signIn } from "@/lib/auth/actions";
import type { AuthFormState } from "@/lib/auth/form-state";
import { AuthForm, Field, SubmitButton } from "../form-ui";

const initialState: AuthFormState = {};

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(signIn, initialState);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <AuthForm action={formAction} state={state} pending={pending}>
      <input type="hidden" name="next" value={next} />
      <Field id="email" label="Email" type="email" autoComplete="email"
        value={email} onChange={(event) => setEmail(event.target.value)} readOnly={pending} />
      <Field id="password" label="Password" type="password" autoComplete="current-password"
        value={password} onChange={(event) => setPassword(event.target.value)} readOnly={pending} />
      <SubmitButton pending={pending}>Masuk</SubmitButton>
      <p className="flex flex-wrap justify-between gap-x-4 text-sm text-[var(--bp-muted)]">
        <Link href="/reset-password" className="auth-link">
          Lupa password?
        </Link>
        <Link href={`/register?next=${encodeURIComponent(next)}`} className="auth-link">
          Buat akun
        </Link>
      </p>
    </AuthForm>
  );
}
