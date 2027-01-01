"use client";

/**
 * Bilah simpan yang menempel di bawah layar saat form punya perubahan belum
 * tersimpan. Dirender di dalam <form> sehingga tombol simpan tetap submit
 * form induk; dialog konfirmasi native tetap tampil di atasnya (top layer).
 */
export function StickySaveBar({
  visible,
  pending = false,
  onDiscard,
  message = "Ada perubahan yang belum disimpan",
  submitLabel = "Simpan perubahan",
  discardLabel = "Urungkan",
}: {
  visible: boolean;
  pending?: boolean;
  onDiscard: () => void;
  message?: string;
  submitLabel?: string;
  discardLabel?: string;
}) {
  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Simpan perubahan"
      className="bp-sticky-bar bp-on-dark fixed inset-x-0 bottom-0 z-40 border-t-2 border-[var(--bp-gold)] bg-[var(--bp-deep)] pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] shadow-[0_-10px_30px_rgba(10,18,32,0.32)] sm:pl-[max(1.25rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.25rem,env(safe-area-inset-right,0px))]"
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <p className="flex items-center gap-2 text-sm text-[var(--bp-paper)]" aria-live="polite">
          <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-[var(--bp-gold)]" />
          {pending ? "Menyimpan perubahan…" : message}
        </p>
        <div className="grid grid-cols-2 items-center gap-2 sm:flex">
          <button
            type="button"
            onClick={onDiscard}
            disabled={pending}
            className="bp-button bp-button--ghost-light"
          >
            {discardLabel}
          </button>
          <button type="submit" disabled={pending} className="bp-button bp-button--gold">
            {pending ? "Menyimpan…" : submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
