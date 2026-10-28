import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvitationView } from "@/components/invitation/invitation-view";
import { loadInvitation } from "@/lib/invitation/load";
import { buildInvitationMetadata, NOINDEX_ROBOTS } from "@/lib/invitation/metadata";

interface PageProps {
  params: Promise<{ invitation: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { invitation } = await params;
  const data = await loadInvitation(invitation);

  if (!data) {
    return { title: "Undangan tidak ditemukan", robots: NOINDEX_ROBOTS };
  }

  return buildInvitationMetadata(data, null);
}

export default async function InvitationPage({ params }: PageProps) {
  const { invitation } = await params;
  const data = await loadInvitation(invitation);

  if (!data) notFound();

  return <InvitationView data={data} />;
}
