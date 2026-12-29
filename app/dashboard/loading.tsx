export default function DashboardLoading() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4">
      <span className="sr-only">Memuat halaman…</span>
      <div className="h-6 w-40 animate-pulse rounded-[10px] bg-[var(--bp-stub)]" />
      <div className="bp-panel h-32 animate-pulse" />
      <div className="bp-panel h-20 animate-pulse" />
    </div>
  );
}
