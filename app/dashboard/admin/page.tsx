import type { Metadata } from "next";
import { requireSuperadmin } from "@/lib/dashboard/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminTables } from "./admin-tables";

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

  const invitationRows = invitations.map((row) => ({
    id: row.id,
    slug: row.slug,
    status: row.status,
    ownerEmail: emailById.get(row.owner_id) ?? null,
    ownerName: profileNameById.get(row.owner_id) ?? null,
    groom_nickname: row.groom_nickname,
    bride_nickname: row.bride_nickname,
    created_at: row.created_at,
    published_at: row.published_at,
    activated_at: row.activated_at,
    deleted_at: row.deleted_at,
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
      <header className="bp-sec-head">
        <div className="min-w-0">
          <p className="bp-label">Admin platform</p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-[-0.03em]">
            Admin Platform
          </h1>
          <p className="mt-1 max-w-prose text-sm text-[var(--bp-muted)]">
            Kelola seluruh undangan, aktivasi manual Paket Lengkap, dan peran superadmin. Hanya
            terlihat oleh superadmin.
          </p>
        </div>
      </header>

      {profilesRes.error || invitationsRes.error || adminsRes.error ? (
        <p role="alert" className="rounded-[10px] border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]">
          Sebagian data admin gagal dimuat. Muat ulang halaman; bila berulang, periksa penyimpanan database.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stats.map((item) => (
          <div key={item.label} className="bp-panel p-4">
            <p className="bp-label">{item.label}</p>
            <p className="mt-1 font-[family-name:var(--font-display)] text-2xl font-semibold tabular-nums tracking-[-0.02em]">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <AdminTables
        invitations={invitationRows}
        users={users}
        currentUserId={currentUser.id}
      />
    </div>
  );
}
