export default function AcceptInviteLoading() {
  return (
    <section className="bp-panel p-6 sm:p-8" aria-busy="true">
      <span className="bp-label">Undangan tim</span>
      <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-semibold leading-none tracking-[-0.015em]">
        Memeriksa tautan…
      </h1>
      <p role="status" className="mt-3 text-sm text-[var(--bp-muted)]">
        Sebentar, kami mencocokkan undangan ini dengan akun Anda.
      </p>
    </section>
  );
}
