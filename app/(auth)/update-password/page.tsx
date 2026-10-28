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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Password baru</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Masukkan password baru untuk akun {user.email ?? "Anda"}.
        </p>
      </div>
      <UpdatePasswordForm />
    </div>
  );
}
