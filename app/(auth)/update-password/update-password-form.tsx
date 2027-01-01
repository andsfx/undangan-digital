"use client";

import { useActionState, useState } from "react";
import { updatePassword } from "@/lib/auth/actions";
import type { AuthFormState } from "@/lib/auth/form-state";
import { AuthForm, Field, SubmitButton } from "../form-ui";

const initialState: AuthFormState = {};

export function UpdatePasswordForm() {
  const [state, formAction, pending] = useActionState(updatePassword, initialState);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  return (
    <AuthForm action={formAction} state={state} pending={pending}>
      <Field
        id="password"
        label="Password baru"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={72}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        readOnly={pending}
        hint="Gunakan 8–72 karakter."
      />
      <Field
        id="confirm"
        label="Ulangi password baru"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={72}
        value={confirm}
        onChange={(event) => setConfirm(event.target.value)}
        readOnly={pending}
      />
      <SubmitButton pending={pending}>Simpan password baru</SubmitButton>
    </AuthForm>
  );
}
