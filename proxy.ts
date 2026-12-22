import { NextResponse, type NextRequest } from "next/server";
import { hasAuthCookie, updateSession } from "@/lib/supabase/middleware";

/**
 * Header noindex untuk halaman undangan.
 *
 * `next.config` headers() tidak dipakai: pola path-to-regexp `/:invitation`
 * ikut menangkap `/dashboard` dan route satu segmen lain. Middleware memakai
 * daftar prefix yang dikecualikan supaya dashboard/login/API/aset tidak pernah
 * mendapat `X-Robots-Tag`.
 */
const EXCLUDED_PREFIXES = [
  "/dashboard",
  "/login",
  "/register",
  "/reset-password",
  "/update-password",
  "/auth",
  "/api",
  "/_next",
  "/privasi",
  "/opengraph-image",
  "/twitter-image",
];

/** Route yang butuh sesi Supabase (refresh token di middleware). */
const AUTH_PREFIXES = [
  "/dashboard",
  "/login",
  "/register",
  "/reset-password",
  "/update-password",
  "/auth",
];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  request.headers.set("x-dashboard-path", pathname);

  // Halaman undangan publik dan `/api/*` tidak menyentuh Supabase Auth sama
  // sekali; tanpa cookie sesi pun jangan buat klien.
  const needsSession = matchesPrefix(pathname, AUTH_PREFIXES) && hasAuthCookie(request);
  const response = needsSession ? await updateSession(request) : NextResponse.next({ request });

  if (pathname === "/" || matchesPrefix(pathname, EXCLUDED_PREFIXES)) {
    return response;
  }

  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
}

export const config = {
  // Lewati aset statis (path dengan ekstensi file) dan internal Next.
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
