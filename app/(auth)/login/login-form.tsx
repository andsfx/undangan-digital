"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn } from "@/lib/auth/actions";
import type { AuthFormState } from "@/lib/auth/form-state";
import { Field, FormMessage, SubmitButton } from "../form-ui";

const initialState: AuthFormState = {};

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(signIn, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {state.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      <Field id="email" label="Email" type="email" autoComplete="email" />
      <Field id="password" label="Password" type="password" autoComplete="current-password" />
      <SubmitButton pending={pending}>Masuk</SubmitButton>
      <p className="flex justify-between text-sm text-neutral-600">
        <Link href="/reset-password" className="underline underline-offset-4 hover:text-neutral-900">
          Lupa password?
        </Link>
        <Link href="/register" className="underline underline-offset-4 hover:text-neutral-900">
          Buat akun
        </Link>
      </p>
    </form>
  );
}
