"use client";

import { useActionState } from "react";
import { updatePassword } from "@/lib/auth/actions";
import type { AuthFormState } from "@/lib/auth/form-state";
import { Field, FormMessage, SubmitButton } from "../form-ui";

const initialState: AuthFormState = {};

export function UpdatePasswordForm() {
  const [state, formAction, pending] = useActionState(updatePassword, initialState);

  return (
    <form action={formAction} className="space-y-4">
      {state.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      <Field
        id="password"
        label="Password baru"
        type="password"
        autoComplete="new-password"
      />
      <Field
        id="confirm"
        label="Ulangi password baru"
        type="password"
        autoComplete="new-password"
      />
      <p className="text-xs text-[var(--bp-muted)]">Minimal 8 karakter, maksimal 72.</p>
      <SubmitButton pending={pending}>Simpan password baru</SubmitButton>
    </form>
  );
}
