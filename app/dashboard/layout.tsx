import Link from "next/link";
import { headers } from "next/headers";
import { signOut } from "@/lib/auth/actions";
import { isCurrentUserSuperadmin, requireUser } from "@/lib/dashboard/guard";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const nextPath = (await headers()).get("x-dashboard-path") ?? "/dashboard";
  const user = await requireUser(nextPath);
  const superadmin = await isCurrentUserSuperadmin();

  return (
    <div className="owner-surface min-h-screen">
      <header className="border-b border-[var(--bp-line)] bg-[var(--bp-paper-bright)]">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-3">
          <nav aria-label="Navigasi dashboard" className="flex min-w-0 items-center gap-5">
            <Link
              href="/dashboard"
              className="inline-flex min-h-11 shrink-0 items-center font-[family-name:var(--font-display)] text-2xl leading-none tracking-[-0.02em]"
            >
              Undangan<span className="text-[var(--bp-teal)]">.</span>
            </Link>
            <Link
              href="/dashboard"
              className="hidden min-h-11 items-center text-sm font-medium text-[var(--bp-muted)] underline-offset-4 hover:text-[var(--bp-ink)] hover:underline sm:inline-flex"
            >
              Undangan saya
            </Link>
            <Link
              href="/dashboard/vendors"
              className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--bp-muted)] underline-offset-4 hover:text-[var(--bp-ink)] hover:underline"
            >
              Vendor
            </Link>
            {superadmin ? (
              <Link
                href="/dashboard/admin"
                className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--bp-muted)] underline-offset-4 hover:text-[var(--bp-ink)] hover:underline"
              >
                Admin
              </Link>
            ) : null}
          </nav>
          <div className="flex min-w-0 items-center gap-3 text-sm">
            <span className="hidden max-w-[16rem] truncate text-[var(--bp-muted)] sm:inline">
              {user.email}
            </span>
            <form action={signOut}>
              <button
                type="submit"
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--bp-line-strong)] px-4 font-medium text-[var(--bp-ink)] transition hover:border-[var(--bp-ink)] hover:bg-[var(--bp-stub)]"
              >
                Keluar
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-5 py-8">{children}</main>
    </div>
  );
}
