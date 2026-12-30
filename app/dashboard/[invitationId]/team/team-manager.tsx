"use client";

import { useActionState, useEffect, useState } from "react";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { FieldError, FormAlert } from "@/components/dashboard/form-ui";
import {
  inviteMember,
  removeMember,
  updateMemberRole,
} from "@/lib/dashboard/actions/members";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import { memberRoleLabel } from "@/lib/dashboard/labels";
import { INVITABLE_ROLES, type TeamRole } from "@/lib/dashboard/member-rules";
import { formatEventDay } from "@/lib/invitation/format";
import { TeamInviteList, type PendingInvite } from "./team-invite-list";

export interface TeamMemberRow {
  userId: string;
  role: TeamRole;
  fullName: string | null;
  /** Email akun sebagai identitas ramah bila nama profil kosong. */
  email: string | null;
  joinedAt: string;
}

export function TeamManager({
  invitationId,
  couple,
  baseUrl,
  members,
  invites,
  currentUserId,
  profileError,
}: {
  invitationId: string;
  couple: string;
  baseUrl: string;
  members: TeamMemberRow[];
  invites: PendingInvite[];
  currentUserId: string;
  profileError: string | null;
}) {
  const [inviteState, inviteAction, invitePending] = useActionState(
    inviteMember,
    INITIAL_ACTION_STATE,
  );
  const [roleState, roleAction, rolePending] = useActionState(
    updateMemberRole,
    INITIAL_ACTION_STATE,
  );
  const [removeState, removeAction, removePending] = useActionState(
    removeMember,
    INITIAL_ACTION_STATE,
  );

  const owners = members.filter((member) => member.role === "owner");
  const others = members.filter((member) => member.role !== "owner");
  const errors = inviteState.fieldErrors ?? {};

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<string>("editor");

  useEffect(() => {
    if (!inviteState.ok) return;
    setInviteEmail("");
    setInviteRole("editor");
  }, [inviteState]);

  return (
    <div className="space-y-6">
      <section className="bp-panel p-6 sm:p-8">
        <span className="bp-label">Undang anggota</span>
        <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-semibold leading-none tracking-[-0.015em]">
          Bagikan akses lewat tautan
        </h2>
        <p className="mt-2 max-w-prose text-sm text-[var(--bp-muted)]">
          Undangan ini tidak mengirim email. Setelah dibuat, salin pesan undangan lalu kirim
          sendiri lewat WhatsApp atau kanal lain. Penerima harus masuk dengan email yang sama
          untuk menerimanya.
        </p>

        <form action={inviteAction} className="mt-5 space-y-4">
          <input type="hidden" name="invitationId" value={invitationId} />
          <FormAlert state={inviteState} />

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] sm:items-end">
            <div>
              <label htmlFor="invite-email" className="block text-sm font-medium text-[var(--bp-ink)]">
                Email penerima <span className="text-[var(--bp-muted)]">(wajib)</span>
              </label>
              <input
                id="invite-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder="cth. nama@email.com"
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? "invite-email-error" : "invite-email-hint"}
                className="bp-field mt-1"
              />
              <p id="invite-email-hint" className="mt-1 text-xs text-[var(--bp-muted)]">
                Tautan hanya bisa dipakai akun dengan email ini.
              </p>
              <FieldError id="invite-email" message={errors.email} />
            </div>

            <div>
              <label htmlFor="invite-role" className="block text-sm font-medium text-[var(--bp-ink)]">
                Peran
              </label>
              <select
                id="invite-role"
                name="role"
                value={inviteRole}
                onChange={(event) => setInviteRole(event.target.value)}
                aria-invalid={errors.role ? true : undefined}
                aria-describedby={errors.role ? "invite-role-error" : undefined}
                className="bp-field mt-1 max-w-[16rem]"
              >
                {INVITABLE_ROLES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError id="invite-role" message={errors.role} />
            </div>
          </div>

          <button type="submit" disabled={invitePending} className="bp-button">
            {invitePending ? "Membuat undangan…" : "Buat undangan"}
          </button>
        </form>
      </section>

      <section className="bp-panel overflow-hidden">
        <div className="border-b border-[var(--bp-line)] p-6 sm:px-8">
          <span className="bp-label">Undangan menunggu</span>
          <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            Tautan yang belum diterima
          </h2>
        </div>
        <div className="p-6 sm:px-8">
          <TeamInviteList
            invitationId={invitationId}
            invitationTitle={couple}
            baseUrl={baseUrl}
            invites={invites}
          />
        </div>
      </section>

      <section className="bp-panel overflow-hidden">
        <div className="border-b border-[var(--bp-line)] p-6 sm:px-8">
          <span className="bp-label">Anggota</span>
          <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            Siapa yang bisa membuka undangan
          </h2>
        </div>

        {profileError ? (
          <div className="border-b border-[var(--bp-line)] p-4 sm:px-8">
            <FormAlert state={{ ok: false, message: profileError }} />
          </div>
        ) : null}

        {roleState.message || removeState.message ? (
          <div className="border-b border-[var(--bp-line)] p-6 sm:px-8">
            {roleState.message ? <FormAlert state={roleState} /> : null}
            {removeState.message ? <FormAlert state={removeState} /> : null}
          </div>
        ) : null}

        <ul className="divide-y divide-[var(--bp-line)]">
          {[...owners, ...others].map((member) => {
            // Nama bisa kosong bila query profil gagal; email lalu peran
            // menjadi identitas ramah, bukan UUID mentah.
            const trimmedName = member.fullName?.trim() || "";
            const name = trimmedName || member.email || "Anggota tim";
            const secondary = trimmedName && member.email ? member.email : null;
            const isSelf = member.userId === currentUserId;
            const isOwner = member.role === "owner";

            return (
              <li key={member.userId} className="flex flex-wrap items-start justify-between gap-4 p-6 sm:px-8">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-[var(--bp-ink)]">
                    {name}
                    {isSelf ? <span className="text-[var(--bp-muted)]"> (Anda)</span> : null}
                  </p>
                  {secondary ? (
                    <p className="break-all text-xs text-[var(--bp-muted)]">{secondary}</p>
                  ) : null}
                  <p className="mt-1 text-xs text-[var(--bp-muted)]">
                    {memberRoleLabel(member.role)} · bergabung {formatEventDay(member.joinedAt)}
                  </p>
                </div>

                {isOwner || isSelf ? (
                  <span className="bp-label shrink-0 self-center">
                    {isOwner ? "Akses penuh" : "Akses Anda"}
                  </span>
                ) : (
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <form action={roleAction} className="flex min-w-0 flex-wrap items-end gap-2">
                      <input type="hidden" name="invitationId" value={invitationId} />
                      <input type="hidden" name="userId" value={member.userId} />
                      <div className="min-w-0">
                        <label
                          htmlFor={`role-${member.userId}`}
                          className="block text-xs font-medium text-[var(--bp-muted)]"
                        >
                          Peran
                        </label>
                        <select
                          key={`${member.userId}-${member.role}`}
                          id={`role-${member.userId}`}
                          name="role"
                          defaultValue={member.role}
                          className="bp-field mt-1 min-h-11 max-w-[15rem]"
                        >
                          {INVITABLE_ROLES.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <ConfirmSubmit
                        title={`Ubah peran ${name}?`}
                        message={
                          member.role === "editor"
                            ? `${name} hanya bisa melihat isi undangan setelah ini.`
                            : `${name} bisa mengubah isi undangan setelah ini.`
                        }
                        confirmLabel="Ubah peran"
                        disabled={rolePending}
                        tone="default"
                        className="bp-button bp-button--ghost min-h-11"
                      >
                        {rolePending ? "Menyimpan…" : "Simpan peran"}
                      </ConfirmSubmit>
                    </form>

                    <form action={removeAction}>
                      <input type="hidden" name="invitationId" value={invitationId} />
                      <input type="hidden" name="userId" value={member.userId} />
                      <ConfirmSubmit
                        title="Hapus akses anggota?"
                        message={`${name} langsung kehilangan akses ke undangan ini. Tindakan ini tidak bisa dibatalkan.`}
                        confirmLabel="Hapus akses"
                        disabled={removePending}
                        className="bp-button bp-button--danger"
                      >
                        Hapus
                      </ConfirmSubmit>
                    </form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
