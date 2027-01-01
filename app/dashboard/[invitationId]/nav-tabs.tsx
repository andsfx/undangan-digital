"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { MemberRole } from "@/lib/dashboard/guard";

const TAB_GROUPS: {
  label: string;
  tabs: { segment: string; label: string; ownerOnly?: boolean; actualOwnerOnly?: boolean }[];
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
      { segment: "/whatsapp", label: "WhatsApp", actualOwnerOnly: true },
      { segment: "/rsvp", label: "RSVP" },
      { segment: "/wishes", label: "Ucapan" },
    ],
  },
];

export function InvitationTabs({
  invitationId,
  role,
  actualOwner,
  pendingWishes = 0,
}: {
  invitationId: string;
  role: MemberRole;
  actualOwner: boolean;
  pendingWishes?: number;
}) {
  const pathname = usePathname();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const navId = useId();
  const base = `/dashboard/${invitationId}`;
  const [overflow, setOverflow] = useState({ available: false, left: false, right: false });

  // Tab Tim mengelola akses antar-akun, jadi hanya pemilik yang melihatnya.
  const groups = TAB_GROUPS.map((group) => ({
    ...group,
    tabs: group.tabs.filter((tab) =>
      (tab.ownerOnly !== true || role === "owner") &&
      (tab.actualOwnerOnly !== true || actualOwner),
    ),
  })).filter((group) => group.tabs.length > 0);

  const updateOverflow = useCallback(() => {
    const nav = navRef.current;
    const container = containerRef.current;
    if (!nav || !container) return;
    const available = nav.scrollWidth > container.clientWidth + 2;
    const left = available && nav.scrollLeft > 2;
    const right = available && nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 2;
    setOverflow((current) =>
      current.available === available && current.left === left && current.right === right
        ? current
        : { available, left, right },
    );
  }, []);

  const revealTab = useCallback((tab: HTMLElement) => {
    const nav = navRef.current;
    if (!nav) return;
    const viewport = nav.getBoundingClientRect();
    const target = tab.getBoundingClientRect();
    const inset = 8;
    if (target.left < viewport.left + inset) {
      nav.scrollBy({ left: target.left - viewport.left - inset, behavior: "instant" });
    } else if (target.right > viewport.right - inset) {
      nav.scrollBy({ left: target.right - viewport.right + inset, behavior: "instant" });
    }
  }, []);

  const scrollTabs = (direction: -1 | 1) => {
    const nav = navRef.current;
    if (!nav) return;
    nav.scrollBy({ left: direction * Math.max(160, nav.clientWidth * 0.7), behavior: "instant" });
    updateOverflow();
  };

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    updateOverflow();
    nav.addEventListener("scroll", updateOverflow, { passive: true });
    const observer = new ResizeObserver(() => {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (active) revealTab(active);
      updateOverflow();
    });
    observer.observe(nav);
    if (containerRef.current) observer.observe(containerRef.current);
    if (nav.firstElementChild) observer.observe(nav.firstElementChild);
    return () => {
      nav.removeEventListener("scroll", updateOverflow);
      observer.disconnect();
    };
  }, [revealTab, updateOverflow]);

  useEffect(() => {
    const active = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (active) revealTab(active);
    updateOverflow();
  }, [pathname, revealTab, updateOverflow]);

  return (
    <div ref={containerRef} className="flex min-w-0 items-center border-y border-[var(--bp-line)]">
      {overflow.available ? (
        <button
          type="button"
          aria-label="Geser navigasi ke kiri"
          aria-controls={navId}
          aria-disabled={!overflow.left}
          onClick={() => {
            if (overflow.left) scrollTabs(-1);
          }}
          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[var(--bp-ink)] focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[var(--bp-teal)] ${overflow.left ? "cursor-pointer hover:bg-[var(--bp-stub)]" : "cursor-default opacity-35"}`}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m14 6-6 6 6 6" />
          </svg>
        </button>
      ) : null}
      <nav
        id={navId}
        ref={navRef}
        aria-label="Navigasi undangan"
        onFocusCapture={(event) => {
          if (event.target instanceof HTMLElement) revealTab(event.target);
        }}
        className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className="flex min-w-max items-stretch gap-0 py-1.5 text-sm">
          {groups.map((group) => (
            <div
              key={group.label}
              role="group"
              aria-label={group.label}
              className="flex items-center gap-0.5 border-r border-[var(--bp-line)] px-2 last:border-r-0"
            >
              <span className="hidden px-2 font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.12em] text-[var(--bp-muted)] sm:inline">
                {group.label}
              </span>
              {group.tabs.map((tab) => {
                const href = `${base}${tab.segment}`;
                const active = pathname === href;
                const showWishesBadge = tab.segment === "/wishes" && pendingWishes > 0;
                const badge = showWishesBadge ? (
                  <span
                    aria-hidden="true"
                    className={
                      active
                        ? "ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--bp-gold)] px-1.5 py-0.5 font-[family-name:var(--font-code)] text-[0.625rem] font-semibold leading-none text-[var(--bp-deep)]"
                        : "ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--bp-deep)] px-1.5 py-0.5 font-[family-name:var(--font-code)] text-[0.625rem] font-semibold leading-none text-[var(--bp-paper)]"
                    }
                  >
                    {pendingWishes > 99 ? "99+" : pendingWishes}
                  </span>
                ) : null;
                const tabAriaLabel = showWishesBadge
                  ? `${tab.label}, ${pendingWishes} menunggu moderasi`
                  : undefined;
                if (active) {
                  return (
                    <span
                      key={tab.label}
                      aria-current="page"
                      aria-label={tabAriaLabel}
                      className="inline-flex min-h-11 items-center rounded-[10px] bg-[var(--bp-deep)] px-3 font-medium text-[var(--bp-paper)]"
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
                    className="inline-flex min-h-11 items-center rounded-[10px] px-3 text-[var(--bp-muted)] transition-colors duration-150 hover:bg-[var(--bp-stub)] hover:text-[var(--bp-ink)]"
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
      {overflow.available ? (
        <button
          type="button"
          aria-label="Geser navigasi ke kanan"
          aria-controls={navId}
          aria-disabled={!overflow.right}
          onClick={() => {
            if (overflow.right) scrollTabs(1);
          }}
          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[var(--bp-ink)] focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[var(--bp-teal)] ${overflow.right ? "cursor-pointer hover:bg-[var(--bp-stub)]" : "cursor-default opacity-35"}`}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m10 6 6 6-6 6" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}
