import { revalidatePath } from "next/cache";
import type { z } from "zod";
import type { ActionState } from "@/lib/dashboard/form-state";
import { getMembership, hasMinimumRole } from "@/lib/dashboard/guard";
import type { ServerSupabaseClient } from "@/lib/supabase/server";

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const EVENT_KINDS: Record<string, true> = { akad: true, resepsi: true, lainnya: true };

export function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export function toNullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}

/**
 * Bilangan bulat opsional dalam rentang. `undefined` menandai nilai tidak valid
 * supaya pemanggil bisa mengisi `fieldErrors`.
 */
export function parseOptionalInteger(
  raw: string,
  min: number,
  max: number,
): number | null | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < min || value > max) return undefined;
  return value;
}

/** Guard action: null bila boleh lanjut, state error bila tidak. */
export async function authorize(
  invitationId: string,
  minRole: "editor" | "owner",
): Promise<ActionState | null> {
  if (!UUID_PATTERN.test(invitationId)) {
    return { ok: false, message: "Undangan tidak valid." };
  }
  const membership = await getMembership(invitationId);
  if (!membership) {
    return { ok: false, message: "Anda tidak punya akses ke undangan ini." };
  }
  if (!hasMinimumRole(membership.role, minRole)) {
    return { ok: false, message: "Anda tidak punya izin untuk perubahan ini." };
  }
  return null;
}

export async function loadSlug(
  supabase: ServerSupabaseClient,
  invitationId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("invitations")
    .select("slug")
    .eq("id", invitationId)
    .maybeSingle();
  return (data as { slug: string } | null)?.slug ?? null;
}

export function revalidateInvitation(invitationId: string, slugs: (string | null)[]): void {
  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/${invitationId}`);
  revalidatePath(`/dashboard/${invitationId}/edit`);
  revalidatePath(`/dashboard/${invitationId}/preview`);
  revalidatePath(`/dashboard/${invitationId}/events`);
  revalidatePath(`/dashboard/${invitationId}/guests`);
  revalidatePath(`/dashboard/${invitationId}/theme`);
  revalidatePath(`/dashboard/${invitationId}/rsvp`);
  revalidatePath(`/dashboard/${invitationId}/wishes`);
  revalidatePath(`/dashboard/${invitationId}/media`);
  revalidatePath(`/dashboard/${invitationId}/gifts`);
  for (const slug of slugs) {
    if (slug) revalidatePath(`/${slug}`);
  }
}
