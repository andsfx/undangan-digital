import { InvitationTheme } from "@/components/invitation/theme";
import { designTokensSchema } from "@/lib/invitation/types";

/**
 * Guest slug tidak dikenal tetap HTTP 200 supaya tautan tidak terlihat seperti
 * halaman rusak dan tidak membocorkan daftar tamu.
 */
export function PrivateInvitation({ slug }: { slug: string }) {
  return (
    <InvitationTheme tokens={designTokensSchema.parse({})} themeKey="editorial-ivory">
      <main className="inv-private">
        <div className="inv-private__card">
          <h1 className="inv-private__title">Undangan ini bersifat privat</h1>
          <p className="inv-private__text">
            Tautan yang Anda buka tidak dikenali. Mohon gunakan tautan yang dikirim langsung oleh
            mempelai, atau hubungi mereka untuk mendapatkan tautan yang benar.
          </p>
          <a className="inv-button inv-button--ghost" href={`/${encodeURIComponent(slug)}`}>
            Buka undangan umum
          </a>
        </div>
      </main>
    </InvitationTheme>
  );
}
