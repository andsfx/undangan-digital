"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { MemberRole } from "@/lib/dashboard/guard";
import { invitationStatusLabel, memberRoleLabel } from "@/lib/dashboard/labels";
import {
  isPreviewRecommendedPath,
  previewSectionForPath,
} from "@/lib/dashboard/workspace-utils";
import { InvitationTabs } from "./nav-tabs";
import { MiniPreview } from "./mini-preview";

export interface WorkspaceInvitationContext {
  couple: string;
  slug: string;
  status: string;
  activated: boolean;
  pendingWishes: number;
  activeEventsCount: number;
}

type PreviewCategory = "content" | "ops";
const PREVIEW_PREF_PREFIX = "vowed:preview-visible:";

function previewPreferenceKey(invitationId: string, category: PreviewCategory): string {
  return `${PREVIEW_PREF_PREFIX}${invitationId}:${category}`;
}

function readPreviewPreference(invitationId: string, category: PreviewCategory): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(previewPreferenceKey(invitationId, category));
    if (raw === "1") return true;
    if (raw === "0") return false;
    return null;
  } catch {
    return null;
  }
}

function writePreviewPreference(
  invitationId: string,
  category: PreviewCategory,
  visible: boolean,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      previewPreferenceKey(invitationId, category),
      visible ? "1" : "0",
    );
  } catch {
    // Mode privat / storage penuh: preferensi cukup hidup di state sesi ini.
  }
}

export function InvitationWorkspaceShell({
  invitationId,
  role,
  context,
  children,
}: {
  invitationId: string;
  role: MemberRole;
  context: WorkspaceInvitationContext;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? `/dashboard/${invitationId}`;
  const recommended = isPreviewRecommendedPath(pathname, invitationId);
  const category: PreviewCategory = recommended ? "content" : "ops";
  const section = previewSectionForPath(pathname, invitationId);

  const [desktopVisible, setDesktopVisible] = useState(recommended);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const copiedTimer = useRef<number | null>(null);

  // Sinkronkan visibilitas desktop dengan tab aktif, kecuali user sudah
  // menyimpan preferensi manual untuk kategori tab ini.
  useEffect(() => {
    setDesktopVisible(readPreviewPreference(invitationId, category) ?? recommended);
  }, [category, invitationId, recommended]);

  useEffect(() => {
    return () => {
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  const setDesktopPreference = useCallback(
    (visible: boolean) => {
      setDesktopVisible(visible);
      writePreviewPreference(invitationId, category, visible);
    },
    [category, invitationId],
  );

  const closeMobilePreview = useCallback(() => {
    setMobileOpen(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (mobileOpen && !dialog.open) dialog.showModal();
    if (!mobileOpen && dialog.open) dialog.close();
  }, [mobileOpen]);

  const statusLabel =
    context.status === "archived"
      ? "Diarsipkan"
      : invitationStatusLabel(context.status);
  const isActive = context.status === "active";
  const roleLabel = role !== "owner" ? memberRoleLabel(role) : null;

  const copyLink = useCallback(async () => {
    const url = `${window.location.origin}/${context.slug}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const input = document.createElement("input");
      input.value = url;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      try {
        document.execCommand("copy");
      } catch {
        // Clipboard tidak tersedia; tetap beri umpan balik kegagalan.
      }
      input.remove();
    }
    setCopied(true);
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(false), 2000);
  }, [context.slug]);

  const previewProps = useMemo(
    () => ({
      invitationId,
      defaultSkipCover: section.skipCover,
      focusSection: section.section,
    }),
    [invitationId, section.skipCover, section.section],
  );

  return (
    <div className="space-y-4">
      <section
        aria-label="Konteks undangan"
        className="bp-panel flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <Link
            href="/dashboard"
            className="inline-flex min-h-9 items-center text-xs font-medium text-[var(--bp-muted)] underline-offset-4 hover:text-[var(--bp-ink)] hover:underline"
          >
            ← Semua undangan
          </Link>
          <span aria-hidden="true" className="hidden h-4 w-px bg-[var(--bp-line)] sm:block" />
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <p className="max-w-[14rem] truncate font-[family-name:var(--font-display)] text-lg leading-none tracking-[-0.02em] sm:max-w-none">
              {context.couple}
            </p>
            <span className="truncate font-[family-name:var(--font-code)] text-xs text-[var(--bp-muted)]">
              /{context.slug}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full border px-2 py-0.5 font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.08em] ${
                isActive
                  ? "border-[var(--bp-teal)] text-[var(--bp-teal)]"
                  : "border-[var(--bp-line-strong)] text-[var(--bp-muted)]"
              }`}
            >
              {statusLabel}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.08em] ${
                context.activated
                  ? "border-emerald-300 text-emerald-800"
                  : "border-[var(--bp-line-strong)] text-[var(--bp-muted)]"
              }`}
            >
              {context.activated ? "Paket Lengkap" : "Draf Gratis"}
            </span>
            {roleLabel ? (
              <span className="rounded-full border border-[var(--bp-line-strong)] px-2 py-0.5 font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.08em] text-[var(--bp-muted)]">
                {roleLabel}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isActive ? (
            <>
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex min-h-9 items-center rounded-full border border-[var(--bp-line-strong)] px-3 text-xs font-medium text-[var(--bp-ink)] transition hover:border-[var(--bp-ink)] hover:bg-[var(--bp-stub)]"
              >
                {copied ? "Tersalin" : "Salin tautan"}
              </button>
              <Link
                href={`/${context.slug}`}
                target="_blank"
                rel="noreferrer"
                className="bp-button min-h-9 px-3 text-xs"
              >
                Buka undangan
              </Link>
            </>
          ) : (
            <>
              <Link
                href={`/dashboard/${invitationId}/preview`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-9 items-center rounded-full border border-[var(--bp-line-strong)] px-3 text-xs font-medium text-[var(--bp-ink)] transition hover:border-[var(--bp-ink)] hover:bg-[var(--bp-stub)]"
              >
                Pratinjau penuh
              </Link>
              {role === "owner" ? (
                <Link
                  href={`/dashboard/${invitationId}/edit#publikasi`}
                  className="bp-button min-h-9 px-3 text-xs"
                >
                  Publikasikan
                </Link>
              ) : null}
            </>
          )}
          <button
            ref={triggerRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
            className="inline-flex min-h-9 items-center rounded-full border border-[var(--bp-line-strong)] px-3 text-xs font-medium text-[var(--bp-ink)] transition hover:border-[var(--bp-ink)] hover:bg-[var(--bp-stub)] xl:hidden"
          >
            Pratinjau mini
          </button>
          <button
            type="button"
            aria-pressed={desktopVisible}
            onClick={() => setDesktopPreference(!desktopVisible)}
            className="hidden min-h-9 items-center rounded-full border border-[var(--bp-line-strong)] px-3 text-xs font-medium text-[var(--bp-ink)] transition hover:border-[var(--bp-ink)] hover:bg-[var(--bp-stub)] xl:inline-flex"
          >
            {desktopVisible ? "Sembunyikan pratinjau mini" : "Tampilkan pratinjau mini"}
          </button>
        </div>
      </section>

      <InvitationTabs
        invitationId={invitationId}
        role={role}
        pendingWishes={context.pendingWishes}
      />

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
              {...previewProps}
              onHide={() => setDesktopPreference(false)}
            />
          </aside>
        ) : null}
      </div>

      <dialog
        ref={dialogRef}
        aria-label="Pratinjau mini undangan"
        onClose={() => setMobileOpen(false)}
        onCancel={(event) => {
          event.preventDefault();
          closeMobilePreview();
        }}
        className="m-auto max-h-[92dvh] w-[min(94vw,26rem)] overflow-y-auto rounded-2xl border border-[var(--bp-line)] bg-[var(--bp-paper-bright)] p-0 text-[var(--bp-ink)] shadow-[var(--bp-shadow)] backdrop:bg-[rgba(11,43,43,0.55)]"
      >
        {mobileOpen ? (
          <div className="p-3">
            <MiniPreview {...previewProps} onHide={closeMobilePreview} />
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
