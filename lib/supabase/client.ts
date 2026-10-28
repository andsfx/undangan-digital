/**
 * Supabase browser client — hanya boleh dipakai komponen client ("use client").
 *
 * Anon key memang publik; RLS yang membatasi akses data.
 */
import { createBrowserClient as createSupabaseBrowserClient } from "@supabase/ssr";

export function createClient() {
  if (typeof window === "undefined") {
    throw new Error(
      "lib/supabase/client.ts hanya untuk browser. Di server pakai lib/supabase/server.ts.",
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL belum diisi");
  }
  if (!anonKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY belum diisi");
  }

  return createSupabaseBrowserClient(url, anonKey);
}
