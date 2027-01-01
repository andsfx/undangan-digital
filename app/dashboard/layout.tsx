import { headers } from "next/headers";
import { signOut } from "@/lib/auth/actions";
import { isCurrentUserSuperadmin, requireUser } from "@/lib/dashboard/guard";
import { TopNav } from "./top-nav";
import "./dashboard.css";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const nextPath = (await headers()).get("x-dashboard-path") ?? "/dashboard";
  const user = await requireUser(nextPath);
  const superadmin = await isCurrentUserSuperadmin();

  return (
    <div className="owner-surface min-h-dvh">
      <a href="#dashboard-main" className="bp-skip-link">
        Langsung ke konten
      </a>
      <header className="bp-on-dark border-b-2 border-[var(--bp-gold)] bg-[var(--bp-deep)] bg-[repeating-linear-gradient(90deg,transparent_0px,transparent_11px,rgba(255,255,255,0.025)_11px,rgba(255,255,255,0.025)_12px)] pt-[env(safe-area-inset-top,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] text-[var(--bp-paper)]">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:gap-4 sm:px-5 sm:py-2.5">
          <TopNav superadmin={superadmin} />
          <div className="flex shrink-0 items-center gap-2 text-sm sm:gap-3">
            <span className="hidden max-w-[16rem] truncate text-[var(--bp-light)] sm:inline">
              {user.email}
            </span>
            <form action={signOut}>
              <button
                type="submit"
                className="bp-button bp-button--ghost-light min-h-11 px-3 sm:px-4"
              >
                Keluar
              </button>
            </form>
          </div>
        </div>
      </header>
      <main id="dashboard-main" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-5 sm:py-8">{children}</main>
    </div>
  );
}
