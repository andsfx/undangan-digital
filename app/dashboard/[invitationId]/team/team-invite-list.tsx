"use client";

import { useActionState, useEffect, useState } from "react";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { FormAlert } from "@/components/dashboard/form-ui";
import { revokeInvite } from "@/lib/dashboard/actions/members";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import { memberRoleLabel } from "@/lib/dashboard/labels";
import { inviteIsOpen, type TeamRole } from "@/lib/dashboard/member-rules";
import { formatEventDay } from "@/lib/invitation/format";

export interface PendingInvite {
  id: string;
  email: string;
  role: TeamRole;
  token: string;
  expiresAt: string;
  createdAt: string;
}

export function TeamInviteList({
  invitationId,
  invitationTitle,
  baseUrl,
  invites,
}: {
  invitationId: string;
  invitationTitle: string;
  baseUrl: string;
  invites: PendingInvite[];
}) {
  const [state, action, pending] = useActionState(revokeInvite, INITIAL_ACTION_STATE);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  // Masa berlaku dan alamat situs diambil di klien: halaman ini dirender server,
  // dan tautan yang dibagikan harus memakai origin yang benar-benar dibuka.
  const [now, setNow] = useState<Date | null>(null);
  const [origin, setOrigin] = useState(baseUrl.replace(/\/$/, ""));

  useEffect(() => {
    setNow(new Date());
    setOrigin(window.location.origin);
  }, []);

  async function copyInvite(invite: PendingInvite) {
    const url = `${origin}/dashboard/invite/${invite.token}`;
    const summary = [
      `Undangan tim untuk ${invitationTitle}`,
      `Peran: ${memberRoleLabel(invite.role)}`,
      `Buka tautan ini saat masuk dengan email ${invite.email}:`,
      url,
      `Berlaku sampai ${formatEventDay(invite.expiresAt)}.`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(summary);
      setCopyError(null);
      setCopiedId(invite.id);
      window.setTimeout(
        () => setCopiedId((current) => (current === invite.id ? null : current)),
        2500,
      );
    } catch {
      setCopiedId(null);
      setCopyError(
        "Browser menolak akses papan klip. Pilih isi kotak tautan di bawah lalu salin manual.",
      );
    }
  }

  return (
    <div className="space-y-3">
      {state.message ? <FormAlert state={state} /> : null}
      {copyError ? <FormAlert state={{ ok: false, message: copyError }} /> : null}
      <p role="status" className="sr-only">
        {copiedId ? "Pesan undangan dan tautannya sudah disalin." : ""}
      </p>

      {invites.length === 0 ? (
        <p className="text-sm text-[var(--bp-muted)]">
          Belum ada undangan aktif. Buat undangan di formulir atas, lalu bagikan tautannya.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--bp-line)]">
          {invites.map((invite) => {
            const isOpen = now ? inviteIsOpen({ accepted_at: null, expires_at: invite.expiresAt }, now) : true;
            return (
              <li key={invite.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium text-[var(--bp-ink)]">
                      {invite.email}
                    </p>
                    <p className="text-xs text-[var(--bp-muted)]">
                      {memberRoleLabel(invite.role)} · diundang{" "}
                      {formatEventDay(invite.createdAt)}
                    </p>
                  </div>
                  <span
                    className={
                      isOpen
                        ? "bp-label shrink-0"
                        : "bp-label shrink-0 rounded-full border border-[var(--bp-line-strong)] px-2 py-1 text-[var(--bp-ink)]"
                    }
                  >
                    {isOpen ? `Berlaku sampai ${formatEventDay(invite.expiresAt)}` : "Kedaluwarsa"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyInvite(invite)}
                    className="bp-button bp-button--ghost min-h-11"
                  >
                    {copiedId === invite.id ? "Pesan tersalin" : "Salin pesan undangan"}
                  </button>

                  <div className="min-w-0 flex-1 basis-[15rem]">
                    <label
                      htmlFor={`invite-url-${invite.id}`}
                      className="block text-xs font-medium text-[var(--bp-muted)]"
                    >
                      Tautan undangan untuk {invite.email}
                    </label>
                    {/* readOnly, bukan disabled: tautan harus tetap bisa dipilih manual. */}
                    <input
                      id={`invite-url-${invite.id}`}
                      readOnly
                      value={`${origin}/dashboard/invite/${invite.token}`}
                      aria-describedby={`invite-url-${invite.id}-hint`}
                      className="bp-field mt-1 min-h-11 w-full font-[family-name:var(--font-code)] text-xs"
                    />
                    <span id={`invite-url-${invite.id}-hint`} className="mt-1 block text-xs text-[var(--bp-muted)]">
                      Buka tautan ini dengan akun {invite.email}.
                    </span>
                  </div>

                  <form action={action} className="shrink-0">
                    <input type="hidden" name="invitationId" value={invitationId} />
                    <input type="hidden" name="inviteId" value={invite.id} />
                    <ConfirmSubmit
                      title="Cabut undangan ini?"
                      message={`Tautan untuk ${invite.email} langsung berhenti berlaku. Orang itu tidak bisa menerima akses lewat tautan ini lagi.`}
                      confirmLabel="Cabut undangan"
                      disabled={pending}
                      className="bp-button bp-button--ghost min-h-11"
                    >
                      Cabut
                    </ConfirmSubmit>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
