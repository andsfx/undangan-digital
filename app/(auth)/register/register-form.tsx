"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUp } from "@/lib/auth/actions";
import type { AuthFormState } from "@/lib/auth/form-state";
import { Field, FormMessage, SubmitButton } from "../form-ui";

const initialState: AuthFormState = {};

export function RegisterForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(signUp, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {state.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      {state.message ? <FormMessage tone="success">{state.message}</FormMessage> : null}
      <Field id="email" label="Email" type="email" autoComplete="email" />
      <Field
        id="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        minLength={8}
      />
      <p className="text-xs text-[var(--bp-muted)]">Password minimal 8 karakter.</p>
      <SubmitButton pending={pending}>Daftar</SubmitButton>
      <p className="text-sm text-[var(--bp-muted)]">
        Sudah punya akun?{" "}
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="auth-link">
          Masuk
        </Link>
      </p>
    </form>
  );
}
