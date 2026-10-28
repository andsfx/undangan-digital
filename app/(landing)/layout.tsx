import type { Metadata } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";

const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  variable: "--font-landing-display",
  display: "swap",
});

const body = Inter({
  subsets: ["latin"],
  variable: "--font-landing-body",
  display: "swap",
});

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: "Undangan Digital, undangan pernikahan dengan RSVP",
  description:
    "Undangan pernikahan digital dengan RSVP per acara, ucapan termoderasi, daftar tamu, dan tautan pribadi untuk setiap tamu.",
  openGraph: {
    title: "Undangan Digital, undangan pernikahan dengan RSVP",
    description:
      "Satu tautan untuk undangan, RSVP, ucapan, dan daftar tamu pernikahan Anda.",
    type: "website",
    locale: "id_ID",
  },
};

export default function LandingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`${display.variable} ${body.variable} min-h-[100dvh] bg-[#f6f1e8] text-[#241c14]`}
      style={{ fontFamily: "var(--font-landing-body)" }}
    >
      {children}
    </div>
  );
}
