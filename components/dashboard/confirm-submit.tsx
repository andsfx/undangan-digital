"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * Tombol submit dengan dialog konfirmasi native <dialog> (focus trap + Esc).
 * Trigger harus berada di dalam <form>; konfirmasi memanggil requestSubmit()
 * pada form tersebut.
 */
export function ConfirmSubmit({
  title = "Konfirmasi",
  message,
  confirmLabel = "Hapus",
  children,
  className,
  disabled = false,
  tone = "danger",
  ariaLabel,
}: {
  title?: string;
  message: string;
  confirmLabel?: string;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  tone?: "danger" | "default";
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function confirm() {
    const form = triggerRef.current?.form;
    setOpen(false);
    if (form) form.requestSubmit();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        aria-label={ariaLabel}
        className={className}
      >
        {children}
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClose={() => setOpen(false)}
        onCancel={() => setOpen(false)}
        className="bp-dialog overscroll-contain m-auto w-[min(92vw,28rem)] overflow-hidden rounded-2xl border border-[var(--bp-line)] bg-[var(--bp-paper-bright)] p-0 text-[var(--bp-ink)] shadow-[var(--bp-shadow)] backdrop:bg-[rgba(15,30,54,0.58)]"
      >
        <div className="border-b-2 border-[var(--bp-gold)] bg-[var(--bp-deep)] px-5 py-3">
          <h2 id={titleId} className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.015em] text-[var(--bp-paper)]">
            {title}
          </h2>
        </div>
        <div className="p-5">
          <p id={descriptionId} className="text-sm text-[var(--bp-muted)]">
            {message}
          </p>
          <div className="mt-5 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="bp-button bp-button--ghost"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={confirm}
              className={
                tone === "default" ? "bp-button" : "bp-button bp-button--danger-solid"
              }
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
