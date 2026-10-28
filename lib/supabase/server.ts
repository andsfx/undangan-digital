/**
 * Supabase server client — memakai anon key + cookie sesi user.
 *
 * Dipakai Server Component, Server Action, dan Route Handler. RLS berjalan
 * sebagai user yang login (bukan service role), jadi semua query dashboard
 * otomatis dibatasi `is_member`.
 *
 * Setiap request membuat klien baru: cookie store terikat ke request tersebut.
 */
import { cookies } from "next/headers";
import { createServerClient as createSupabaseServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Tipe klien yang dikembalikan `createServerClient()`, untuk helper yang
 * menerima klien sebagai parameter (mis. query slug bersama).
 */
export type ServerSupabaseClient = SupabaseClient;

export async function createServerClient() {
  const cookieStore = await cookies();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL belum diisi");
  }
  if (!anonKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY belum diisi");
  }

  return createSupabaseServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Component tidak boleh menulis cookie. Refresh token tetap
          // ditangani middleware, jadi kegagalan di sini aman diabaikan.
        }
      },
    },
  });
}
