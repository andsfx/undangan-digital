"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { segment: "", label: "Ringkasan" },
  { segment: "/edit", label: "Editor" },
  { segment: "/events", label: "Acara" },
  { segment: "/guests", label: "Tamu" },
  { segment: "/theme", label: "Tema" },
  { segment: "/media", label: "Galeri" },
  { segment: "/gifts", label: "Hadiah" },
  { segment: "/rsvp", label: "RSVP & Ucapan" },
];

export function InvitationTabs({ invitationId }: { invitationId: string }) {
  const pathname = usePathname();
  const base = `/dashboard/${invitationId}`;

  return (
    <nav aria-label="Navigasi undangan" className="flex flex-wrap items-center gap-2 text-sm">
      <Link
        href="/dashboard"
        className="rounded-lg px-2 py-1 text-neutral-500 underline underline-offset-4 hover:text-neutral-900"
      >
        Semua undangan
      </Link>
      <span aria-hidden="true" className="text-neutral-300">
        /
      </span>
      {TABS.map((tab) => {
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
            className="rounded-lg px-2 py-1 text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}