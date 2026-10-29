import Link from "next/link";
import { Cormorant_Garamond } from "next/font/google";
import { signOut } from "@/lib/auth/actions";
import { requireUser } from "@/lib/dashboard/guard";

const previewDisplay = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-cormorant",
  display: "swap",
});

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/dashboard");

  return (
    <div className={`${previewDisplay.variable} min-h-screen bg-neutral-50 text-neutral-900`}>
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4 px-5 py-3">
          <nav aria-label="Navigasi dashboard" className="flex items-center gap-4">
            <Link href="/dashboard" className="font-semibold tracking-tight">
              Undangan Saya
            </Link>
            <Link
              href="/dashboard/vendors"
              className="py-1 text-sm font-medium text-neutral-600 underline underline-offset-4 hover:text-neutral-900"
            >
              Vendor
            </Link>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden max-w-[16rem] truncate text-neutral-500 sm:inline">
              {user.email}
            </span>
            <form action={signOut}>
              <button
                type="submit"
                className="rounded-lg border border-neutral-300 px-3 py-1.5 font-medium text-neutral-700 transition hover:bg-neutral-100"
              >
                Keluar
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl px-5 py-8">{children}</main>
    </div>
  );
}
