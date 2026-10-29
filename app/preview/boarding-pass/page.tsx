import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Preview Boarding Pass — Undangan Digital",
  robots: { index: false, follow: false },
};

export default function BoardingPassPreview() {
  return (
    <iframe
      src="/preview/boarding-pass.html"
      title="Preview arah Boarding Pass"
      className="fixed inset-0 h-dvh w-full border-0"
    />
  );
}
