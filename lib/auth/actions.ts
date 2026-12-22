"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { AuthFormState } from "@/lib/auth/form-state";
import { checkAuthRateLimits } from "@/lib/auth/rate-limit";
import { safeNextPath } from "@/lib/auth/next-path";
import { getClientIpFromHeaders, getIpHashSalt, hashIp } from "@/lib/http/ip";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Email tidak valid." }));

// Login tidak memaksa panjang password: akun lama mungkin dibuat sebelum
// aturan ini ada, dan pesan "password terlalu pendek" membocorkan kebijakan.
const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

const registerSchema = z.object({
  email: emailSchema,
  // Supabase (bcrypt) memotong di 72 byte; tolak lebih awal agar tidak diam-diam.
  password: z.string().min(8, "Password minimal 8 karakter.").max(72, "Password maksimal 72 karakter."),
});

const resetSchema = z.object({ email: emailSchema });

const GENERIC_LOGIN_ERROR = "Email atau password salah.";
const GENERIC_REGISTER_ERROR = "Pendaftaran gagal. Coba lagi beberapa saat lagi.";
const GENERIC_RESET_MESSAGE = "Jika email terdaftar, tautan reset password sudah dikirim.";
const RATE_LIMIT_ERROR = "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.";

/**
 * IP klien di-hash dengan salt sebelum dipakai sebagai key rate limit;
 * IP mentah tidak pernah disimpan.
 */
async function currentIpHash(): Promise<string> {
  const headerStore = await headers();
  const ip = getClientIpFromHeaders(headerStore);
  return hashIp(ip, getIpHashSalt() ?? "vowed-fallback-salt");
}

/**
 * Kontrol akses pendaftaran publik.
 * - `REGISTRATION_DISABLED=true` menutup pendaftaran baru sepenuhnya.
 * - `REGISTRATION_ALLOWLIST_EMAILS=a@x.com,b@x.com` membatasi pendaftaran hanya
 *   untuk daftar email tertentu (berguna selama fase privat sebelum SaaS publik).
 */
function isRegistrationAllowed(email: string): boolean {
  if (process.env.REGISTRATION_DISABLED === "true") return false;

  const rawAllowlist = process.env.REGISTRATION_ALLOWLIST_EMAILS;
  if (!rawAllowlist || rawAllowlist.trim().length === 0) return true;

  const allowed = new Set(
    rawAllowlist
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
  return allowed.has(email.toLowerCase());
}

/** Origin untuk tautan email; env diutamakan agar tidak bisa dipalsukan header. */
async function siteOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_BASE_URL;
  if (configured) return configured.replace(/\/+$/, "");

  const headerStore = await headers();
  const origin = headerStore.get("origin");
  if (origin) return origin;
  return "http://localhost:3000";
}

export async function signIn(_prevState: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: GENERIC_LOGIN_ERROR };

  const allowed = await checkAuthRateLimits(
    "login",
    parsed.data.email,
    await currentIpHash(),
  );
  if (!allowed) return { error: RATE_LIMIT_ERROR };

  const supabase = await createServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: GENERIC_LOGIN_ERROR };

  redirect(safeNextPath(formData.get("next")));
}

export async function signUp(_prevState: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = registerSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Email atau password tidak valid." };
  }

  if (!isRegistrationAllowed(parsed.data.email)) {
    return { error: "Pendaftaran akun baru saat ini dibatasi untuk pengguna undangan." };
  }

  const allowed = await checkAuthRateLimits(
    "register",
    parsed.data.email,
    await currentIpHash(),
  );
  if (!allowed) return { error: RATE_LIMIT_ERROR };

  const next = safeNextPath(formData.get("next"));

  // Akun dibuat lewat admin API dengan email sudah dikonfirmasi: tidak ada
  // langkah aktivasi, terlepas dari setelan "Confirm email" di Supabase.
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    ...parsed.data,
    email_confirm: true,
  });

  // Jangan bedakan "email sudah dipakai" dari kegagalan lain.
  if (error) return { error: GENERIC_REGISTER_ERROR };

  // Masuk langsung setelah akun dibuat.
  const supabase = await createServerClient();
  const { error: signInError } = await supabase.auth.signInWithPassword(parsed.data);
  if (signInError) {
    // Akun tanpa sesi akan memblokir pendaftaran ulang dengan email yang sama.
    if (data.user) await admin.auth.admin.deleteUser(data.user.id);
    return { error: GENERIC_REGISTER_ERROR };
  }

  redirect(next);
}

export async function requestPasswordReset(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = resetSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: "Masukkan email yang valid." };

  const allowed = await checkAuthRateLimits(
    "reset",
    parsed.data.email,
    await currentIpHash(),
  );
  if (!allowed) return { error: RATE_LIMIT_ERROR };

  const supabase = await createServerClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteOrigin()}/auth/callback?next=${encodeURIComponent("/update-password")}`,
  });

  // Selalu balas pesan yang sama, apa pun hasilnya.
  return { message: GENERIC_RESET_MESSAGE };
}

const updatePasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Password minimal 8 karakter.")
      .max(72, "Password maksimal 72 karakter."),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    message: "Konfirmasi password tidak sama.",
    path: ["confirm"],
  });

export async function updatePassword(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = updatePasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Password tidak valid." };
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi tidak ditemukan. Minta tautan reset baru." };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { error: "Gagal memperbarui password. Coba lagi." };
  }

  redirect("/dashboard");
}

export async function signOut(): Promise<void> {
  const supabase = await createServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
