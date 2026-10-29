import type { Metadata } from "next";
import "./invitation.css";

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
};

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <div className="public-surface">{children}</div>;
}
