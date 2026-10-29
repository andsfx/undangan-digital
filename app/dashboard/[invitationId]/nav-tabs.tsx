"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const TAB_GROUPS = [
  {
    label: "Undangan",
    tabs: [
      { segment: "", label: "Ringkasan" },
      { segment: "/edit", label: "Editor" },
      { segment: "/events", label: "Acara" },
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
  {
    label: "Tampilan",
    tabs: [
      { segment: "/theme", label: "Tema" },
      { segment: "/media", label: "Galeri" },
      { segment: "/gifts", label: "Hadiah" },
    ],
  },
];

export function InvitationTabs({ invitationId }: { invitationId: string }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLDivElement | null>(null);
  const base = `/dashboard/${invitationId}`;

  useEffect(() => {
    const active = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    active?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  return (
    <div className="space-y-3">
      <Link
        href="/dashboard"
        className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--bp-muted)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
      >
        Semua undangan
      </Link>
      <nav aria-label="Navigasi undangan" className="-mx-1 overflow-x-auto px-1">
        <div
          ref={navRef}
          className="flex min-w-max items-stretch border-y border-[var(--bp-line)] text-sm"
        >
          {TAB_GROUPS.map((group) => (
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
                if (pathname === href) {
                  return (
                    <span
                      key={tab.label}
                      aria-current="page"
                      className="inline-flex min-h-11 items-center rounded-full bg-[var(--bp-teal)] px-3 font-medium text-[var(--bp-paper)]"
                    >
                      {tab.label}
                    </span>
                  );
                }
                return (
                  <Link
                    key={tab.label}
                    href={href}
                    className="inline-flex min-h-11 items-center rounded-full px-3 text-[var(--bp-muted)] transition hover:bg-[var(--bp-stub)] hover:text-[var(--bp-ink)]"
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </nav>
    </div>
  );
}
