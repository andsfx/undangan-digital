"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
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
type CopyState = "idle" | "pending" | "success" | "error";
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
  actualOwner,
  context,
  children,
}: {
  invitationId: string;
  role: MemberRole;
  actualOwner: boolean;
  context: WorkspaceInvitationContext;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? `/dashboard/${invitationId}`;
  const recommended = isPreviewRecommendedPath(pathname, invitationId);
  const category: PreviewCategory = recommended ? "content" : "ops";
  const section = previewSectionForPath(pathname, invitationId);

  const [desktopVisible, setDesktopVisible] = useState(recommended);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const previewDialogId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const copyPending = useRef(false);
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
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
    else setMobileOpen(false);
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
  const [groom, bride] = context.couple.split(" & ");

  const copyLink = useCallback(async () => {
    if (copyPending.current) return;
    copyPending.current = true;
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    setCopyState("pending");
    const url = `${window.location.origin}/${context.slug}`;
    let didCopy = false;
    try {
      await navigator.clipboard.writeText(url);
      didCopy = true;
    } catch {
      const previousFocus = document.activeElement;
      const input = document.createElement("input");
      input.value = url;
      input.setAttribute("readonly", "");
      input.tabIndex = -1;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      try {
        input.select();
        didCopy = document.execCommand("copy");
      } catch {
        didCopy = false;
      } finally {
        input.remove();
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
          previousFocus.focus({ preventScroll: true });
        }
      }
    }
    copyPending.current = false;
    setCopyState(didCopy ? "success" : "error");
    if (didCopy) {
      copiedTimer.current = window.setTimeout(() => setCopyState("idle"), 2000);
    }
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
      <section aria-label="Konteks undangan" className="bp-ticket-card">
        <div className="bp-ticket-head-bar">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
            <Link
              href="/dashboard"
              className="inline-flex min-h-11 items-center font-[family-name:var(--font-code)] text-[0.6875rem] uppercase tracking-[0.12em] text-[var(--bp-light)] underline-offset-4 hover:text-[var(--bp-paper)] hover:underline"
            >
              ← Semua undangan
            </Link>
            <span aria-hidden="true" className="hidden h-4 w-px bg-[var(--bp-line-light)] sm:block" />
            <p className="min-w-0 max-w-[16rem] truncate font-[family-name:var(--font-display)] text-xl font-semibold leading-none tracking-[-0.01em] text-[var(--bp-paper)] sm:max-w-none">
              {groom}{" "}
              {bride ? (
                <>
                  <span className="font-normal italic text-[var(--bp-sage)]">&amp;</span>{" "}
                  {bride}
                </>
              ) : null}
            </p>
            <span className="truncate font-[family-name:var(--font-code)] text-xs text-[var(--bp-light)]">
              /{context.slug}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`bp-badge ${isActive ? "bp-badge--gold-solid" : "bp-badge--light"}`}>
              {statusLabel}
            </span>
            <span
              className={`bp-badge ${context.activated ? "bp-badge--gold-solid" : "bp-badge--light"}`}
            >
              {context.activated ? "Paket Lengkap" : "Draf Gratis"}
            </span>
            {roleLabel ? <span className="bp-badge bp-badge--light">{roleLabel}</span> : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3 sm:px-5">
          {isActive ? (
            <>
              <button
                type="button"
                onClick={copyLink}
                aria-busy={copyState === "pending"}
                aria-disabled={copyState === "pending"}
                className="bp-button bp-button--ghost bp-button--sm min-w-[7.5rem]"
              >
                {copyState === "pending"
                  ? "Menyalin…"
                  : copyState === "success"
                    ? "Tersalin"
                    : "Salin tautan"}
              </button>
              <Link
                href={`/${context.slug}`}
                target="_blank"
                rel="noreferrer"
                className="bp-button bp-button--sm"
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
                className="bp-button bp-button--ghost bp-button--sm"
              >
                Pratinjau penuh
              </Link>
              {role === "owner" ? (
                <Link
                  href={`/dashboard/${invitationId}/edit#publikasi`}
                  className="bp-button bp-button--sm"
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
            aria-controls={previewDialogId}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
            className="bp-button bp-button--ghost bp-button--sm xl:hidden"
          >
            Pratinjau mini
          </button>
          <button
            type="button"
            aria-pressed={desktopVisible}
            onClick={() => setDesktopPreference(!desktopVisible)}
            className="bp-button bp-button--ghost bp-button--sm hidden xl:inline-flex"
          >
            {desktopVisible ? "Sembunyikan pratinjau mini" : "Tampilkan pratinjau mini"}
          </button>
          {isActive ? (
            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className={
                copyState === "error"
                  ? "basis-full text-right text-sm text-[var(--bp-danger)]"
                  : "sr-only"
              }
            >
              {copyState === "success"
                ? "Tautan undangan berhasil disalin."
                : copyState === "error"
                  ? "Tautan gagal disalin. Buka undangan, lalu salin alamatnya dari browser."
                  : ""}
            </p>
          ) : null}
        </div>
      </section>

      <InvitationTabs
        invitationId={invitationId}
        role={role}
        actualOwner={actualOwner}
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
        id={previewDialogId}
        ref={dialogRef}
        aria-label="Pratinjau mini undangan"
        onClose={() => {
          setMobileOpen(false);
          triggerRef.current?.focus({ preventScroll: true });
        }}
        className="m-auto max-h-[92dvh] w-[min(94vw,26rem)] overflow-y-auto rounded-2xl border border-[var(--bp-line)] bg-[var(--bp-paper-bright)] p-0 text-[var(--bp-ink)] shadow-[var(--bp-shadow)] backdrop:bg-[rgba(15,30,54,0.58)]"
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
