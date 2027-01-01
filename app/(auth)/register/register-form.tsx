"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signUp } from "@/lib/auth/actions";
import type { AuthFormState } from "@/lib/auth/form-state";
import { AuthForm, Field, SubmitButton } from "../form-ui";

const initialState: AuthFormState = {};

export function RegisterForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(signUp, initialState);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <AuthForm action={formAction} state={state} pending={pending}>
      <input type="hidden" name="next" value={next} />
      <Field id="email" label="Email" type="email" autoComplete="email"
        value={email} onChange={(event) => setEmail(event.target.value)} readOnly={pending} />
      <Field
        id="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={72}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        readOnly={pending}
        hint="Gunakan 8–72 karakter."
      />
      <SubmitButton pending={pending}>Daftar</SubmitButton>
      <p className="text-sm text-[var(--bp-muted)]">
        Sudah punya akun?{" "}
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="auth-link">
          Masuk
        </Link>
      </p>
    </AuthForm>
  );
}
