import { permanentRedirect } from "next/navigation";

/**
 * The boarding-pass preview has been superseded by the real invitation and
 * landing surfaces. Keep the old URL working as a permanent handoff.
 */
export default function BoardingPassPreviewPage() {
  permanentRedirect("/demo-undangan/budi-santoso");
}
