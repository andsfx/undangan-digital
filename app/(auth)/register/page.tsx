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
    <div>
      <h1 className="auth-title">Daftar</h1>
      <p className="auth-lede">
        Buat akun untuk mengelola undangan Anda.
      </p>
      <RegisterForm next={next} />
    </div>
  );
}
