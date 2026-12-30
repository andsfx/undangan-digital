"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { invitationStatusLabel } from "@/lib/dashboard/labels";
import {
  filterAdminInvitations,
  filterAdminUsers,
  type AdminInvitationStatusFilter,
  type AdminPackageFilter,
  type AdminUserRoleFilter,
} from "@/lib/dashboard/list-filters";
import { AdminActionFeedbackRegion } from "./admin-action-feedback";
import { AdminInvitationButton, AdminSuperadminButton } from "./admin-action-button";

export interface AdminInvitationTableRow {
  id: string;
  slug: string;
  status: string;
  ownerEmail: string | null;
  ownerName: string | null;
  groom_nickname: string;
  bride_nickname: string;
  created_at: string;
  published_at: string | null;
  activated_at: string | null;
  deleted_at: string | null;
}

export interface AdminUserTableRow {
  id: string;
  email: string | null;
  fullName: string | null;
  createdAt: string;
  superadmin: boolean;
}

const STATUS_BADGE: Record<string, string> = {
  draft: "border-[var(--bp-line-strong)] bg-[var(--bp-stub)] text-[var(--bp-muted)]",
  active: "border-[var(--bp-deep)] bg-[var(--bp-deep)] text-[var(--bp-paper)]",
  archived: "border-[var(--bp-gold-text)] bg-[var(--bp-gold-soft)] text-[var(--bp-gold-text)]",
};

const INVITATION_STATUS_OPTIONS: {
  value: AdminInvitationStatusFilter;
  label: string;
}[] = [
  { value: "semua", label: "Semua" },
  { value: "aktif", label: "Aktif" },
  { value: "draf", label: "Draf" },
  { value: "arsip", label: "Arsip" },
  { value: "dihapus", label: "Dihapus" },
];

const PACKAGE_OPTIONS: { value: AdminPackageFilter; label: string }[] = [
  { value: "semua", label: "Semua paket" },
  { value: "lengkap", label: "Paket Lengkap" },
  { value: "gratis", label: "Draf Gratis" },
];

const ROLE_OPTIONS: { value: AdminUserRoleFilter; label: string }[] = [
  { value: "semua", label: "Semua peran" },
  { value: "superadmin", label: "Superadmin" },
  { value: "pengguna", label: "Pengguna" },
];

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function InvitationRowActions({
  row,
}: {
  row: AdminInvitationTableRow;
}) {
  const deleted = row.deleted_at !== null;
  return (
    <div className="flex flex-wrap gap-2">
      {deleted ? (
        <AdminInvitationButton
          invitationId={row.id}
          action="undelete"
          label="Pulihkan dari hapus"
          pendingLabel="Memulihkan…"
          variant="default"
        />
      ) : (
        <>
          {row.status === "draft" && row.activated_at !== null ? (
            <AdminInvitationButton
              invitationId={row.id}
              action="activate"
              label="Publikasikan"
              pendingLabel="Mempublikasikan…"
              variant="primary"
            />
          ) : null}
          {row.status === "active" ? (
            <AdminInvitationButton
              invitationId={row.id}
              action="draft"
              label="Jadikan draf"
              pendingLabel="Mengubah…"
              variant="default"
              confirm={{
                title: "Jadikan draf?",
                message:
                  "Tautan publik langsung berhenti bisa dibuka sampai undangan dipublikasikan lagi.",
                confirmLabel: "Jadikan draf",
                tone: "danger",
              }}
            />
          ) : null}
          {row.status === "archived" ? (
            <AdminInvitationButton
              invitationId={row.id}
              action="restore"
              label="Pulihkan ke draf"
              pendingLabel="Memulihkan…"
              variant="default"
            />
          ) : (
            <AdminInvitationButton
              invitationId={row.id}
              action="archive"
              label="Arsipkan"
              pendingLabel="Mengarsipkan…"
              variant="default"
              confirm={{
                title: "Arsipkan undangan?",
                message:
                  "Tautan publik berhenti bisa dibuka. Data tetap tersimpan dan undangan bisa dipulihkan ke draf.",
                confirmLabel: "Arsipkan",
                tone: "danger",
              }}
            />
          )}
          {row.activated_at === null ? (
            <AdminInvitationButton
              invitationId={row.id}
              action="activate_package"
              label="Aktifkan Paket"
              pendingLabel="Mengaktifkan paket…"
              variant="primary"
            />
          ) : row.status !== "active" ? (
            <AdminInvitationButton
              invitationId={row.id}
              action="deactivate_package"
              label="Cabut Paket"
              pendingLabel="Mencabut paket…"
              variant="default"
              confirm={{
                title: "Cabut Paket Lengkap?",
                message:
                  "Undangan kembali ke Draf Gratis dan tautan publiknya tidak bisa dibuka sampai paket diaktifkan lagi.",
                confirmLabel: "Cabut paket",
                tone: "danger",
              }}
            />
          ) : null}
          <AdminInvitationButton
            invitationId={row.id}
            action="delete"
            label="Hapus"
            pendingLabel="Menghapus…"
            variant="danger"
            confirm={{
              title: "Hapus undangan?",
              message:
                "Undangan dipindahkan ke daftar terhapus dan tidak bisa dibuka. Masih bisa dipulihkan dari halaman ini.",
              confirmLabel: "Hapus undangan",
              tone: "danger",
            }}
          />
        </>
      )}
    </div>
  );
}

export function AdminTables({
  invitations,
  users,
  currentUserId,
}: {
  invitations: AdminInvitationTableRow[];
  users: AdminUserTableRow[];
  currentUserId: string;
}) {
  const [invitationQuery, setInvitationQuery] = useState("");
  const [invitationStatus, setInvitationStatus] =
    useState<AdminInvitationStatusFilter>("semua");
  const [packageFilter, setPackageFilter] = useState<AdminPackageFilter>("semua");

  const [userQuery, setUserQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<AdminUserRoleFilter>("semua");

  const visibleInvitations = useMemo(
    () =>
      filterAdminInvitations(invitations, {
        query: invitationQuery,
        status: invitationStatus,
        pkg: packageFilter,
      }),
    [invitations, invitationQuery, invitationStatus, packageFilter],
  );

  const visibleUsers = useMemo(
    () => filterAdminUsers(users, { query: userQuery, role: roleFilter }),
    [users, userQuery, roleFilter],
  );

  const invitationFiltersActive =
    invitationQuery.trim() !== "" ||
    invitationStatus !== "semua" ||
    packageFilter !== "semua";

  const userFiltersActive = userQuery.trim() !== "" || roleFilter !== "semua";

  return (
    <div className="space-y-8">
      <section aria-label="Semua undangan" className="space-y-3">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
          Undangan ({invitations.length})
        </h2>

        <div className="bp-panel flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-0 flex-1 basis-56">
            <label htmlFor="admin-invitation-query" className="bp-label block">
              Cari undangan
            </label>
            <input
              id="admin-invitation-query"
              type="search"
              value={invitationQuery}
              onChange={(event) => setInvitationQuery(event.target.value)}
              placeholder="Nama pasangan, slug, email atau nama pemilik"
              className="bp-field mt-1"
            />
          </div>
          <div className="w-full sm:w-auto">
            <label htmlFor="admin-invitation-status" className="bp-label block">
              Status
            </label>
            <select
              id="admin-invitation-status"
              value={invitationStatus}
              onChange={(event) =>
                setInvitationStatus(event.target.value as AdminInvitationStatusFilter)
              }
              className="bp-field mt-1 sm:min-w-36"
            >
              {INVITATION_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="w-full sm:w-auto">
            <label htmlFor="admin-invitation-package" className="bp-label block">
              Paket
            </label>
            <select
              id="admin-invitation-package"
              value={packageFilter}
              onChange={(event) =>
                setPackageFilter(event.target.value as AdminPackageFilter)
              }
              className="bp-field mt-1 sm:min-w-40"
            >
              {PACKAGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          {invitationFiltersActive ? (
            <button
              type="button"
              onClick={() => {
                setInvitationQuery("");
                setInvitationStatus("semua");
                setPackageFilter("semua");
              }}
              className="bp-button bp-button--ghost"
            >
              Reset
            </button>
          ) : null}
          <p role="status" className="w-full text-xs text-[var(--bp-muted)] sm:ml-auto sm:w-auto">
            Menampilkan {visibleInvitations.length} dari {invitations.length}
          </p>
        </div>

        <AdminActionFeedbackRegion>
          {invitations.length === 0 ? (
            <p className="bp-panel p-6 text-sm text-[var(--bp-muted)]">
              Belum ada undangan.
            </p>
          ) : visibleInvitations.length === 0 ? (
            <p className="bp-panel p-6 text-sm text-[var(--bp-muted)]">
              Tidak ada undangan yang cocok dengan filter ini.
            </p>
          ) : (
            <div className="bp-panel overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-[var(--bp-stub)] text-left text-xs uppercase tracking-wide text-[var(--bp-muted)]">
                  <tr>
                    <th scope="col" className="px-3 py-2">Undangan</th>
                    <th scope="col" className="px-3 py-2">Pemilik</th>
                    <th scope="col" className="px-3 py-2">Status</th>
                    <th scope="col" className="px-3 py-2">Paket</th>
                    <th scope="col" className="px-3 py-2">Dibuat</th>
                    <th scope="col" className="px-3 py-2">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleInvitations.map((row) => {
                    const couple = `${row.groom_nickname} & ${row.bride_nickname}`;
                    const ownerEmail = row.ownerEmail ?? row.ownerName ?? "—";
                    const deleted = row.deleted_at !== null;
                    return (
                      <tr key={row.id} className="border-t border-[var(--bp-line)] align-top">
                        <td className="px-3 py-3">
                          <Link
                            href={`/dashboard/${row.id}`}
                            className="inline-flex min-h-11 items-center font-medium text-[var(--bp-ink)] underline-offset-4 hover:underline"
                          >
                            {couple}
                          </Link>
                          <p className="text-xs text-[var(--bp-muted)]">/{row.slug}</p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="break-all">{ownerEmail}</p>
                          {row.ownerName ? (
                            <p className="text-xs text-[var(--bp-muted)]">{row.ownerName}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${
                              deleted
                                ? "border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] text-[var(--bp-danger-strong)]"
                                : STATUS_BADGE[row.status] ?? STATUS_BADGE.draft
                            }`}
                          >
                            {deleted ? "Dihapus" : invitationStatusLabel(row.status)}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          {row.activated_at ? (
                            <>
                              <span className="inline-flex rounded-full border border-[var(--bp-gold-text)] bg-[var(--bp-gold-soft)] px-2 py-0.5 text-xs font-medium text-[var(--bp-gold-text)]">
                                Paket Lengkap
                              </span>
                              <p className="mt-1 whitespace-nowrap text-xs text-[var(--bp-muted)]">
                                sejak {formatDate(row.activated_at)}
                              </p>
                            </>
                          ) : (
                            <span className="inline-flex rounded-full border border-[var(--bp-line-strong)] bg-[var(--bp-stub)] px-2 py-0.5 text-xs font-medium text-[var(--bp-muted)]">
                              Draf Gratis
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[var(--bp-muted)]">
                          {formatDate(row.created_at)}
                        </td>
                        <td className="px-3 py-3">
                          <InvitationRowActions row={row} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </AdminActionFeedbackRegion>
      </section>

      <section aria-label="Semua pengguna" className="space-y-3">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
          Pengguna ({users.length})
        </h2>

        <div className="bp-panel flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-0 flex-1 basis-56">
            <label htmlFor="admin-user-query" className="bp-label block">
              Cari pengguna
            </label>
            <input
              id="admin-user-query"
              type="search"
              value={userQuery}
              onChange={(event) => setUserQuery(event.target.value)}
              placeholder="Email atau nama"
              className="bp-field mt-1"
            />
          </div>
          <div className="w-full sm:w-auto">
            <label htmlFor="admin-user-role" className="bp-label block">
              Peran
            </label>
            <select
              id="admin-user-role"
              value={roleFilter}
              onChange={(event) =>
                setRoleFilter(event.target.value as AdminUserRoleFilter)
              }
              className="bp-field mt-1 sm:min-w-36"
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          {userFiltersActive ? (
            <button
              type="button"
              onClick={() => {
                setUserQuery("");
                setRoleFilter("semua");
              }}
              className="bp-button bp-button--ghost"
            >
              Reset
            </button>
          ) : null}
          <p role="status" className="w-full text-xs text-[var(--bp-muted)] sm:ml-auto sm:w-auto">
            Menampilkan {visibleUsers.length} dari {users.length}
          </p>
        </div>

        <AdminActionFeedbackRegion>
          {users.length === 0 ? (
            <p className="bp-panel p-6 text-sm text-[var(--bp-muted)]">
              Belum ada pengguna.
            </p>
          ) : visibleUsers.length === 0 ? (
            <p className="bp-panel p-6 text-sm text-[var(--bp-muted)]">
              Tidak ada pengguna yang cocok dengan filter ini.
            </p>
          ) : (
            <div className="bp-panel overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-[var(--bp-stub)] text-left text-xs uppercase tracking-wide text-[var(--bp-muted)]">
                  <tr>
                    <th scope="col" className="px-3 py-2">Email</th>
                    <th scope="col" className="px-3 py-2">Nama</th>
                    <th scope="col" className="px-3 py-2">Terdaftar</th>
                    <th scope="col" className="px-3 py-2">Peran</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((user) => {
                    const isSelf = user.id === currentUserId;
                    return (
                      <tr key={user.id} className="border-t border-[var(--bp-line)] align-top">
                        <td className="px-3 py-3 break-all">{user.email}</td>
                        <td className="px-3 py-3">{user.fullName ?? "—"}</td>
                        <td className="px-3 py-3 whitespace-nowrap text-[var(--bp-muted)]">
                          {formatDate(user.createdAt)}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${
                                user.superadmin
                                  ? "border-[var(--bp-deep)] bg-[var(--bp-deep)] text-[var(--bp-paper)]"
                                  : "border-[var(--bp-line-strong)] bg-[var(--bp-stub)] text-[var(--bp-muted)]"
                              }`}
                            >
                              {user.superadmin ? "Superadmin" : "Pengguna"}
                            </span>
                            {isSelf ? (
                              <span className="text-xs text-[var(--bp-muted)]">(Anda)</span>
                            ) : user.superadmin ? (
                              <AdminSuperadminButton
                                userId={user.id}
                                make={false}
                                label="Cabut superadmin"
                                pendingLabel="Mencabut…"
                                ariaLabel={`Cabut peran superadmin dari ${user.email}`}
                                variant="danger"
                                confirm={{
                                  title: "Cabut superadmin?",
                                  message: `${user.email} kehilangan akses ke Panel Admin dan seluruh undangan.`,
                                  confirmLabel: "Cabut superadmin",
                                  tone: "danger",
                                }}
                              />
                            ) : (
                              <AdminSuperadminButton
                                userId={user.id}
                                make
                                label="Jadikan superadmin"
                                pendingLabel="Menyimpan…"
                                ariaLabel={`Jadikan ${user.email} superadmin`}
                                variant="default"
                                confirm={{
                                  title: "Jadikan superadmin?",
                                  message: `${user.email} mendapat akses penuh ke Panel Admin dan seluruh undangan.`,
                                  confirmLabel: "Jadikan superadmin",
                                  tone: "default",
                                }}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </AdminActionFeedbackRegion>
      </section>
    </div>
  );
}
