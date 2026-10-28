"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { AuthFormState } from "@/lib/auth/form-state";
import { safeNextPath } from "@/lib/auth/next-path";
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

  const next = safeNextPath(formData.get("next"));
  const supabase = await createServerClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: {
      emailRedirectTo: `${await siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  // Jangan bedakan "email sudah dipakai" dari kegagalan lain.
  if (error) return { error: GENERIC_REGISTER_ERROR };

  // Konfirmasi email dimatikan: Supabase langsung memberi sesi.
  if (data.session) redirect(next);

  return { message: "Pendaftaran berhasil. Cek email untuk mengonfirmasi akun." };
}

export async function requestPasswordReset(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = resetSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: "Masukkan email yang valid." };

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
