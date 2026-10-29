export default function DashboardLoading() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4">
      <span className="sr-only">Memuat halaman…</span>
      <div className="h-6 w-40 animate-pulse rounded bg-neutral-200" />
      <div className="h-32 animate-pulse rounded-2xl border border-neutral-200 bg-white" />
      <div className="h-20 animate-pulse rounded-2xl border border-neutral-200 bg-white" />
    </div>
  );
}
