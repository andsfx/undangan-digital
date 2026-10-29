import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import { UpdatePasswordForm } from "./update-password-form";

export default async function UpdatePasswordPage() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=%2Fupdate-password");
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="auth-title">Password baru</h1>
        <p className="auth-lede">
          Masukkan password baru untuk akun {user.email ?? "Anda"}.
        </p>
      </div>
      <UpdatePasswordForm />
    </div>
  );
}
