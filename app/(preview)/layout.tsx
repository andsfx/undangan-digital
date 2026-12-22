import type { Metadata } from "next";
import "../(public)/invitation.css";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
};

export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bp-scope min-h-screen bg-[var(--bp-paper)] p-4 sm:p-6">
      {children}
    </div>
  );
}
