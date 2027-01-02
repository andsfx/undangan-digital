import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvitationView } from "@/components/invitation/invitation-view";
import { requireMembership } from "@/lib/dashboard/guard";
import { guestDisplayName } from "@/lib/invitation/guest-name";
import { loadGuestInvitation, loadInvitation } from "@/lib/invitation/load";
import { NOINDEX_ROBOTS } from "@/lib/invitation/metadata";
import {
  KNOWN_SECTION_KEYS,
  type GuestData,
  type GuestTitle,
  type InvitationPageData,
} from "@/lib/invitation/types";
import { createServerClient } from "@/lib/supabase/server";
import {
  PreviewToolbar,
  type PreviewGuestOption,
  type PreviewMode,
  type PreviewViewport,
} from "./preview-toolbar";

export const metadata: Metadata = {
  title: "Pratinjau undangan",
  robots: NOINDEX_ROBOTS,
};

interface PageProps {
  params: Promise<{ invitationId: string }>;
  searchParams: Promise<{
    mode?: string;
    viewport?: string;
    guest?: string;
    embed?: string;
    skipCover?: string;
    section?: string;
  }>;
}

interface InvitationLookup {
  id: string;
  slug: string;
  status: string;
  deleted_at: string | null;
}

interface GuestLookup {
  slug: string;
  name: string;
  title: GuestTitle;
}

const SAMPLE_GUEST: GuestData = {
  id: "preview-sample",
  slug: "tamu-contoh",
  name: "Tamu Contoh",
  title: "bapak",
  displayName: "Bapak Tamu Contoh",
  category: "tamu",
  seats: 2,
  rsvps: [],
};

export default async function InvitationPreviewPage({ params, searchParams }: PageProps) {
  const { invitationId: routeInvitationId } = await params;
  const invitationId = routeInvitationId.toLowerCase();
  await requireMembership(invitationId, "viewer");

  const query = await searchParams;
  const embed = query.embed === "1";
  const mode: PreviewMode =
    query.mode === "umum" || query.mode === "tamu" ? query.mode : "contoh";
  const viewport: PreviewViewport = query.viewport === "desktop" ? "desktop" : "hp";
  const skipCover = query.skipCover === "1";
  const section =
    query.section && (KNOWN_SECTION_KEYS as readonly string[]).includes(query.section)
      ? query.section
      : undefined;

  const supabase = await createServerClient();
  const [invitationResult, guestsResult] = await Promise.all([
    supabase
      .from("invitations")
      .select("id, slug, status, deleted_at")
      .eq("id", invitationId)
      .maybeSingle(),
    supabase
      .from("guests")
      .select("slug, name, title")
      .eq("invitation_id", invitationId)
      .is("deleted_at", null)
      .order("name", { ascending: true }),
  ]);

  const invitation = invitationResult.data as InvitationLookup | null;
  if (invitationResult.error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  const guestRows = (guestsResult.data ?? []) as GuestLookup[];
  const guestOptions: PreviewGuestOption[] = guestRows.map((row) => ({
    slug: row.slug,
    label: guestDisplayName(row.title, row.name),
  }));

  const selectedGuestSlug =
    mode === "tamu" ? (query.guest || guestOptions[0]?.slug || "") : "";

  let previewData: InvitationPageData | null = null;
  if (mode === "tamu" && selectedGuestSlug) {
    const result = await loadGuestInvitation(invitation.slug, selectedGuestSlug, {
      includeInactive: true,
    });
    if (!result) notFound();
    // Slug tamu tidak dikenal (mis. baru dihapus): tampilkan undangan umum.
    previewData = result.guest
      ? result.invitation
      : await loadInvitation(invitation.slug, { includeInactive: true });
  } else {
    previewData = await loadInvitation(invitation.slug, { includeInactive: true });
    if (previewData && mode === "contoh") {
      previewData = { ...previewData, guest: SAMPLE_GUEST };
    }
  }

  if (!previewData || previewData.id !== invitationId) notFound();

  if (embed) {
    return (
      <InvitationView
        data={previewData}
        disableTracking
        initialOpen={skipCover}
        initialSection={section}
      />
    );
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PreviewToolbar
        invitationId={invitationId}
        status={invitation.status}
        mode={mode}
        viewport={viewport}
        guestSlug={selectedGuestSlug}
        guests={guestOptions}
      />
      <div
        className={
          viewport === "hp"
            ? "mx-auto w-[390px] max-w-full overflow-hidden rounded-2xl border border-[var(--bp-line)] shadow-[var(--bp-shadow)]"
            : "w-full overflow-hidden rounded-2xl border border-[var(--bp-line)] shadow-[var(--bp-shadow)]"
        }
      >
        <InvitationView
          data={previewData}
          disableTracking
          initialOpen={skipCover}
          initialSection={section}
        />
      </div>
      <p className="text-xs leading-relaxed text-[var(--bp-muted)]">
        Pratinjau tidak mencatat kunjungan, memutar musik, atau mengirim jawaban dan ucapan.
        Tautan tamu baru bisa dibuka setelah undangan aktif.
      </p>
    </div>
  );
}
