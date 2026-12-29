import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

const slug = z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const responseSchema = z.object({
  eventId: z.uuid().toLowerCase(),
  attendance: z.enum(["hadir", "tidak_hadir", "ragu"]),
  paxCount: z.number().int().min(0).max(20),
});

export const rsvpBodySchema = z
  .object({
    invitation: slug,
    guest: slug,
    responses: z.array(responseSchema).min(1).max(20),
    message: z.string().trim().max(500).optional(),
    shareAsWish: z.boolean().optional(),
  })
  .refine(
    (value) => new Set(value.responses.map((response) => response.eventId)).size === value.responses.length,
    { message: "Acara duplikat.", path: ["responses"] },
  );

const rsvpResult = z.enum(["ok", "not_found", "deadline", "event", "invalid", "seats", "closed", "url"]);

export async function saveRsvp(body: z.infer<typeof rsvpBodySchema>, ipHash: string | null) {
  const { data, error } = await createAdminClient().rpc("save_rsvp", {
    p_invitation: body.invitation,
    p_guest: body.guest,
    p_responses: body.responses,
    p_message: body.message || null,
    p_share_as_wish: body.shareAsWish ?? false,
    p_ip_hash: ipHash,
  });
  if (error) throw error;
  return rsvpResult.parse(data);
}
