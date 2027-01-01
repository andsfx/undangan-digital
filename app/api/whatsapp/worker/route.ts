import { createWorkerHandler } from "@/lib/whatsapp/http";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDashboardBaseUrl } from "@/lib/dashboard/url";

export const runtime = "nodejs";
export const POST = createWorkerHandler({ client: createAdminClient, siteUrl: getDashboardBaseUrl });
