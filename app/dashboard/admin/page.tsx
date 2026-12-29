import Link from "next/link";
import type { Metadata } from "next";
import { requireSuperadmin } from "@/lib/dashboard/guard";
import { invitationStatusLabel } from "@/lib/dashboard/labels";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminActionFeedbackRegion } from "./admin-action-feedback";
import { AdminInvitationButton, AdminSuperadminButton } from "./admin-action-button";

export const metadata: Metadata = { title: "Admin Platform — Undangan." };

interface AdminProfileRow {
  id: string;
  full_name: string | null;
  created_at: string;
}

interface AdminInvitationRow {
  id: string;
  slug: string;
  status: string;
  owner_id: string;
  groom_nickname: string;
  bride_nickname: string;
  created_at: string;
  published_at: string | null;
  activated_at: string | null;
  deleted_at: string | null;
}

interface AdminUserRow {
  id: string;
  email: string | null;
  created_at: string;
}

const STATUS_BADGE: Record<string, string> = {
  draft: "border-[var(--bp-line-strong)] text-[var(--bp-muted)]",
  active: "border-emerald-300 text-emerald-800",
  archived: "border-amber-300 text-amber-800",
};

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

async function listAllAuthUsers(): Promise<AdminUserRow[]> {
  const admin = createAdminClient();
  const rows: AdminUserRow[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    const users = data.users ?? [];
    for (const user of users) {
      rows.push({
        id: user.id,
        email: user.email ?? null,
        created_at: user.created_at,
      });
    }
    if (users.length < 1000) break;
  }
  return rows;
}

export default async function AdminPage() {
  const currentUser = await requireSuperadmin();
  const admin = createAdminClient();

  const [profilesRes, invitationsRes, adminsRes, vendorCountRes, authUsers] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name, created_at")
      .order("created_at", { ascending: true }),
    admin
      .from("invitations")
      .select(
        "id, slug, status, owner_id, groom_nickname, bride_nickname, created_at, published_at, activated_at, deleted_at",
      )
      .order("created_at", { ascending: false })
      .limit(500),
    admin.from("platform_admins").select("user_id"),
    admin.from("vendors").select("id", { count: "exact", head: true }).is("deleted_at", null),
    listAllAuthUsers(),
  ]);

  const profiles = (profilesRes.data ?? []) as unknown as AdminProfileRow[];
  const invitations = (invitationsRes.data ?? []) as unknown as AdminInvitationRow[];
  const superadminIds = new Set(
    ((adminsRes.data ?? []) as unknown as { user_id: string }[]).map((row) => row.user_id),
  );

  const profileNameById = new Map(profiles.map((profile) => [profile.id, profile.full_name]));
  const emailById = new Map(authUsers.map((user) => [user.id, user.email]));

  const activeCount = invitations.filter((row) => row.deleted_at === null && row.status === "active").length;
  const draftCount = invitations.filter((row) => row.deleted_at === null && row.status === "draft").length;
  const archivedCount = invitations.filter((row) => row.deleted_at === null && row.status === "archived").length;
  const deletedCount = invitations.filter((row) => row.deleted_at !== null).length;
  const activatedCount = invitations.filter(
    (row) => row.deleted_at === null && row.activated_at !== null,
  ).length;

  const users = authUsers.map((user) => ({
    id: user.id,
    email: user.email ?? emailById.get(user.id) ?? "(tanpa email)",
    fullName: profileNameById.get(user.id) ?? null,
    createdAt: user.created_at,
    superadmin: superadminIds.has(user.id),
  }));

  const stats = [
    { label: "Total undangan", value: invitations.length - deletedCount },
    { label: "Aktif", value: activeCount },
    { label: "Draf", value: draftCount },
    { label: "Paket Lengkap", value: activatedCount },
    { label: "Arsip", value: archivedCount },
    { label: "Dihapus", value: deletedCount },
    { label: "Pengguna", value: users.length },
    { label: "Superadmin", value: superadminIds.size },
    { label: "Vendor katalog", value: vendorCountRes.count ?? 0 },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-[-0.03em]">
          Admin Platform
        </h1>
        <p className="mt-1 max-w-prose text-sm text-[var(--bp-muted)]">
          Kelola seluruh undangan, aktivasi manual Paket Lengkap, dan peran superadmin. Hanya
          terlihat oleh superadmin.
        </p>
      </div>

      {profilesRes.error || invitationsRes.error || adminsRes.error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          Sebagian data admin gagal dimuat. Muat ulang halaman; bila berulang, periksa penyimpanan database.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((item) => (
          <div key={item.label} className="bp-panel p-4">
            <p className="text-xs uppercase tracking-wide text-[var(--bp-muted)]">{item.label}</p>
            <p className="mt-1 font-[family-name:var(--font-display)] text-2xl tracking-[-0.02em]">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <section aria-label="Semua undangan" className="space-y-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl tracking-[-0.02em]">
          Undangan ({invitations.length})
        </h2>
        <AdminActionFeedbackRegion>
          {invitations.length === 0 ? (
            <p className="bp-panel p-6 text-sm text-[var(--bp-muted)]">Belum ada undangan.</p>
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
                  {invitations.map((row) => {
                    const couple = `${row.groom_nickname} & ${row.bride_nickname}`;
                    const ownerEmail = emailById.get(row.owner_id) ?? row.owner_id;
                    const ownerName = profileNameById.get(row.owner_id);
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
                          {ownerName ? (
                            <p className="text-xs text-[var(--bp-muted)]">{ownerName}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${
                              deleted
                                ? "border-red-300 text-red-800"
                                : STATUS_BADGE[row.status] ?? STATUS_BADGE.draft
                            }`}
                          >
                            {deleted ? "Dihapus" : invitationStatusLabel(row.status)}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          {row.activated_at ? (
                            <>
                              <span className="inline-flex rounded-full border border-[var(--bp-teal)] px-2 py-0.5 text-xs font-medium text-[var(--bp-teal)]">
                                Paket Lengkap
                              </span>
                              <p className="mt-1 whitespace-nowrap text-xs text-[var(--bp-muted)]">
                                sejak {formatDate(row.activated_at)}
                              </p>
                            </>
                          ) : (
                            <span className="inline-flex rounded-full border border-[var(--bp-line-strong)] px-2 py-0.5 text-xs font-medium text-[var(--bp-muted)]">
                              Draf Gratis
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[var(--bp-muted)]">
                          {formatDate(row.created_at)}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap gap-2">
                            {deleted ? (
                              <AdminInvitationButton
                                invitationId={row.id}
                                action="undelete"
                                label="Pulihkan dari hapus"
                                pendingLabel="Memulihkan…"
                              />
                            ) : (
                              <>
                                {row.status === "draft" && row.activated_at !== null ? (
                                  <AdminInvitationButton
                                    invitationId={row.id}
                                    action="activate"
                                    label="Publikasikan"
                                    pendingLabel="Mempublikasikan…"
                                  />
                                ) : null}
                                {row.status === "active" ? (
                                  <AdminInvitationButton
                                    invitationId={row.id}
                                    action="draft"
                                    label="Jadikan draf"
                                    pendingLabel="Mengubah…"
                                    confirm={{
                                      title: "Jadikan draf?",
                                      message: "Tautan publik langsung berhenti bisa dibuka sampai undangan dipublikasikan lagi.",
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
                                  />
                                ) : (
                                  <AdminInvitationButton
                                    invitationId={row.id}
                                    action="archive"
                                    label="Arsipkan"
                                    pendingLabel="Mengarsipkan…"
                                    confirm={{
                                      title: "Arsipkan undangan?",
                                      message: "Tautan publik berhenti bisa dibuka. Data tetap tersimpan dan undangan bisa dipulihkan ke draf.",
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
                                  />
                                ) : row.status !== "active" ? (
                                  <AdminInvitationButton
                                    invitationId={row.id}
                                    action="deactivate_package"
                                    label="Cabut Paket"
                                    pendingLabel="Mencabut paket…"
                                    confirm={{
                                      title: "Cabut Paket Lengkap?",
                                      message: "Undangan kembali ke Draf Gratis dan tautan publiknya tidak bisa dibuka sampai paket diaktifkan lagi.",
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
                                  confirm={{
                                    title: "Hapus undangan?",
                                    message: "Undangan dipindahkan ke daftar terhapus dan tidak bisa dibuka. Masih bisa dipulihkan dari halaman ini.",
                                    confirmLabel: "Hapus undangan",
                                    tone: "danger",
                                  }}
                                />
                              </>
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

      <section aria-label="Semua pengguna" className="space-y-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl tracking-[-0.02em]">
          Pengguna ({users.length})
        </h2>
        <AdminActionFeedbackRegion>
          {users.length === 0 ? (
            <p className="bp-panel p-6 text-sm text-[var(--bp-muted)]">Belum ada pengguna.</p>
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
                  {users.map((user) => {
                    const isSelf = user.id === currentUser.id;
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
                                  ? "border-[var(--bp-teal)] text-[var(--bp-teal)]"
                                  : "border-[var(--bp-line-strong)] text-[var(--bp-muted)]"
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
