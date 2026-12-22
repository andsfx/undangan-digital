import type { Metadata } from "next";
import "./landing.css";

function resolveBaseUrl(): URL {
  const configured =
    process.env.NEXT_PUBLIC_BASE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined) ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined) ||
    "http://localhost:3000";

  return new URL(configured);
}

const TITLE = "Vowed - Undangan Pernikahan Digital Privat dengan RSVP per Acara";
const DESCRIPTION =
  "Satu tiket untuk satu tamu. Undangan pernikahan digital privat dengan nama tamu personal, RSVP akad & resepsi, amplop digital QRIS, dan kirim WhatsApp satu klik.";

export const metadata: Metadata = {
  metadataBase: resolveBaseUrl(),
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    siteName: "Vowed",
    type: "website",
    locale: "id_ID",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function LandingLayout({ children }: { children: React.ReactNode }) {
  return <div className="lp-page">{children}</div>;
}
