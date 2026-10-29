import type { Metadata } from "next";
import "./landing.css";

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: "Undangan Digital, undangan pernikahan dengan RSVP",
  description:
    "Undangan pernikahan digital dengan RSVP per acara, ucapan termoderasi, daftar tamu, dan tautan pribadi untuk setiap tamu.",
  openGraph: {
    title: "Undangan Digital, undangan pernikahan dengan RSVP",
    description:
      "Satu tiket untuk satu tamu: undangan, RSVP, ucapan, dan manifest pernikahan Anda.",
    type: "website",
    locale: "id_ID",
  },
};

export default function LandingLayout({ children }: { children: React.ReactNode }) {
  return <div className="lp-page">{children}</div>;
}
