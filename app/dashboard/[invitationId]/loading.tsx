export default function InvitationWorkspaceLoading() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4">
      <span className="sr-only">Memuat halaman undangan…</span>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <div className="h-8 w-44 animate-pulse rounded-[10px] bg-[var(--bp-stub)]" />
          <div className="h-4 w-64 max-w-full animate-pulse rounded-[10px] bg-[var(--bp-stub)]" />
        </div>
        <div className="h-11 w-32 animate-pulse rounded-[10px] bg-[var(--bp-stub)]" />
      </div>
      <div className="bp-panel h-14 animate-pulse" />
      <div className="bp-panel h-48 animate-pulse" />
      <div className="bp-panel h-32 animate-pulse" />
    </div>
  );
}
