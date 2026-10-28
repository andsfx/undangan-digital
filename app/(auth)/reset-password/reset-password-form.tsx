"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset } from "@/lib/auth/actions";
import type { AuthFormState } from "@/lib/auth/form-state";
import { Field, FormMessage, SubmitButton } from "../form-ui";

const initialState: AuthFormState = {};

export function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordReset, initialState);

  return (
    <form action={formAction} className="space-y-4">
      {state.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      {state.message ? <FormMessage tone="success">{state.message}</FormMessage> : null}
      <Field id="email" label="Email" type="email" autoComplete="email" />
      <SubmitButton pending={pending}>Kirim tautan reset</SubmitButton>
      <p className="text-sm text-neutral-600">
        <Link href="/login" className="underline underline-offset-4 hover:text-neutral-900">
          Kembali ke halaman masuk
        </Link>
      </p>
    </form>
  );
}
