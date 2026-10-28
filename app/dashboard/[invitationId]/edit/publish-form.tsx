"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { publishInvitation } from "@/lib/dashboard/actions";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import { FieldError, FormAlert } from "@/components/dashboard/form-ui";

export function PublishForm({
  invitationId,
  status,
}: {
  invitationId: string;
  status: string;
}) {
  const [state, formAction, pending] = useActionState(publishInvitation, INITIAL_ACTION_STATE);
  const router = useRouter();

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state, router]);

  if (status === "active") {
    return (
      <div className="space-y-2">
        <FormAlert state={state} />
        <p className="text-sm text-neutral-600">
          Undangan sudah aktif dan bisa dibuka tamu.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="invitationId" value={invitationId} />
      <FormAlert state={state} />
      <FieldError id="publish" message={state.fieldErrors?.events} />
      <FieldError id="publish-slug" message={state.fieldErrors?.slug} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Mempublikasikan…" : "Publikasikan undangan"}
      </button>
      <p className="text-xs text-neutral-500">
        Publikasi hanya bisa dilakukan pemilik. Minimal satu acara aktif diperlukan.
      </p>
    </form>
  );
}