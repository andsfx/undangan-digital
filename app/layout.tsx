import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const cormorant = localFont({
  src: [
    { path: "../public/fonts/cormorant-garamond.woff2", weight: "300 700", style: "normal" },
    { path: "../public/fonts/cormorant-garamond-italic.woff2", weight: "300 700", style: "italic" },
  ],
  variable: "--font-cormorant",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

const jakarta = localFont({
  src: "../public/fonts/plus-jakarta-sans.woff2",
  weight: "200 800",
  style: "normal",
  variable: "--font-jakarta",
  display: "swap",
  fallback: ["system-ui", "-apple-system", "Segoe UI", "sans-serif"],
});

const jetbrains = localFont({
  src: "../public/fonts/jetbrains-mono.woff2",
  weight: "400 800",
  style: "normal",
  variable: "--font-jetbrains",
  display: "swap",
  fallback: ["ui-monospace", "SFMono-Regular", "Consolas", "monospace"],
});

const caveat = localFont({
  src: "../public/fonts/caveat-latin-400.woff2",
  weight: "400 700",
  style: "normal",
  variable: "--font-caveat",
  display: "swap",
  preload: false,
  fallback: ["Segoe Script", "Bradley Hand", "cursive"],
});

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#0f1e36",
};

export const metadata: Metadata = {
  ...(baseUrl ? { metadataBase: new URL(baseUrl) } : {}),
  title: "Vowed — Undangan Pernikahan Digital",
  description: "Undangan pernikahan digital",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${cormorant.variable} ${jakarta.variable} ${jetbrains.variable} ${caveat.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
