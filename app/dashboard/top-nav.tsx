"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface TopNavLink {
  href: string;
  label: string;
  isActive: (pathname: string) => boolean;
  preview?: boolean;
}

const LINKS: TopNavLink[] = [
  {
    href: "/dashboard",
    label: "Undangan saya",
    isActive: (pathname) =>
      pathname === "/dashboard" ||
      (pathname.startsWith("/dashboard/") &&
        !pathname.startsWith("/dashboard/vendors") &&
        !pathname.startsWith("/dashboard/admin") &&
        !pathname.startsWith("/dashboard/invite")),
  },
  {
    href: "/dashboard/vendors",
    label: "Vendor",
    preview: true,
    isActive: (pathname) => pathname === "/dashboard/vendors" || pathname.startsWith("/dashboard/vendors/"),
  },
  {
    href: "/dashboard/admin",
    label: "Admin",
    isActive: (pathname) => pathname === "/dashboard/admin" || pathname.startsWith("/dashboard/admin/"),
  },
];

export function TopNav({ superadmin }: { superadmin: boolean }) {
  const pathname = usePathname() ?? "/dashboard";
  const links = LINKS.filter((link) => link.href !== "/dashboard/admin" || superadmin);

  return (
    <nav
      aria-label="Navigasi dashboard"
      className="flex min-w-0 flex-1 items-center gap-1 sm:gap-5"
    >
      <Link
        href="/dashboard"
        className="inline-flex min-h-11 shrink-0 items-center font-[family-name:var(--font-display)] text-2xl font-semibold leading-none tracking-[-0.01em] text-[var(--bp-paper)]"
      >
        Vowed<span className="text-[var(--bp-gold)]">.</span>
      </Link>
      <ul className="flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] sm:gap-3 [&::-webkit-scrollbar]:hidden">
        {links.map((link) => {
          const active = link.isActive(pathname);
          return (
            <li key={link.href} className="shrink-0">
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`relative inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap px-1.5 text-xs font-medium transition-colors duration-150 sm:px-2 sm:text-sm ${
                  active
                    ? "text-[var(--bp-paper)]"
                    : "text-[rgba(246,245,241,0.78)] hover:text-[var(--bp-paper)]"
                }`}
              >
                {link.label}
                {link.preview ? (
                  <span className="hidden rounded-full border border-[rgba(184,150,90,0.55)] bg-[rgba(184,150,90,0.12)] px-1.5 py-0.5 font-[family-name:var(--font-code)] text-[0.5625rem] uppercase leading-none tracking-[0.08em] text-[var(--bp-sage)] sm:inline-block">
                    Pratinjau
                  </span>
                ) : null}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-1.5 bottom-1 h-0.5 rounded-full transition-colors duration-150 sm:inset-x-2 ${
                    active ? "bg-[var(--bp-gold)]" : "bg-transparent"
                  }`}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
