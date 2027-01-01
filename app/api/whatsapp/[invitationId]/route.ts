import { createOwnerHandlers } from "@/lib/whatsapp/http";
import { createServerClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDashboardBaseUrl } from "@/lib/dashboard/url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handlers = createOwnerHandlers({ client: createServerClient, rpcClient: createAdminClient, siteUrl: getDashboardBaseUrl });
export const GET = handlers.GET;
export const POST = handlers.POST;
