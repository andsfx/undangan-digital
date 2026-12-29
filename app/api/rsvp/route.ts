import { NextResponse, type NextRequest } from "next/server";
import { getClientIp, getIpHashSalt, hashIp } from "@/lib/http/ip";
import { checkRateLimitDistributed } from "@/lib/http/rate-limit";
import { rsvpBodySchema, saveRsvp } from "@/lib/invitation/rsvp-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT_WINDOW_MS = 10 * 60_000;

function fail(code: string, status: number) {
  return NextResponse.json({ ok: false, code }, { status });
}

export async function POST(request: NextRequest) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return fail("invalid", 400);
  }

  const parsed = rsvpBodySchema.safeParse(payload);
  if (!parsed.success) return fail("invalid", 400);

  const { guest } = parsed.data;

  const salt = getIpHashSalt();
  let ipHash: string | null = null;
  if (!salt) {
    console.error("[rsvp] IP_HASH_SALT belum diisi");
    if (process.env.NODE_ENV === "production") {
      return fail("server", 500);
    }
  } else {
    ipHash = hashIp(getClientIp(request), salt);
    const limit = await checkRateLimitDistributed({
      key: `rsvp:${ipHash}:${guest}`,
      limit: 10,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });
    if (!limit.allowed) return fail("rate_limited", 429);
  }

  try {
    const code = await saveRsvp(parsed.data, ipHash);
    if (code === "ok") return NextResponse.json({ ok: true });
    if (code === "not_found") return fail(code, 404);
    if (code === "deadline" || code === "closed") return fail(code, 403);
    return fail(code, 400);
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "unknown";
    console.error("[rsvp] gagal menyimpan jawaban:", code);
    return fail("server", 500);
  }
}
