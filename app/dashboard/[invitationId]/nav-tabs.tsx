"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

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
  const base = `/dashboard/${invitationId}`;

  return (
    <div className="space-y-2">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1 text-sm font-medium text-neutral-700 underline underline-offset-4 hover:text-neutral-900"
      >
        <span aria-hidden="true">←</span> Semua undangan
      </Link>
      <nav aria-label="Navigasi undangan" className="-mx-1 overflow-x-auto px-1 pb-1">
        <div className="flex min-w-max items-center gap-2 text-sm">
          {TAB_GROUPS.map((group) => (
            <div
              key={group.label}
              role="group"
              aria-label={group.label}
              className="flex items-center gap-1"
            >
              <span className="px-1 text-[11px] font-medium uppercase tracking-wide text-neutral-600">
                {group.label}
              </span>
              {group.tabs.map((tab) => {
                const href = `${base}${tab.segment}`;
                if (pathname === href) {
                  return (
                    <span
                      key={tab.label}
                      aria-current="page"
                      className="rounded-lg bg-neutral-900 px-2 py-1 font-medium text-white"
                    >
                      {tab.label}
                    </span>
                  );
                }
                return (
                  <Link
                    key={tab.label}
                    href={href}
                    className="rounded-lg px-2 py-1 text-neutral-700 transition hover:bg-neutral-100 hover:text-neutral-900"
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
