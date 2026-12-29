"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { publishInvitation, unpublishInvitation } from "@/lib/dashboard/actions/invitations";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { FieldError, FormAlert } from "@/components/dashboard/form-ui";
import { CONTACT_EMAIL, contactEmailHref, contactWhatsappHref } from "@/lib/contact";

export function PublishForm({
  invitationId,
  status,
  activated,
}: {
  invitationId: string;
  status: string;
  activated: boolean;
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
        <p className="text-sm text-[var(--bp-muted)]">
          Undangan sudah aktif dan bisa dibuka tamu.
        </p>
        <form action={unpublishAction}>
          <input type="hidden" name="invitationId" value={invitationId} />
          <ConfirmSubmit
            title="Kembalikan ke draf?"
            message="Tautan undangan berhenti bisa dibuka sampai dipublikasikan lagi. Slug tetap sama, tetapi bisa diubah setelah kembali ke draf."
            confirmLabel="Kembalikan ke draf"
            disabled={unpublishPending}
            className="bp-button bp-button--ghost border-amber-300 text-amber-900"
          >
            {unpublishPending ? "Memproses…" : "Kembalikan ke draf"}
          </ConfirmSubmit>
        </form>
      </div>
    );
  }

  if (!activated) {
    const contactEmail = contactEmailHref();
    const contactWhatsapp = contactWhatsappHref();
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-[var(--bp-line-strong)] bg-[var(--bp-stub)] p-4">
          <p className="bp-label">Status paket</p>
          <p className="mt-1 text-base font-medium text-[var(--bp-ink)]">Draf Gratis</p>
          <p className="mt-2 max-w-prose text-sm text-[var(--bp-muted)]">
            Undangan bisa disusun dan dipratinjau, tetapi tautan publik belum bisa dibuka tamu
            sampai Paket Lengkap diaktifkan manual oleh admin.
          </p>
          <p className="mt-2 max-w-prose text-sm text-[var(--bp-muted)]">
            Paket Lengkap sekali bayar dan aktif selamanya. Pembayaran otomatis belum tersedia;
            setelah membayar, minta admin mengaktifkan undangan ini.
          </p>
          {contactWhatsapp || contactEmail ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {contactWhatsapp ? (
                <a
                  href={contactWhatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bp-button"
                >
                  Hubungi via WhatsApp
                </a>
              ) : null}
              {contactEmail ? (
                <a href={contactEmail} className="bp-button bp-button--ghost">
                  Email admin
                </a>
              ) : null}
            </div>
          ) : null}
          {contactEmail && CONTACT_EMAIL ? (
            <p className="mt-3 text-xs text-[var(--bp-muted)]">{CONTACT_EMAIL}</p>
          ) : null}
        </div>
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
        tone="default"
        className="bp-button"
      >
        {pending ? "Mempublikasikan…" : "Publikasikan undangan"}
      </ConfirmSubmit>
      <p className="text-xs text-[var(--bp-muted)]">
        Paket Lengkap aktif. Publikasi hanya bisa dilakukan pemilik dan minimal satu acara aktif
        diperlukan.
      </p>
    </form>
  );
}
