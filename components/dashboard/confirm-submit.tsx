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
        className="bp-panel m-auto w-[min(92vw,28rem)] p-5 text-[var(--bp-ink)] shadow-[var(--bp-shadow)] backdrop:bg-[rgba(11,43,43,0.55)]"
      >
        <h2 id={titleId} className="text-lg font-semibold tracking-tight text-[var(--bp-ink)]">
          {title}
        </h2>
        <p id={descriptionId} className="mt-2 text-sm text-[var(--bp-muted)]">
          {message}
        </p>
        <div className="mt-4 flex justify-end gap-3">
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
              tone === "default"
                ? "bp-button"
                : "inline-flex min-h-11 items-center justify-center rounded-full border border-red-700 bg-red-700 px-4 text-sm font-semibold text-white transition hover:bg-red-800"
            }
          >
            {confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
