import type { Metadata } from "next";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Reset Password — Undangan Pernikahan" };

export default function ResetPasswordPage() {
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-semibold tracking-tight">Reset password</h1>
      <p className="mt-1 mb-6 text-sm text-neutral-600">
        Masukkan email akun Anda. Kami kirim tautan untuk mengatur ulang password.
      </p>
      <ResetPasswordForm />
    </div>
  );
}
