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
      className="bp-on-dark fixed inset-x-0 bottom-0 z-40 border-t-2 border-[var(--bp-gold)] bg-[var(--bp-deep)] px-3 py-3 shadow-[0_-10px_30px_rgba(10,18,32,0.32)] sm:px-5"
    >
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm text-[var(--bp-paper)]" aria-live="polite">
          <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-[var(--bp-gold)]" />
          {message}
        </p>
        <div className="flex flex-wrap items-center gap-2">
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
