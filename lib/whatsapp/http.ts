import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { invitationIdSchema, ownerCommandSchema, workerCommandSchema, workerTokenSchema } from "./protocol";

type UserClient = Pick<SupabaseClient, "auth" | "from">;
type RpcClient = Pick<SupabaseClient, "rpc">;
type OwnerDependencies = { client: () => Promise<UserClient>; rpcClient: () => RpcClient; siteUrl: () => string };
type WorkerDependencies = { client: () => RpcClient; siteUrl: () => string };
type Context = { params: Promise<{ invitationId: string }> };

// Allow 500 history approvals, including 1000-character reasons escaped in JSON.
const OWNER_BODY_LIMIT = 4 * 1024 * 1024;
const WORKER_BODY_LIMIT = 96 * 1024;

const messages: Record<string, string> = {
  forbidden: "Kontrol WhatsApp hanya tersedia bagi pemilik undangan.",
  unauthorized: "Masuk kembali untuk melanjutkan.",
  invalid: "Periksa kembali data yang dikirim.",
  preview_changed: "Data berubah sejak pratinjau. Periksa pesan terbaru sebelum melanjutkan.",
  storage_unavailable: "Layanan antrean belum tersedia. Coba lagi setelah konfigurasi database diperiksa.",
  request_too_large: "Data permintaan terlalu besar.",
  invalid_origin: "Permintaan harus berasal dari dashboard yang sama.",
  invalid_site_url: "Alamat publik undangan belum dikonfigurasi dengan benar.",
  site_url_unavailable: "Alamat publik undangan belum tersedia. Antrean ditahan sampai konfigurasi diperbaiki.",
  base_url_changed: "Alamat publik undangan berubah. Periksa kembali pesan dan tautan sebelum melanjutkan.",
  session_changed: "Sesi WhatsApp berubah. Muat ulang status sebelum mengirim.",
  sender_changed: "Nomor pengirim berubah. Periksa dan verifikasi nomor terbaru.",
  session_not_ready: "Hubungkan WhatsApp dan verifikasi nomor pengirim sebelum mengirim.",
  worker_unavailable: "Worker VPS belum siap. Tunggu koneksi pulih lalu muat ulang status.",
  unresolved_stop: "Ada balasan yang perlu diperiksa sebelum pengiriman dilanjutkan.",
  in_flight: "Satu pesan masih diproses. Tunggu hasilnya sebelum memulai pengiriman berikutnya.",
  queue_has_other_jobs: "Masih ada pesan lain dalam antrean. Selesaikan atau batalkan antrean tersebut terlebih dahulu.",
  selection_blocked: "Sebagian tamu belum dapat dikirimi. Periksa izin, nomor, dan konflik pada pilihan.",
  history_approval_required: "Periksa riwayat dan setujui pengiriman ulang untuk tamu yang sudah pernah diproses.",
  history_changed: "Riwayat pengiriman berubah. Periksa kembali sebelum menyetujui pengiriman ulang.",
  request_conflict: "Permintaan pengiriman ini sudah dipakai untuk pilihan lain. Muat ulang status.",
};

export function pilotResponse(data: unknown, status = 200): Response {
  return Response.json(data, {
    status, headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "Pragma": "no-cache",
      "Vary": "Cookie, Authorization",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function failure(code: string, status: number): Response {
  return pilotResponse({ ok: false, code, message: messages[code] ?? "Perintah belum dapat dijalankan. Periksa status pilot." }, status);
}

/** Cap bytes while reading, including chunked bodies with no Content-Length. */
async function readBody(request: Request, limit: number): Promise<unknown | Response> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return failure("invalid", 415);
  }
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > limit) return failure("request_too_large", 413);
  if (!request.body) return failure("invalid", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      total += chunk.value.length;
      if (total > limit) {
        await reader.cancel();
        return failure("request_too_large", 413);
      }
      chunks.push(chunk.value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return failure("invalid", 400);
  } finally {
    reader.releaseLock();
  }
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site") return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch { return false; }
}

/** A server setting determines links; the browser and scoped worker cannot replace it. */
export function publicInvitationUrl(raw: string): string {
  const url = new URL(raw);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("invalid_site_url");
  }
  return url.origin;
}

export function hashWorkerToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function trustedSiteUrl(setting: () => string): string {
  try { return publicInvitationUrl(setting()); }
  // Let the database hold work while keeping STOP and termination available.
  catch { return ""; }
}

function rpcResponse(data: unknown): Response {
  if (!data || typeof data !== "object" || !("ok" in data)) return failure("storage_unavailable", 503);
  const result = data as Record<string, unknown>;
  if (result.ok === false) {
    const code = typeof result.code === "string" ? result.code : "invalid";
    const status = ["forbidden", "revoked", "expired", "invalid_token"].includes(code) ? 403 : 409;
    return pilotResponse({ ...result, message: messages[code] ?? "Perintah belum dapat dijalankan. Periksa status pilot." }, status);
  }
  return pilotResponse(result);
}

export function createOwnerHandlers(deps: OwnerDependencies) {
  async function authorize(invitationId: string) {
    if (!invitationIdSchema.safeParse(invitationId).success) return failure("invalid", 400);
    const client = await deps.client();
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user) return failure("unauthorized", 401);
    const { data: invitation, error } = await client.from("invitations")
      .select("id, owner_id").eq("id", invitationId).eq("owner_id", auth.user.id).maybeSingle();
    // Defense in depth: never trust synthetic membership or admin privileges.
    if (error || !invitation || invitation.owner_id !== auth.user.id) return failure("forbidden", 403);
    return { ownerId: auth.user.id };
  }

  return {
    GET: async (_request: Request, context: Context) => {
      try {
        const { invitationId } = await context.params;
        const access = await authorize(invitationId);
        if (access instanceof Response) return access;
        const { data, error } = await deps.rpcClient().rpc("wa_owner", {
          p_invitation: invitationId, p_owner_id: access.ownerId, p_action: "status", p_input: { site_url: trustedSiteUrl(deps.siteUrl) },
        });
        if (error) return failure("storage_unavailable", 503);
        return rpcResponse(data);
      } catch { return failure("storage_unavailable", 503); }
    },
    POST: async (request: Request, context: Context) => {
      if (!sameOrigin(request)) return failure("invalid_origin", 403);
      try {
        const { invitationId } = await context.params;
        const access = await authorize(invitationId);
        if (access instanceof Response) return access;
        const body = await readBody(request, OWNER_BODY_LIMIT);
        if (body instanceof Response) return body;
        const parsed = ownerCommandSchema.safeParse(body);
        if (!parsed.success) return failure("invalid", 400);
        const command = parsed.data;
        let input: Record<string, unknown> = { ...command.input, site_url: trustedSiteUrl(deps.siteUrl) };
        if (command.action === "connect") {
          input = { token_hash: hashWorkerToken(command.input.token), site_url: input.site_url };
        }
        const { data, error } = await deps.rpcClient().rpc(command.action === "send" ? "wa_send" : "wa_owner", {
          p_invitation: invitationId, p_owner_id: access.ownerId,
          ...(command.action === "send" ? {} : { p_action: command.action }), p_input: input,
        });
        if (error) return failure("storage_unavailable", 503);
        if (command.action === "connect" && data?.ok === true) {
          return pilotResponse({ ...data, token: command.input.token });
        }
        return rpcResponse(data);
      } catch { return failure("storage_unavailable", 503); }
    },
  };
}

export function createWorkerHandler(deps: WorkerDependencies) {
  return async (request: Request) => {
    const authorization = request.headers.get("authorization");
    const token = authorization?.match(/^Bearer ([A-Za-z0-9_-]+)$/)?.[1];
    if (!token || !workerTokenSchema.safeParse(token).success) return failure("invalid_token", 401);
    try {
      const body = await readBody(request, WORKER_BODY_LIMIT);
      if (body instanceof Response) return body;
      const parsed = workerCommandSchema.safeParse(body);
      if (!parsed.success) return failure("invalid", 400);
      const { run_id, action, input } = parsed.data;
      const trustedInput = action === "poll" || action === "claim"
        ? { ...input, site_url: trustedSiteUrl(deps.siteUrl) } : input;
      const { data, error } = await deps.client().rpc("wa_worker", {
        p_token_hash: hashWorkerToken(token), p_run: run_id, p_action: action, p_input: trustedInput,
      });
      if (error) return failure("storage_unavailable", 503);
      return rpcResponse(data);
    } catch { return failure("storage_unavailable", 503); }
  };
}
