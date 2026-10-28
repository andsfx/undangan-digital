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
    <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-semibold tracking-tight">Masuk</h1>
      <p className="mt-1 mb-6 text-sm text-neutral-600">
        Kelola undangan pernikahan Anda.
      </p>
      {error ? (
        <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      <LoginForm next={next} />
    </div>
  );
}
