"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { updateWhatsappTemplates } from "@/lib/dashboard/actions/settings";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import { WHATSAPP_MAX_LENGTH, WHATSAPP_PRESETS, type WhatsappTemplates } from "@/lib/dashboard/whatsapp";
import { FieldError, FormAlert, INPUT_CLASS } from "@/components/dashboard/form-ui";

export function WhatsappTemplatesForm({
  invitationId,
  templates,
  canEdit,
  unavailable,
}: {
  invitationId: string;
  templates: WhatsappTemplates;
  canEdit: boolean;
  unavailable: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(templates);
  const [state, action, pending] = useActionState(async (previous: typeof INITIAL_ACTION_STATE, data: FormData) => {
    const result = await updateWhatsappTemplates(previous, data);
    if (result.ok) router.refresh();
    return result;
  }, INITIAL_ACTION_STATE);

  return (
    <details className="bp-panel">
      <summary className="cursor-pointer px-5 py-4 text-sm font-semibold">Template WhatsApp</summary>
      <form action={action} aria-labelledby="whatsapp-templates-heading" className="space-y-5 border-t border-[var(--bp-line)] p-5">
        <input type="hidden" name="invitationId" value={invitationId} />
        <div>
          <h2 id="whatsapp-templates-heading" className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">Pesan untuk setiap kategori</h2>
          <p className="mt-2 text-sm text-[var(--bp-muted)]">
            Keluarga memakai pesan formal, teman memakai pesan santai, dan kantor memakai pesan rekan kantor.
            Kategori lain memakai template bawaan yang dipilih di bawah.
          </p>
          <p id="whatsapp-placeholders" className="mt-2 text-xs text-[var(--bp-muted)]">
            Sisipkan {"{nama}"}, {"{mempelai}"}, {"{link}"}, {"{acara}"}, atau {"{kursi}"}.
            Nama acara dan kuota kursi mengikuti data setiap tamu.
          </p>
        </div>
        {unavailable ? <p role="alert" className="text-sm text-[var(--bp-danger-strong)]">Template gagal dimuat. Muat ulang halaman sebelum mengirim pesan atau menyimpan perubahan.</p> : null}
        <FormAlert state={state} />
        <fieldset disabled={!canEdit || pending || unavailable} className="space-y-2">
          <legend className="text-sm font-medium">Template bawaan untuk kategori lain</legend>
          <div className="space-y-1">
            {WHATSAPP_PRESETS.map((preset) => (
              <label key={preset.key} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input type="radio" name="preset" value={preset.key} checked={draft.preset === preset.key}
                  onChange={() => setDraft((current) => ({ ...current, preset: preset.key }))}
                  className="accent-[var(--bp-deep)]"
                  aria-describedby={state.fieldErrors?.preset ? "wa-preset-error" : undefined} />
                {preset.label}
              </label>
            ))}
          </div>
          <FieldError id="wa-preset" message={state.fieldErrors?.preset} />
        </fieldset>
        <div>
          <label htmlFor="wa-reminder" className="block text-sm font-medium">
            Pengingat tamu yang belum RSVP (wajib)
          </label>
          <p id="wa-reminder-hint" className="mt-1 text-xs text-[var(--bp-muted)]">
            Dipakai tombol “Ingatkan via WhatsApp” di halaman RSVP. Placeholder yang tersedia:{" "}
            {"{nama}"}, {"{mempelai}"}, {"{link}"}. Maksimal {WHATSAPP_MAX_LENGTH} karakter.
          </p>
          <textarea
            id="wa-reminder"
            name="reminder"
            rows={3}
            required
            value={draft.reminder}
            readOnly={!canEdit}
            disabled={pending || unavailable}
            onChange={(event) =>
              setDraft((current) => ({ ...current, reminder: event.target.value }))
            }
            aria-invalid={Boolean(state.fieldErrors?.reminder)}
            aria-describedby={`wa-reminder-hint${state.fieldErrors?.reminder ? " wa-reminder-error" : ""}`}
            className={INPUT_CLASS}
          />
          <p className="mt-1 text-xs text-[var(--bp-muted)]">
            {draft.reminder.length.toLocaleString("id-ID")} /{" "}
            {WHATSAPP_MAX_LENGTH.toLocaleString("id-ID")} karakter
          </p>
          <FieldError id="wa-reminder" message={state.fieldErrors?.reminder} />
        </div>
        {WHATSAPP_PRESETS.map((preset) => {
          const id = `wa-${preset.key}`;
          const error = state.fieldErrors?.[`body_${preset.key}`];
          return (
            <div key={preset.key}>
              <label htmlFor={id} className="block text-sm font-medium">{preset.label} (wajib)</label>
              <p id={`${id}-hint`} className="mt-1 text-xs text-[var(--bp-muted)]">{preset.hint} Maksimal {WHATSAPP_MAX_LENGTH} karakter.</p>
              <textarea id={id} name={`body_${preset.key}`} rows={4} required
                value={draft.bodies[preset.key]} readOnly={!canEdit} disabled={pending || unavailable}
                onChange={(event) => setDraft((current) => ({ ...current, bodies: { ...current.bodies, [preset.key]: event.target.value } }))}
                aria-invalid={Boolean(error)} aria-describedby={`whatsapp-placeholders ${id}-hint${error ? ` ${id}-error` : ""}`}
                className={INPUT_CLASS} />
              <p className="mt-1 text-xs text-[var(--bp-muted)]">{draft.bodies[preset.key].length.toLocaleString("id-ID")} / {WHATSAPP_MAX_LENGTH.toLocaleString("id-ID")} karakter</p>
              <FieldError id={id} message={error} />
            </div>
          );
        })}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!canEdit || pending || unavailable} className="bp-button">{pending ? "Menyimpan..." : "Simpan template"}</button>
          <p className="text-xs text-[var(--bp-muted)]">Pesan memakai versi tersimpan. Perubahan berlaku setelah disimpan, termasuk di perangkat anggota tim.</p>
        </div>
      </form>
    </details>
  );
}
