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
        className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-neutral-200 bg-white p-5 text-neutral-900 shadow-xl backdrop:bg-black/40"
      >
        <h2 id={titleId} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        <p id={descriptionId} className="mt-2 text-sm text-neutral-600">
          {message}
        </p>
        <div className="mt-4 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={confirm}
            className={
              tone === "default"
                ? "rounded-lg bg-[var(--bp-teal)] px-3 py-1.5 text-sm font-semibold text-[var(--bp-paper)] hover:bg-[var(--bp-ink)]"
                : "rounded-lg bg-red-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-600"
            }
          >
            {confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
