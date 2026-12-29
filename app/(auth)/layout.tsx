import Link from "next/link";
import "./auth.css";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-surface">
      <div className="auth-wrap">
        <Link href="/" className="auth-brand" aria-label="Undangan Digital, beranda">
          Undangan<span>.</span>
        </Link>
        <main className="auth-panel">
          <div className="auth-panel-head">
            <span>Undangan pribadi</span>
            <span>Akses pemilik</span>
          </div>
          <div className="auth-panel-body">{children}</div>
        </main>
        <p className="auth-footer">
          Undangan pribadi, RSVP per acara.{" "}
          <Link href="/demo-undangan/budi-santoso">Lihat contoh</Link>
        </p>
      </div>
    </div>
  );
}
