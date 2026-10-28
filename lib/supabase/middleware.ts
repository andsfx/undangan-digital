/**
 * Refresh sesi Supabase di middleware.
 *
 * Server Component tidak bisa menulis cookie, jadi token yang hampir
 * kedaluwarsa harus di-refresh di sini: `getUser()` memvalidasi JWT ke Supabase
 * Auth dan menulis cookie baru ke response bila perlu.
 *
 * `updateSession` hanya boleh dipanggil untuk route yang memang butuh sesi;
 * halaman undangan publik tidak boleh membayar round-trip auth.
 */
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Cookie sesi: `sb-<project-ref>-auth-token` plus chunk `.0`, `.1`, ... */
export const AUTH_COOKIE_PATTERN = /^sb-.*-auth-token(\.\d+)?$/;

export function hasAuthCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some((cookie) => AUTH_COOKIE_PATTERN.test(cookie.name));
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Tanpa kredensial, jangan bikin middleware melempar 500 untuk semua route.
  if (!url || !anonKey) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        // Cookie harus terlihat oleh handler di request yang sama ...
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        // ... dan ikut terkirim ke browser lewat response baru.
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // Wajib: memicu refresh token dan penulisan cookie. Jangan pakai
  // `getSession()` di server — isinya belum divalidasi.
  await supabase.auth.getUser();

  return response;
}
