"use client";

import { useActionState } from "react";
import { FormAlert } from "@/components/dashboard/form-ui";
import { acceptInvite } from "@/lib/dashboard/actions/members";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";

export function AcceptInviteForm({
  token,
  inviterName,
  couple,
}: {
  token: string;
  inviterName: string;
  couple: string;
}) {
  const [state, action, pending] = useActionState(acceptInvite, INITIAL_ACTION_STATE);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <FormAlert state={state} />
      <button type="submit" disabled={pending} className="bp-button w-full sm:w-auto">
        {pending ? "Menerima undangan…" : `Terima akses ke undangan ${couple}`}
      </button>
      <p className="text-xs text-[var(--bp-muted)]">
        Setelah diterima, undangan akan muncul di halaman undangan milik {inviterName} dan Anda
        bisa membukanya dari sana atau dari tautan di halaman ini.
      </p>
    </form>
  );
}
