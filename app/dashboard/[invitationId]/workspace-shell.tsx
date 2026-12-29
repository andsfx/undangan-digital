"use client";

import { useState, type ReactNode } from "react";
import type { MemberRole } from "@/lib/dashboard/guard";
import { InvitationTabs } from "./nav-tabs";
import { MiniPreview } from "./mini-preview";

export function InvitationWorkspaceShell({
  invitationId,
  role,
  children,
}: {
  invitationId: string;
  role: MemberRole;
  children: ReactNode;
}) {
  const [desktopVisible, setDesktopVisible] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <InvitationTabs invitationId={invitationId} role={role} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((current) => !current)}
            className="bp-button bp-button--ghost min-h-10 text-xs xl:hidden"
          >
            {mobileOpen ? "Sembunyikan pratinjau mini" : "Tampilkan pratinjau mini"}
          </button>

          {!desktopVisible ? (
            <button
              type="button"
              onClick={() => setDesktopVisible(true)}
              className="bp-button bp-button--ghost hidden min-h-10 text-xs xl:inline-flex"
            >
              Tampilkan pratinjau mini
            </button>
          ) : null}
        </div>
      </div>

      {mobileOpen ? (
        <div className="xl:hidden">
          <MiniPreview invitationId={invitationId} onHide={() => setMobileOpen(false)} />
        </div>
      ) : null}

      <div
        className={
          desktopVisible
            ? "xl:grid xl:grid-cols-[minmax(0,1fr)_356px] xl:items-start xl:gap-6"
            : undefined
        }
      >
        <div className="min-w-0">{children}</div>
        {desktopVisible ? (
          <aside className="hidden xl:sticky xl:top-6 xl:block">
            <MiniPreview
              invitationId={invitationId}
              onHide={() => setDesktopVisible(false)}
            />
          </aside>
        ) : null}
      </div>
    </div>
  );
}
