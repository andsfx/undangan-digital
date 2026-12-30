import type { Metadata, Viewport } from "next";
import "./invitation.css";

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#f6f5f1",
};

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
