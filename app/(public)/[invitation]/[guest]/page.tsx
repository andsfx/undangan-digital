import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvitationView } from "@/components/invitation/invitation-view";
import { PrivateInvitation } from "@/components/invitation/private-invitation";
import { loadGuestInvitation } from "@/lib/invitation/load";
import { buildInvitationMetadata, NOINDEX_ROBOTS } from "@/lib/invitation/metadata";

interface PageProps {
  params: Promise<{ invitation: string; guest: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { invitation, guest } = await params;
  const result = await loadGuestInvitation(invitation, guest);

  if (!result) {
    return { title: "Undangan tidak ditemukan", robots: NOINDEX_ROBOTS };
  }

  if (!result.guest) {
    return {
      title: "Undangan privat",
      description: "Tautan undangan ini bersifat privat.",
      robots: NOINDEX_ROBOTS,
    };
  }

  return buildInvitationMetadata(result.invitation, result.guest.displayName);
}

export default async function GuestInvitationPage({ params }: PageProps) {
  const { invitation, guest } = await params;
  const result = await loadGuestInvitation(invitation, guest);

  // Invitation tidak dikenal / tidak aktif / terhapus → 404.
  if (!result) notFound();

  // Guest slug tidak dikenal → tetap 200 dengan halaman privat.
  if (!result.guest) {
    return <PrivateInvitation slug={result.invitation.slug} />;
  }

  return <InvitationView data={result.invitation} />;
}
