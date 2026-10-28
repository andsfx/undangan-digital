/**
 * Supabase admin client — SERVER ONLY.
 *
 * File ini memakai `SUPABASE_SERVICE_ROLE_KEY` yang menembus RLS. Jangan pernah
 * mengimpor file ini dari komponen client ("use client"), dan jangan pernah
 * memberi prefix `NEXT_PUBLIC_` pada service key.
 *
 * Tidak memakai paket `server-only`: Next.js hanya memasang paket itu bila
 * diminta, dan proyek ini tidak menambah dependency. Sebagai gantinya ada guard
 * runtime di bawah yang melempar error bila modul ini sampai dieksekusi di
 * browser (mis. karena kesalahan impor).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function createAdminClient(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error(
      "lib/supabase/admin.ts hanya boleh dipakai di server (service role key tidak boleh sampai ke browser).",
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL belum diisi");
  }
  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY belum diisi");
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
