import { headers } from "next/headers";
import { signOut } from "@/lib/auth/actions";
import { isCurrentUserSuperadmin, requireUser } from "@/lib/dashboard/guard";
import { TopNav } from "./top-nav";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const nextPath = (await headers()).get("x-dashboard-path") ?? "/dashboard";
  const user = await requireUser(nextPath);
  const superadmin = await isCurrentUserSuperadmin();

  return (
    <div className="owner-surface min-h-screen">
      <header className="border-b border-[var(--bp-line)] bg-[var(--bp-paper-bright)]">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:gap-4 sm:px-5 sm:py-3">
          <TopNav superadmin={superadmin} />
          <div className="flex shrink-0 items-center gap-2 text-sm sm:gap-3">
            <span className="hidden max-w-[16rem] truncate text-[var(--bp-muted)] sm:inline">
              {user.email}
            </span>
            <form action={signOut}>
              <button
                type="submit"
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--bp-line-strong)] px-3 font-medium text-[var(--bp-ink)] transition hover:border-[var(--bp-ink)] hover:bg-[var(--bp-stub)] sm:px-4"
              >
                Keluar
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-5 sm:py-8">{children}</main>
    </div>
  );
}
