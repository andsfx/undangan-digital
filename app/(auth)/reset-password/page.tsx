import type { Metadata } from "next";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Reset Password — Undangan Pernikahan" };

export default function ResetPasswordPage() {
  return (
    <div>
      <h1 className="auth-title">Reset password</h1>
      <p className="auth-lede">
        Masukkan email akun Anda. Kami kirim tautan untuk mengatur ulang password.
      </p>
      <ResetPasswordForm />
    </div>
  );
}
