"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { archiveInvitation, duplicateInvitation, restoreInvitation } from "@/lib/dashboard/actions/invitations";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { FormAlert } from "@/components/dashboard/form-ui";

export function InvitationActions({ invitationId, name, archived }: {
  invitationId: string;
  name: string;
  archived: boolean;
}) {
  const [archiveState, archiveAction, archiving] = useActionState(
    archived ? restoreInvitation : archiveInvitation, INITIAL_ACTION_STATE,
  );
  const [copyState, copyAction, copying] = useActionState(duplicateInvitation, INITIAL_ACTION_STATE);
  const router = useRouter();
  useEffect(() => {
    if (archiveState.ok) router.refresh();
  }, [archiveState, router]);
  const pending = archiving || copying;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <form action={copyAction} aria-label={`Duplikasi undangan ${name}`} aria-busy={copying}>
          <input type="hidden" name="invitationId" value={invitationId} />
          <ConfirmSubmit
            title="Duplikasi undangan?"
            message="Informasi, acara, tema, hadiah, foto, dan musik disalin ke draf baru. Tamu, RSVP, ucapan, statistik, dan anggota tim tidak ikut disalin."
            confirmLabel="Buat salinan draf"
            disabled={pending}
            tone="default"
            className="bp-button bp-button--ghost bp-button--sm disabled:cursor-wait disabled:opacity-60"
          >
            {copying ? "Menyalin undangan…" : "Duplikasi"}
          </ConfirmSubmit>
        </form>
        <form action={archiveAction} aria-label={`${archived ? "Pulihkan" : "Arsipkan"} undangan ${name}`} aria-busy={archiving}>
          <input type="hidden" name="invitationId" value={invitationId} />
          {archived ? (
            <button type="submit" disabled={pending} className="bp-button bp-button--ghost bp-button--sm disabled:cursor-wait disabled:opacity-60">
              {archiving ? "Memulihkan…" : "Pulihkan ke draf"}
            </button>
          ) : (
            <ConfirmSubmit
              title="Arsipkan undangan?"
              message="Tautan publik langsung berhenti bisa dibuka. Semua data tetap tersimpan. Undangan bisa dipulihkan sebagai draf dari daftar ini."
              confirmLabel="Arsipkan undangan"
              disabled={pending}
              className="bp-button bp-button--ghost bp-button--sm disabled:cursor-wait disabled:opacity-60"
            >
              {archiving ? "Mengarsipkan…" : "Arsipkan"}
            </ConfirmSubmit>
          )}
        </form>
      </div>
      <FormAlert state={archiveState} />
      <FormAlert state={copyState} />
    </div>
  );
}
