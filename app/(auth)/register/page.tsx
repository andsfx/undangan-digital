import type { Metadata } from "next";
import { safeNextPath } from "@/lib/auth/next-path";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Daftar — Undangan Pernikahan" };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(params.next);

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-semibold tracking-tight">Daftar</h1>
      <p className="mt-1 mb-6 text-sm text-neutral-600">
        Buat akun untuk mengelola undangan Anda.
      </p>
      <RegisterForm next={next} />
    </div>
  );
}
