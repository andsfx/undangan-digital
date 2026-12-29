"use client";

import { CreateInvitationForm } from "./create-invitation-form";

/**
 * Tombol primer "Buat undangan baru" untuk daftar undangan yang sudah berisi.
 * Panel form dibuka lewat <details> agar tetap berfungsi tanpa JavaScript;
 * ringkasan bergaya bp-button sejajar judul halaman.
 */
export function CreateInvitationToggle() {
  return (
    <details className="relative">
      <summary className="bp-button list-none [&::-webkit-details-marker]:hidden">
        Buat undangan baru
      </summary>
      <div className="bp-panel absolute right-0 z-30 mt-2 w-[min(92vw,32rem)] p-5 shadow-[var(--bp-shadow)] sm:p-6">
        <CreateInvitationForm plain />
      </div>
    </details>
  );
}
