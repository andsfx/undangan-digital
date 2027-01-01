"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { removeMusic, updateSettings, uploadMusic } from "@/lib/dashboard/actions/settings";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/dashboard/form-state";
import { notifyPreviewRefresh } from "@/lib/dashboard/preview-sync";
import { GUEST_TITLES } from "@/lib/dashboard/guest-utils";
import { themeContrastIssues } from "@/lib/invitation/contrast";
import { samePalette, themePreset, type ThemeColors } from "@/lib/invitation/themes";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { FileDropzone } from "@/components/dashboard/file-dropzone";
import { StickySaveBar } from "@/components/dashboard/sticky-save-bar";
import { FieldError, FormAlert, INPUT_CLASS } from "@/components/dashboard/form-ui";

interface SectionOption {
  key: string;
  label: string;
}

const COLOR_FIELDS: { token: keyof ThemeColors; name: string; label: string }[] = [
  { token: "bg", name: "color_bg", label: "Latar" },
  { token: "surface", name: "color_surface", label: "Kartu" },
  { token: "text", name: "color_text", label: "Teks" },
  { token: "muted", name: "color_muted", label: "Teks sekunder" },
  { token: "accent", name: "color_accent", label: "Aksen" },
];

function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

function Toggle({
  id,
  label,
  checked,
  onCheckedChange,
  hint,
}: {
  id: string;
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  hint?: string;
}) {
  return (
    <label htmlFor={id} className="flex min-h-11 items-start gap-2 py-1 text-sm text-[var(--bp-ink)]">
      <input
        id={id}
        name={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onCheckedChange(event.target.checked)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="mt-0.5 h-4 w-4 rounded border-[var(--bp-line-strong)]"
      />
      <span>
        {label}
        {hint ? <span id={`${id}-hint`} className="block text-xs text-[var(--bp-muted)]">{hint}</span> : null}
      </span>
    </label>
  );
}

export function ThemeForm({
  invitationId,
  canEdit,
  slug,
  status,
  couple,
  themeKey: initialThemeKey,
  colors: initialColors,
  sections,
  sectionOrder: initialOrder,
  sectionVisibility: initialVisibility,
  dressCodeEnabled,
  dressCodeText,
  dressCodeColors: initialDressColors,
  liveStreamEnabled,
  liveStreamUrl,
  musicEnabled,
  musicTrackPath,
  rsvpDeadline,
  guestTitleDefault,
  allowGuestMessage,
  settingsError,
}: {
  invitationId: string;
  canEdit: boolean;
  slug: string;
  status: string;
  couple: string;
  themeKey: string;
  colors: ThemeColors;
  sections: SectionOption[];
  sectionOrder: string[];
  sectionVisibility: Record<string, boolean>;
  dressCodeEnabled: boolean;
  dressCodeText: string | null;
  dressCodeColors: string[];
  liveStreamEnabled: boolean;
  liveStreamUrl: string | null;
  musicEnabled: boolean;
  musicTrackPath: string | null;
  rsvpDeadline: string | null;
  guestTitleDefault: string;
  allowGuestMessage: boolean;
  settingsError: string | null;
}) {
  const router = useRouter();
  const [settingsState, settingsAction, settingsPending] = useActionState(
    updateSettings,
    INITIAL_ACTION_STATE,
  );
  const [uploadState, uploadAction, uploadPending] = useActionState(
    uploadMusic,
    INITIAL_ACTION_STATE,
  );
  const [removeState, removeAction, removePending] = useActionState(
    removeMusic,
    INITIAL_ACTION_STATE,
  );

  const selectedPreset = themePreset(initialThemeKey);
  const [colors, setColors] = useState<ThemeColors>(initialColors);
  const [order, setOrder] = useState<string[]>(initialOrder);
  const [visibility, setVisibility] = useState<Record<string, boolean>>(initialVisibility);
  const [dressColors, setDressColors] = useState<string[]>(initialDressColors);
  const [dressColorDraft, setDressColorDraft] = useState("#f2b8a2");
  const [settingsInputs, setSettingsInputs] = useState({
    dressCodeEnabled,
    dressCodeText: dressCodeText ?? "",
    liveStreamEnabled,
    liveStreamUrl: liveStreamUrl ?? "",
    rsvpDeadline: rsvpDeadline ?? "",
    guestTitleDefault,
    allowGuestMessage,
    musicEnabled,
  });
  const initialSettings = {
    colors: initialColors,
    order: initialOrder,
    visibility: initialVisibility,
    dressColors: initialDressColors,
    inputs: settingsInputs,
  };
  const savedSettingsRef = useRef(initialSettings);
  const submittedSettingsRef = useRef(initialSettings);
  const [isDirty, setIsDirty] = useState(false);
  const [musicResetKey, setMusicResetKey] = useState(0);
  const [dismissedSettingsState, setDismissedSettingsState] = useState<ActionState | null>(null);
  const [musicFeedback, setMusicFeedback] = useState<"upload" | "remove" | null>(null);
  const dirtyRef = useRef(false);

  function markDirty() {
    dirtyRef.current = true;
    setIsDirty(true);
    if (settingsState.ok) setDismissedSettingsState(settingsState);
  }

  // Baseline terakhir diterima server tetap tersedia selama refresh berjalan.
  function discardChanges() {
    const saved = savedSettingsRef.current;
    dirtyRef.current = false;
    setIsDirty(false);
    setDismissedSettingsState(settingsState);
    setColors(saved.colors);
    setOrder(saved.order);
    setVisibility(saved.visibility);
    setDressColors(saved.dressColors);
    setSettingsInputs(saved.inputs);
    setDressColorDraft("#f2b8a2");
  }

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  // Semua input pengaturan controlled agar reset otomatis React 19 tidak
  // menghapus isian, baik saat validasi maupun penyimpanan gagal.
  useEffect(() => {
    if (settingsState.ok) {
      savedSettingsRef.current = submittedSettingsRef.current;
      dirtyRef.current = false;
      setIsDirty(false);
      router.refresh();
      notifyPreviewRefresh();
    }
  }, [settingsState, router]);

  useEffect(() => {
    if (uploadState.message || uploadState.ok || Object.keys(uploadState.fieldErrors ?? {}).length) {
      setMusicFeedback("upload");
    }
    if (uploadState.ok) {
      setMusicResetKey((key) => key + 1);
      router.refresh();
      notifyPreviewRefresh();
    }
  }, [uploadState, router]);

  useEffect(() => {
    if (removeState.message || removeState.ok || Object.keys(removeState.fieldErrors ?? {}).length) {
      setMusicFeedback("remove");
    }
    if (removeState.ok) {
      router.refresh();
      notifyPreviewRefresh();
    }
  }, [removeState, router]);

  const settingsFeedback = dismissedSettingsState === settingsState ? INITIAL_ACTION_STATE : settingsState;
  const errors = settingsFeedback.fieldErrors ?? {};
  const musicPending = uploadPending || removePending;
  const sectionsByKey = new Map(sections.map((section) => [section.key, section]));
  const presetMatches = samePalette(colors, selectedPreset.colors);
  const contrastIssues = themeContrastIssues(colors);

  function moveSection(key: string, direction: -1 | 1) {
    setOrder((previous) => {
      const index = previous.indexOf(key);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= previous.length) return previous;
      // Sampul selalu di posisi pertama (dirender shell, bukan sections).
      if (previous[index] === "cover" || previous[target] === "cover") return previous;
      const next = [...previous];
      const swap = next[target];
      next[target] = next[index];
      next[index] = swap;
      return next;
    });
    markDirty();
  }

  function addDressColor() {
    if (dressColors.length >= 6) return;
    if (!isHexColor(dressColorDraft)) return;
    setDressColors((previous) => [...previous, dressColorDraft.toLowerCase()]);
    markDirty();
  }

  const activeMusicName = musicTrackPath ? musicTrackPath.split("/").pop() : null;

  return (
    <div className="space-y-8">
      <header className="bp-sec-head">
        <div className="min-w-0">
          <p className="bp-label">Manifest tampilan</p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-[-0.015em]">
            Tema &amp; pengaturan
          </h1>
        <p className="mt-1 text-sm text-[var(--bp-muted)]">
          {status === "active" ? (
            <>
              Perubahan langsung berlaku di halaman publik{" "}
              <a
                href={`/${slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center underline underline-offset-4"
              >
                /{slug}
              </a>
              .
            </>
          ) : (
            <>
              Undangan belum aktif.{" "}
              <a
                href={`/dashboard/${invitationId}/preview`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center underline underline-offset-4"
              >
                Buka pratinjau
              </a>{" "}
              untuk melihat hasilnya sebelum dipublikasikan.
            </>
          )}
        </p>
        </div>
      </header>

      {settingsError ? (
        <p role="alert" className="rounded-[10px] border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]">
          {settingsError}
        </p>
      ) : null}

      {!canEdit ? (
        <p role="status" className="text-sm text-[var(--bp-muted)]">
          Akses Anda hanya lihat. Pemilik atau editor dapat mengubah tema dan pengaturan.
        </p>
      ) : null}

      <form
        action={settingsAction}
        onSubmit={() => {
          submittedSettingsRef.current = { colors, order, visibility, dressColors, inputs: settingsInputs };
          setDismissedSettingsState(settingsState);
        }}
        className="space-y-6"
        onChange={markDirty}
        aria-busy={settingsPending}
      >
        <input type="hidden" name="invitationId" value={invitationId} />
        <FormAlert state={settingsFeedback} />
        <p className="text-xs text-[var(--bp-muted)]">
          Semua bagian disimpan bersama. Pengaturan lanjutan bisa dibuka satu per satu.
        </p>

        <fieldset disabled={!canEdit || settingsPending} className="min-w-0 space-y-6">
        <section className="bp-panel p-6 sm:p-8">
          <h2
            id="theme_key"
            tabIndex={-1}
            aria-describedby={errors.theme_key ? "theme_key-error" : undefined}
            className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]"
          >Tema</h2>
          <p className="mt-1 text-sm text-[var(--bp-muted)]">
            Undangan memakai tema {selectedPreset.label} sebagai dasar; Anda tetap bisa menyesuaikan warnanya di bawah.
          </p>

          <input type="hidden" name="theme_key" value={selectedPreset.key} />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[var(--bp-deep)] bg-[var(--bp-paper)]/60 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold text-[var(--bp-ink)]">{selectedPreset.label}</span>
              <span className="bp-badge bp-badge--gold">Tema aktif</span>
              <span className="flex gap-1.5" aria-hidden="true">
                {Object.values(selectedPreset.colors).map((color) => (
                  <span
                    key={color}
                    className="h-5 w-5 rounded-full border border-black/10"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </span>
            </div>
            {presetMatches ? null : (
              <button
                type="button"
                onClick={() => {
                  setColors({ ...selectedPreset.colors });
                  markDirty();
                }}
                className="bp-button bp-button--ghost bp-button--sm"
              >
                Reset ke {selectedPreset.label}
              </button>
            )}
          </div>
          <FieldError id="theme_key" message={errors.theme_key} />
          {presetMatches ? null : (
            <p className="mt-2 text-xs text-[var(--bp-muted)]">
              Warna tersimpan berbeda dari palet standar {selectedPreset.label}.
            </p>
          )}

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {COLOR_FIELDS.map((colorField) => (
              <div key={colorField.name}>
                <label htmlFor={colorField.name} className="bp-label block">
                  {colorField.label}
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    id={colorField.name}
                    name={colorField.name}
                    type="color"
                    value={isHexColor(colors[colorField.token]) ? colors[colorField.token] : "#000000"}
                    onChange={(changeEvent) =>
                      setColors((previous) => ({
                        ...previous,
                        [colorField.token]: changeEvent.target.value,
                      }))
                    }
                    aria-invalid={errors[colorField.name] ? true : undefined}
                    aria-describedby={
                      errors[colorField.name] ? `${colorField.name}-error` : undefined
                    }
                    className="h-11 w-12 cursor-pointer rounded border border-[var(--bp-line-strong)]"
                  />
                  <code className="text-xs text-[var(--bp-muted)]">{colors[colorField.token]}</code>
                </div>
                <FieldError id={colorField.name} message={errors[colorField.name]} />
              </div>
            ))}
          </div>

          {contrastIssues.length > 0 ? (
            <div
              role="status"
              aria-live="polite"
              className="mt-4 rounded-xl border border-[rgba(184,150,90,0.55)] bg-[var(--bp-gold-soft)] p-4 text-sm text-[var(--bp-ink)]"
            >
              <p className="font-medium">Kontras warna belum aman dibaca.</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                {contrastIssues.map((issue) => (
                  <li key={`${issue.field}-${issue.message}`}>{issue.message}</li>
                ))}
              </ul>
              <p className="mt-2 text-xs">Pilih preset atau perbaiki warna sebelum menyimpan.</p>
            </div>
          ) : null}

          <details className="mt-6">
            <summary className="min-h-11 cursor-pointer text-sm font-medium text-[var(--bp-ink)]">
              Pratinjau warna langsung
            </summary>
            <p className="mt-1 text-xs text-[var(--bp-muted)]">
              Contoh boarding pass dengan warna pilihan saat ini. Waktu dan lokasi hanya contoh.
            </p>
            <figure className="mt-3">
            <div
              className="rounded-xl p-3 sm:p-4"
              style={{ backgroundColor: colors.bg, color: colors.text, fontFamily: "var(--font-ui)" }}
            >
              <article className="mx-auto w-full max-w-[370px]" aria-label="Contoh boarding pass undangan">
                <div
                  className="rounded-t-2xl px-5 pb-6 pt-4"
                  style={{
                    background: `radial-gradient(circle at 0 100%, transparent 10px, ${colors.surface} 10.5px) left top / 51% 100% no-repeat, radial-gradient(circle at 100% 100%, transparent 10px, ${colors.surface} 10.5px) right top / 51% 100% no-repeat`,
                  }}
                >
                  <p
                    className="border-b pb-3 font-mono text-[0.6875rem] uppercase tracking-[0.13em]"
                    style={{ color: colors.muted, borderColor: `color-mix(in srgb, ${colors.accent} 18%, transparent)` }}
                  >
                    Boarding pass · Contoh tampilan
                  </p>
                  <h3
                    className="my-5 break-words text-center text-3xl font-semibold leading-tight tracking-[-0.015em]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {couple}
                  </h3>
                  <dl className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,8rem),1fr))]">
                    <div className="min-w-0">
                      <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.13em]" style={{ color: colors.muted }}>
                        Waktu · Contoh
                      </dt>
                      <dd className="mt-1 text-sm">10.00–12.00 WIB</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.13em]" style={{ color: colors.muted }}>
                        Lokasi · Contoh
                      </dt>
                      <dd className="mt-1 break-words text-sm">Gedung resepsi</dd>
                    </div>
                  </dl>
                </div>
                <div
                  className="rounded-b-2xl px-5 pb-4 pt-5 text-center"
                  style={{
                    background: `repeating-linear-gradient(90deg, color-mix(in srgb, ${colors.accent} 50%, transparent) 0 6px, transparent 6px 12px) 16px 0 / calc(100% - 32px) 1px no-repeat, radial-gradient(circle at 0 0, transparent 10px, ${colors.surface} 10.5px) left top / 51% 100% no-repeat, radial-gradient(circle at 100% 0, transparent 10px, ${colors.surface} 10.5px) right top / 51% 100% no-repeat`,
                  }}
                >
                  <span
                    className="flex min-h-11 items-center justify-center rounded-[10px] px-4 py-2 font-mono text-[0.6875rem] uppercase tracking-[0.13em]"
                    style={{ backgroundColor: colors.accent, color: colors.surface }}
                  >
                    Buka undangan
                  </span>
                  <p className="mt-2 text-xs" style={{ color: colors.muted }}>
                    Contoh tombol, tidak dapat diklik.
                  </p>
                </div>
              </article>
            </div>
            </figure>
          </details>
        </section>

        <h2 className="bp-label pt-2">Pengaturan tambahan</h2>

        <details className="bp-panel">
          <summary
            id="section_order"
            aria-invalid={errors.section_order ? true : undefined}
            aria-describedby={errors.section_order ? "section_order-error" : undefined}
            className="min-h-11 cursor-pointer p-6 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]"
          >
            Urutan &amp; visibilitas section
          </summary>
          <div className="px-6 pb-6">
          <p className="text-sm text-[var(--bp-muted)]">
            Cover selalu tampil dan tidak bisa dipindah. Section lain bisa diurutkan
            dan disembunyikan.
          </p>

          {order.map((key) => {
            const index = order.indexOf(key);
            const section = sectionsByKey.get(key);
            return (
              <div key={key} className="flex flex-wrap items-center gap-3 border-b border-[var(--bp-line)] py-2">
                <label className="flex min-h-11 min-w-[12rem] items-center gap-2 text-sm text-[var(--bp-ink)]">
                  <input
                    type="checkbox"
                    name={`visible_${key}`}
                    checked={key === "cover" ? true : visibility[key] !== false}
                    disabled={key === "cover"}
                    onChange={(changeEvent) =>
                      setVisibility((previous) => ({
                        ...previous,
                        [key]: changeEvent.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-[var(--bp-line-strong)]"
                  />
                  {section?.label ?? key}
                </label>
                {key === "cover" ? (
                  <span className="text-xs text-[var(--bp-muted)]">selalu tampil</span>
                ) : (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => moveSection(key, -1)}
                      disabled={index <= 1}
                      aria-label={`Naikkan ${section?.label ?? key}`}
                      className="bp-button bp-button--ghost min-h-11 min-w-11 px-0"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSection(key, 1)}
                      disabled={index === order.length - 1}
                      aria-label={`Turunkan ${section?.label ?? key}`}
                      className="bp-button bp-button--ghost min-h-11 min-w-11 px-0"
                    >
                      ↓
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {order.map((key) => (
            <input key={`order-${key}`} type="hidden" name="section_order" value={key} />
          ))}
          <FieldError id="section_order" message={errors.section_order} />
          </div>
        </details>

        <details className="bp-panel">
          <summary className="min-h-11 cursor-pointer p-6 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            Dress code
          </summary>
          <div className="px-6 pb-6">
          <div>
            <Toggle
              id="dress_code_enabled"
              label="Tampilkan dress code di bagian acara"
              checked={settingsInputs.dressCodeEnabled}
              onCheckedChange={(checked) => setSettingsInputs((previous) => ({ ...previous, dressCodeEnabled: checked }))}
            />
          </div>
          <div className="mt-4">
            <label htmlFor="dress_code_text" className="bp-label block">
              Catatan dress code
            </label>
            <textarea
              id="dress_code_text"
              name="dress_code_text"
              rows={2}
              maxLength={300}
              value={settingsInputs.dressCodeText}
              onChange={(event) => setSettingsInputs((previous) => ({ ...previous, dressCodeText: event.target.value }))}
              aria-invalid={errors.dress_code_text ? true : undefined}
              aria-describedby={errors.dress_code_text ? "dress_code_text-error" : undefined}
              className={INPUT_CLASS}
            />
            <FieldError id="dress_code_text" message={errors.dress_code_text} />
          </div>

          <div className="mt-4">
            <p className="text-sm font-medium text-[var(--bp-ink)]">Warna dress code (maks. 6)</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {dressColors.map((color, index) => (
                <span
                  key={`${color}-${index}`}
                  className="flex items-center gap-1 rounded-full border border-[var(--bp-line)] py-1 pl-2 pr-1"
                >
                  <span
                    className="h-4 w-4 rounded-full border border-black/10"
                    style={{ backgroundColor: color }}
                  />
                  <code className="text-xs">{color}</code>
                  <button
                    type="button"
                    onClick={() => {
                      setDressColors((previous) =>
                        previous.filter((_, position) => position !== index),
                      );
                      markDirty();
                    }}
                    aria-label={`Hapus warna ${color}`}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-xs text-[var(--bp-muted)] hover:bg-[var(--bp-stub)]"
                  >
                    ×
                  </button>
                  <input type="hidden" name="dress_color" value={color} />
                </span>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input
                id="dress_code_colors"
                type="color"
                aria-label="Warna dress code baru"
                value={dressColorDraft}
                onChange={(changeEvent) => setDressColorDraft(changeEvent.target.value)}
                aria-invalid={errors.dress_code_colors ? true : undefined}
                aria-describedby={errors.dress_code_colors ? "dress_code_colors-error" : undefined}
                className="h-11 w-12 cursor-pointer rounded border border-[var(--bp-line-strong)]"
              />
              <button
                type="button"
                onClick={addDressColor}
                disabled={dressColors.length >= 6}
                className="bp-button bp-button--ghost"
              >
                Tambah warna
              </button>
            </div>
            <FieldError id="dress_code_colors" message={errors.dress_code_colors} />
          </div>
          </div>
        </details>

        <details className="bp-panel">
          <summary className="min-h-11 cursor-pointer p-6 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            Live streaming
          </summary>
          <div className="px-6 pb-6">
          <div>
            <Toggle
              id="live_stream_enabled"
              label="Tampilkan bagian live streaming"
              checked={settingsInputs.liveStreamEnabled}
              onCheckedChange={(checked) => setSettingsInputs((previous) => ({ ...previous, liveStreamEnabled: checked }))}
            />
          </div>
          <div className="mt-4">
            <label htmlFor="live_stream_url" className="bp-label block">
              URL live streaming
            </label>
            <input
              id="live_stream_url"
              name="live_stream_url"
              type="url"
              value={settingsInputs.liveStreamUrl}
              onChange={(event) => setSettingsInputs((previous) => ({ ...previous, liveStreamUrl: event.target.value }))}
              placeholder="https://youtube.com/live/..."
              aria-invalid={errors.live_stream_url ? true : undefined}
              aria-describedby={errors.live_stream_url ? "live_stream_url-error" : undefined}
              className={INPUT_CLASS}
            />
            <FieldError id="live_stream_url" message={errors.live_stream_url} />
          </div>
          </div>
        </details>

        <details className="bp-panel">
          <summary className="min-h-11 cursor-pointer p-6 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            RSVP &amp; ucapan
          </summary>
          <div className="px-6 pb-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rsvp_deadline" className="bp-label block">
                Batas RSVP
              </label>
              <input
                id="rsvp_deadline"
                name="rsvp_deadline"
                type="date"
                value={settingsInputs.rsvpDeadline}
                onChange={(event) => setSettingsInputs((previous) => ({ ...previous, rsvpDeadline: event.target.value }))}
                aria-invalid={errors.rsvp_deadline ? true : undefined}
                aria-describedby={`rsvp_deadline-hint${errors.rsvp_deadline ? " rsvp_deadline-error" : ""}`}
                className={INPUT_CLASS}
              />
              <p id="rsvp_deadline-hint" className="mt-1 text-xs text-[var(--bp-muted)]">
                Kosongkan bila tidak ada batas. Berlaku sampai akhir hari (WIB).
              </p>
              <FieldError id="rsvp_deadline" message={errors.rsvp_deadline} />
            </div>

            <div>
              <label htmlFor="guest_title_default" className="bp-label block">
                Gelar default tamu baru
              </label>
              <select
                id="guest_title_default"
                name="guest_title_default"
                value={settingsInputs.guestTitleDefault}
                onChange={(event) => setSettingsInputs((previous) => ({ ...previous, guestTitleDefault: event.target.value }))}
                aria-invalid={errors.guest_title_default ? true : undefined}
                aria-describedby={errors.guest_title_default ? "guest_title_default-error" : undefined}
                className={INPUT_CLASS}
              >
                {GUEST_TITLES.map((title) => (
                  <option key={title.value} value={title.value}>
                    {title.label}
                  </option>
                ))}
              </select>
              <FieldError id="guest_title_default" message={errors.guest_title_default} />
            </div>
          </div>

          <div className="mt-4">
            <Toggle
              id="allow_guest_message"
              label="Izinkan tamu mengirim ucapan"
              checked={settingsInputs.allowGuestMessage}
              onCheckedChange={(checked) => setSettingsInputs((previous) => ({ ...previous, allowGuestMessage: checked }))}
            />
          </div>
          </div>
        </details>

        <details className="bp-panel">
          <summary className="min-h-11 cursor-pointer p-6 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            Musik latar
          </summary>
          <div className="px-6 pb-6">
            <Toggle
              id="music_enabled"
              label="Putar musik di halaman undangan"
              hint={
                activeMusicName
                  ? `Berkas aktif: ${activeMusicName}. Unggah atau ganti berkas di panel Berkas musik tepat di bawah.`
                  : "Belum ada berkas musik. Unggah audio di panel Berkas musik tepat di bawah."
              }
              checked={settingsInputs.musicEnabled}
              onCheckedChange={(checked) => setSettingsInputs((previous) => ({ ...previous, musicEnabled: checked }))}
            />
          </div>
        </details>

        {canEdit ? (
          <button
            type="submit"
            disabled={settingsPending}
            className="bp-button"
          >
            {settingsPending ? "Menyimpan…" : "Simpan pengaturan"}
          </button>
        ) : null}
        </fieldset>
        <StickySaveBar
          visible={canEdit && isDirty}
          pending={settingsPending}
          onDiscard={discardChanges}
          submitLabel="Simpan pengaturan"
        />
        {canEdit && isDirty ? <div aria-hidden="true" className="bp-save-spacer" /> : null}
      </form>

      <section className="bp-panel p-6 sm:p-8">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">Berkas musik</h2>
        <p className="mt-1 text-sm text-[var(--bp-muted)]">
          {activeMusicName ? (
            <>
              Berkas aktif: <code className="text-xs">{activeMusicName}</code>
              {musicEnabled ? " (diputar)" : " (belum diaktifkan)"}
            </>
          ) : (
            "Belum ada berkas musik."
          )}
        </p>

        {canEdit ? (
        <form
          action={uploadAction}
          onSubmit={() => setMusicFeedback(null)}
          aria-busy={musicPending}
          className="mt-4 space-y-3"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <FormAlert state={musicFeedback === "upload" ? uploadState : INITIAL_ACTION_STATE} />
          <FileDropzone
            id="music-file"
            name="file"
            accept="audio/*"
            required
            disabled={musicPending}
            label="Unggah berkas audio"
            emptyLabel="Klik untuk memilih atau tarik berkas audio ke sini."
            hint="Maksimal 4 MB, hanya audio/*."
            onFilesChange={() => setMusicFeedback(null)}
            resetKey={musicResetKey}
          />
          <button
            type="submit"
            disabled={musicPending}
            className="bp-button"
          >
            {uploadPending ? "Mengunggah…" : "Unggah musik"}
          </button>
        </form>
        ) : null}

        {canEdit ? (
        <form
          action={removeAction}
          onSubmit={() => setMusicFeedback(null)}
          aria-busy={musicPending}
          className="mt-4 space-y-2 border-t border-[var(--bp-line)] pt-4"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <FormAlert state={musicFeedback === "remove" ? removeState : INITIAL_ACTION_STATE} />
          <ConfirmSubmit
            title="Hapus musik?"
            message="Berkas musik dilepas dari undangan. Unggah ulang bila ingin memakainya lagi."
            disabled={musicPending || !musicTrackPath}
            className="bp-button bp-button--danger"
          >
            {removePending ? "Menghapus…" : "Hapus musik"}
          </ConfirmSubmit>
        </form>
        ) : null}
      </section>
    </div>
  );
}
