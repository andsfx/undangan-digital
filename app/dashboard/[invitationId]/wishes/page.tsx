import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
import { isWishFilter, WISH_FILTERS } from "@/lib/dashboard/rsvp-utils";
import { createServerClient } from "@/lib/supabase/server";
import type { WishRecord } from "./wishes-manager";
import { WishesManager } from "./wishes-manager";

export default async function WishesDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ invitationId: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { invitationId } = await params;
  const { role } = await requireMembership(invitationId);

  const search = await searchParams;
  const filter = isWishFilter(search.status) ? (search.status as string) : "semua";

  const supabase = await createServerClient();
  const [invitationResult, wishesResult] = await Promise.all([
    supabase
      .from("invitations")
      .select("id, slug, deleted_at")
      .eq("id", invitationId)
      .maybeSingle(),
    supabase
      .from("wishes")
      .select("id, name, message, status, created_at")
      .eq("invitation_id", invitationId)
      .order("created_at", { ascending: false }),
  ]);

  const invitation = invitationResult.data as
    | { id: string; slug: string; deleted_at: string | null }
    | null;
  if (invitationResult.error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  const allWishes = (wishesResult.data ?? []) as WishRecord[];
  const counts: Record<string, number> = {
    semua: allWishes.length,
    pending: 0,
    approved: 0,
    hidden: 0,
  };
  for (const wish of allWishes) {
    counts[wish.status] = (counts[wish.status] ?? 0) + 1;
  }

  const wishes =
    filter === "semua" ? allWishes : allWishes.filter((wish) => wish.status === filter);

  return (
    <div className="space-y-4">
      <header className="bp-sec-head">
        <div className="min-w-0">
          <p className="bp-label">Manifest ucapan</p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-[-0.015em]">
            Ucapan &amp; doa
          </h1>
          <p className="mt-1 text-sm text-[var(--bp-muted)]">
            Moderasi manual: hanya ucapan berstatus disetujui yang tampil di halaman
            publik.
          </p>
        </div>
        <Link
          href={`/dashboard/${invitationId}/rsvp`}
          className="bp-button bp-button--ghost"
        >
          Kembali ke RSVP
        </Link>
      </header>

      {wishesResult.error ? (
        <p role="alert" className="rounded-[10px] border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]">
          Gagal memuat ucapan. Coba muat ulang halaman.
        </p>
      ) : null}

      <nav aria-label="Filter ucapan" className="flex flex-wrap gap-2 text-sm">
        {WISH_FILTERS.map((filterOption) => {
          const href =
            filterOption.value === "semua"
              ? `/dashboard/${invitationId}/wishes`
              : `/dashboard/${invitationId}/wishes?status=${filterOption.value}`;
          const active = filter === filterOption.value;
          return (
            <Link
              key={filterOption.value}
              href={href}
              aria-current={active ? "page" : undefined}
              className="bp-chip"
            >
              {filterOption.label} ({counts[filterOption.value] ?? 0})
            </Link>
          );
        })}
      </nav>

      <WishesManager
        invitationId={invitationId}
        wishes={wishes}
        canEdit={role !== "viewer"}
      />
    </div>
  );
}