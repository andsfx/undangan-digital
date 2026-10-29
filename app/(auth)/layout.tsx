import Link from "next/link";
import "./auth.css";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-surface">
      <div className="auth-wrap">
        <Link href="/" className="auth-brand" aria-label="Undangan Digital, beranda">
          Undangan<span>.</span>
        </Link>
        <main className="auth-panel">{children}</main>
        <p className="auth-footer">
          Undangan pribadi, RSVP per acara.{" "}
          <Link href="/demo-undangan/budi-santoso">Lihat contoh</Link>
        </p>
      </div>
    </div>
  );
}
