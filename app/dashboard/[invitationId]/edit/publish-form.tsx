"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { publishInvitation, unpublishInvitation } from "@/lib/dashboard/actions/invitations";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { FieldError, FormAlert } from "@/components/dashboard/form-ui";

export function PublishForm({
  invitationId,
  status,
}: {
  invitationId: string;
  status: string;
}) {
  const [state, formAction, pending] = useActionState(publishInvitation, INITIAL_ACTION_STATE);
  const [unpublishState, unpublishAction, unpublishPending] = useActionState(
    unpublishInvitation,
    INITIAL_ACTION_STATE,
  );
  const router = useRouter();

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state, router]);

  useEffect(() => {
    if (unpublishState.ok) router.refresh();
  }, [unpublishState, router]);

  if (status === "active") {
    return (
      <div className="space-y-3">
        {unpublishState.ok ? null : <FormAlert state={unpublishState} />}
        <p className="text-sm text-neutral-600">
          Undangan sudah aktif dan bisa dibuka tamu.
        </p>
        <form action={unpublishAction}>
          <input type="hidden" name="invitationId" value={invitationId} />
          <ConfirmSubmit
            title="Kembalikan ke draf?"
            message="Tautan undangan berhenti bisa dibuka sampai dipublikasikan lagi. Slug tetap sama, tetapi bisa diubah setelah kembali ke draf."
            confirmLabel="Kembalikan ke draf"
            disabled={unpublishPending}
            className="rounded-lg border border-amber-300 px-4 py-2 text-sm font-medium text-amber-900 transition hover:bg-amber-50 disabled:opacity-60"
          >
            {unpublishPending ? "Memproses…" : "Kembalikan ke draf"}
          </ConfirmSubmit>
        </form>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="invitationId" value={invitationId} />
      <FormAlert state={state} />
      <FieldError id="publish" message={state.fieldErrors?.events} />
      <FieldError id="publish-slug" message={state.fieldErrors?.slug} />
      <ConfirmSubmit
        title="Publikasikan undangan?"
        message="Setelah aktif, tamu bisa membuka tautan dan slug terkunci sampai undangan dikembalikan ke draf."
        confirmLabel="Publikasikan"
        disabled={pending}
        className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Mempublikasikan…" : "Publikasikan undangan"}
      </ConfirmSubmit>
      <p className="text-xs text-neutral-500">
        Publikasi hanya bisa dilakukan pemilik. Minimal satu acara aktif diperlukan.
      </p>
    </form>
  );
}
