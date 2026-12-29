import type { Metadata } from "next";
import { safeNextPath } from "@/lib/auth/next-path";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk — Undangan Pernikahan" };

const ERRORS: Record<string, string> = {
  link: "Tautan masuk tidak valid atau sudah kedaluwarsa. Silakan masuk kembali.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const error = params.error ? ERRORS[params.error] : undefined;

  return (
    <div>
      <h1 className="auth-title">Masuk</h1>
      <p className="auth-lede">
        Kelola undangan pernikahan Anda.
      </p>
      {error ? (
        <p role="alert" className="mb-4 rounded-lg border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]">
          {error}
        </p>
      ) : null}
      <LoginForm next={next} />
    </div>
  );
}
