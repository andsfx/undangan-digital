import { z } from "zod";
import { normalizeWhatsappPhone, WHATSAPP_PHONE_ERROR } from "./phone";

const uuid = z.uuid();
const empty = z.strictObject({});
const reason = z.string().trim().min(1).max(1000);
const fingerprint = z.string().regex(/^[a-f0-9]{32,64}$/);
const historyVersion = z.string().regex(/^[a-f0-9]{32}$/);
const phone = z.string().max(80).transform((value, ctx) => {
  const normalized = normalizeWhatsappPhone(value);
  if (!normalized) {
    ctx.addIssue({ code: "custom", message: WHATSAPP_PHONE_ERROR });
    return z.NEVER;
  }
  return normalized;
});

// 32 random bytes, base64url without padding; the last character carries four bits.
export const workerTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/);

export const ownerCommandSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("connect"), input: z.strictObject({ token: workerTokenSchema }) }),
  z.strictObject({ action: z.literal("cancel_unused_session"), input: empty }),
  z.strictObject({ action: z.literal("verify_sender"), input: z.strictObject({ session_id: uuid, phone }) }),
  z.strictObject({ action: z.literal("consent"), input: z.strictObject({
    guest_id: uuid, source: z.string().trim().min(1).max(500),
    granted_at: z.iso.datetime({ offset: true }).refine(
      (value) => Date.parse(value) <= Date.now(), "Tanggal izin tidak boleh di masa depan.",
    ),
  }) }),
  z.strictObject({ action: z.literal("revoke"), input: z.strictObject({ guest_id: uuid, reason }) }),
  z.strictObject({ action: z.literal("resolve_conflict"), input: z.strictObject({ guest_id: uuid, reason }) }),
  z.strictObject({ action: z.literal("enqueue"), input: z.strictObject({
    guest_ids: z.array(uuid).min(1).max(500).refine((ids) => new Set(ids).size === ids.length),
    request_id: uuid, fingerprints: z.record(uuid, fingerprint),
  }).refine((input) => Object.keys(input.fingerprints).length === input.guest_ids.length &&
    input.guest_ids.every((id) => Object.hasOwn(input.fingerprints, id))) }),
  z.strictObject({ action: z.literal("send"), input: z.strictObject({
    session_id: uuid, sender_phone: phone,
    guest_ids: z.array(uuid).min(1).max(500).refine((ids) => new Set(ids).size === ids.length),
    request_id: uuid, fingerprints: z.record(uuid, fingerprint),
    history_approvals: z.array(z.strictObject({
      guest_id: uuid, prior_job_id: uuid.nullable(), reason, history_version: historyVersion,
    })).max(500).default([]),
  }).refine((input) => Object.keys(input.fingerprints).length === input.guest_ids.length &&
    input.guest_ids.every((id) => Object.hasOwn(input.fingerprints, id)) &&
    new Set(input.history_approvals.map((approval) => approval.guest_id)).size === input.history_approvals.length &&
    input.history_approvals.every((approval) => input.guest_ids.includes(approval.guest_id))) }),
  z.strictObject({ action: z.literal("review"), input: z.strictObject({ job_id: uuid, reason, fingerprint, history_version: historyVersion }) }),
  z.strictObject({ action: z.literal("confirm"), input: z.strictObject({ job_id: uuid, reason }) }),
  z.strictObject({ action: z.literal("resend"), input: z.strictObject({ job_id: uuid, reason, request_id: uuid, fingerprint, history_version: historyVersion }) }),
  ...(["pause", "resume", "cancel", "disconnect", "end"] as const).map((action) =>
    z.strictObject({ action: z.literal(action), input: empty })),
]);

const workerActions = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("poll"), input: empty }),
  z.strictObject({ action: z.literal("claim"), input: empty }),
  z.strictObject({ action: z.literal("shutdown"), input: empty }),
  z.strictObject({ action: z.literal("heartbeat"), input: z.strictObject({
    connection: z.enum(["connecting", "open", "closed", "restricted"]),
    phone: phone.optional(),
    qr: z.string().max(80000).regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).nullable().optional(),
    qr_expires_at: z.iso.datetime({ offset: true }).nullable().optional(),
    offline_ready: z.boolean().optional(),
  }).refine((input) => !input.qr || (input.connection === "connecting" &&
    input.qr_expires_at && Date.parse(input.qr_expires_at) > Date.now() &&
    Date.parse(input.qr_expires_at) <= Date.now() + 120_000)) }),
  z.strictObject({ action: z.literal("result"), input: z.strictObject({
    attempt_id: uuid, message_id: z.string().min(1).max(128),
    outcome: z.enum(["unknown", "failed"]), reason: z.string().max(1000).optional(),
  }) }),
  z.strictObject({ action: z.literal("evidence"), input: z.strictObject({
    attempt_id: uuid.optional(), message_id: z.string().min(1).max(128),
    phone, status: z.enum(["sent", "delivered", "read"]),
  }) }),
  z.strictObject({ action: z.literal("stop"), input: z.strictObject({
    phone: phone.optional(), unresolved: z.boolean().optional(),
    identity: z.string().min(1).max(160).optional(),
    resolved_identity: z.string().min(1).max(160).optional(),
    kind: z.enum(["ciphertext", "stop"]).optional(),
    non_stop: z.boolean().optional(),
    out_of_scope: z.boolean().optional(),
    pn: z.string().regex(/^[1-9][0-9]{5,14}$/).optional(),
  }).refine((input) => {
    if (input.out_of_scope !== undefined || input.pn !== undefined) {
      return input.out_of_scope === true && Boolean(input.resolved_identity) &&
        Boolean(input.pn && !input.pn.startsWith("628")) &&
        input.phone === undefined && input.identity === undefined &&
        input.unresolved === undefined && input.non_stop === undefined && input.kind === undefined;
    }
    if (input.non_stop === true) {
      return Boolean(input.resolved_identity) && !input.phone && !input.identity &&
        !input.unresolved && input.kind !== "stop";
    }
    if (input.unresolved === true) {
      return Boolean(input.identity) && !input.phone && !input.resolved_identity;
    }
    return Boolean(input.phone) && !input.identity && input.kind !== "ciphertext";
  }) }),
  z.strictObject({ action: z.literal("terminate_ack"), input: z.strictObject({
    session_id: uuid, command_version: z.number().int().min(1),
    logout: z.boolean(), cleanup: z.boolean(),
    no_device: z.boolean().optional(),
  }).refine((input) => input.no_device !== true || (input.cleanup && !input.logout)) }),
]);

export const workerCommandSchema = z.strictObject({
  run_id: uuid, action: z.string(), input: z.record(z.string(), z.unknown()),
}).transform((value, ctx) => {
  const parsed = workerActions.safeParse({ action: value.action, input: value.input });
  if (!parsed.success) {
    ctx.addIssue({ code: "custom", message: "Perintah worker tidak valid." });
    return z.NEVER;
  }
  return { ...parsed.data, run_id: value.run_id };
});
export const invitationIdSchema = uuid;
