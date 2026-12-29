"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MemberRole } from "@/lib/dashboard/guard";

const TAB_GROUPS: {
  label: string;
  tabs: { segment: string; label: string; ownerOnly?: boolean }[];
}[] = [
  {
    label: "Undangan",
    tabs: [
      { segment: "", label: "Ringkasan" },
      { segment: "/edit", label: "Editor" },
      { segment: "/events", label: "Acara" },
      { segment: "/team", label: "Tim", ownerOnly: true },
    ],
  },
  {
    label: "Tampilan",
    tabs: [
      { segment: "/theme", label: "Tema" },
      { segment: "/media", label: "Galeri" },
      { segment: "/gifts", label: "Hadiah" },
    ],
  },
  {
    label: "Tamu",
    tabs: [
      { segment: "/guests", label: "Tamu" },
      { segment: "/rsvp", label: "RSVP" },
      { segment: "/wishes", label: "Ucapan" },
    ],
  },
];

export function InvitationTabs({
  invitationId,
  role,
  pendingWishes = 0,
}: {
  invitationId: string;
  role: MemberRole;
  pendingWishes?: number;
}) {
  const pathname = usePathname();
  const navRef = useRef<HTMLDivElement | null>(null);
  const base = `/dashboard/${invitationId}`;
  const [overflowRight, setOverflowRight] = useState(false);

  // Tab Tim mengelola akses antar-akun, jadi hanya pemilik yang melihatnya.
  const groups = TAB_GROUPS.map((group) => ({
    ...group,
    tabs: group.tabs.filter((tab) => tab.ownerOnly !== true || role === "owner"),
  })).filter((group) => group.tabs.length > 0);

  const updateOverflow = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;
    setOverflowRight(nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    updateOverflow();
    nav.addEventListener("scroll", updateOverflow, { passive: true });
    const observer = new ResizeObserver(updateOverflow);
    observer.observe(nav);
    window.addEventListener("resize", updateOverflow);
    return () => {
      nav.removeEventListener("scroll", updateOverflow);
      observer.disconnect();
      window.removeEventListener("resize", updateOverflow);
    };
  }, [updateOverflow]);

  useEffect(() => {
    const active = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    active?.scrollIntoView({ block: "nearest", inline: "center" });
    updateOverflow();
  }, [pathname, updateOverflow]);

  return (
    <div className="relative -mx-1">
      <nav
        ref={navRef}
        aria-label="Navigasi undangan"
        className="overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className="flex min-w-max items-stretch border-y border-[var(--bp-line)] text-sm">
          {groups.map((group) => (
            <div
              key={group.label}
              role="group"
              aria-label={group.label}
              className="flex items-center gap-0 border-r border-[var(--bp-line)] px-2 last:border-r-0"
            >
              <span className="hidden px-2 py-1 font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.12em] text-[var(--bp-muted)] sm:inline">
                {group.label}
              </span>
              {group.tabs.map((tab) => {
                const href = `${base}${tab.segment}`;
                const showWishesBadge = tab.segment === "/wishes" && pendingWishes > 0;
                const badge = showWishesBadge ? (
                  <span
                    aria-hidden="true"
                    className={
                      pathname === href
                        ? "ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--bp-paper)] px-1.5 py-0.5 font-[family-name:var(--font-code)] text-[0.625rem] leading-none text-[var(--bp-teal)]"
                        : "ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--bp-teal)] px-1.5 py-0.5 font-[family-name:var(--font-code)] text-[0.625rem] leading-none text-[var(--bp-paper)]"
                    }
                  >
                    {pendingWishes > 99 ? "99+" : pendingWishes}
                  </span>
                ) : null;
                const tabAriaLabel = showWishesBadge
                  ? `${tab.label}, ${pendingWishes} menunggu moderasi`
                  : undefined;
                if (pathname === href) {
                  return (
                    <span
                      key={tab.label}
                      aria-current="page"
                      aria-label={tabAriaLabel}
                      className="inline-flex min-h-11 items-center rounded-full bg-[var(--bp-teal)] px-3 font-medium text-[var(--bp-paper)]"
                    >
                      {tab.label}
                      {badge}
                    </span>
                  );
                }
                return (
                  <Link
                    key={tab.label}
                    href={href}
                    aria-label={tabAriaLabel}
                    className="inline-flex min-h-11 items-center rounded-full px-3 text-[var(--bp-muted)] transition hover:bg-[var(--bp-stub)] hover:text-[var(--bp-ink)]"
                  >
                    {tab.label}
                    {badge}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </nav>
      {overflowRight ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[var(--bp-paper)] to-transparent"
        />
      ) : null}
    </div>
  );
}
