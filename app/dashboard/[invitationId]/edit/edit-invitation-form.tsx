"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { updateInvitation } from "@/lib/dashboard/actions/invitations";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import { notifyPreviewRefresh } from "@/lib/dashboard/preview-sync";
import {
  formatClosingFamily,
  formatParents,
  normalizeParentName,
  parseParents,
} from "@/lib/invitation/parents";
import { StickySaveBar } from "@/components/dashboard/sticky-save-bar";
import { FormAlert, TextAreaField, TextField } from "@/components/dashboard/form-ui";

export interface EditableInvitation {
  id: string;
  slug: string;
  status: string;
  groom_nickname: string;
  groom_full_name: string | null;
  groom_parents: string | null;
  bride_nickname: string;
  bride_full_name: string | null;
  bride_parents: string | null;
  quote_text: string | null;
  quote_source: string | null;
  cover_photo_path: string | null;
}

function editableValues(invitation: EditableInvitation) {
  const groomParents = parseParents(invitation.groom_parents);
  const brideParents = parseParents(invitation.bride_parents);
  return {
    groomNickname: invitation.groom_nickname,
    groomFullName: invitation.groom_full_name ?? "",
    groomFatherName: groomParents.father,
    groomMotherName: groomParents.mother,
    brideNickname: invitation.bride_nickname,
    brideFullName: invitation.bride_full_name ?? "",
    brideFatherName: brideParents.father,
    brideMotherName: brideParents.mother,
    quoteText: invitation.quote_text ?? "",
    quoteSource: invitation.quote_source ?? "",
    slug: invitation.slug,
  };
}

function savedFormValues(formData: FormData) {
  const value = (name: string) => String(formData.get(name) ?? "").trim();
  return {
    groomNickname: value("groom_nickname"),
    groomFullName: value("groom_full_name"),
    groomFatherName: normalizeParentName(value("groom_father_name"), "father"),
    groomMotherName: normalizeParentName(value("groom_mother_name"), "mother"),
    brideNickname: value("bride_nickname"),
    brideFullName: value("bride_full_name"),
    brideFatherName: normalizeParentName(value("bride_father_name"), "father"),
    brideMotherName: normalizeParentName(value("bride_mother_name"), "mother"),
    quoteText: value("quote_text"),
    quoteSource: value("quote_source"),
    slug: value("slug"),
  };
}

export function EditInvitationForm({
  invitation,
  canEdit,
}: {
  invitation: EditableInvitation;
  canEdit: boolean;
}) {
  const [values, setValues] = useState(() => editableValues(invitation));
  const [savedValues, setSavedValues] = useState(values);
  const [state, formAction, pending] = useActionState(
    async (previousState: typeof INITIAL_ACTION_STATE, formData: FormData) => {
      const result = await updateInvitation(previousState, formData);
      if (result.ok) {
        const saved = savedFormValues(formData);
        setValues(saved);
        setSavedValues(saved);
        notifyPreviewRefresh();
      }
      return result;
    },
    INITIAL_ACTION_STATE,
  );
  const errors = state.fieldErrors ?? {};
  const isDraft = invitation.status === "draft";
  const isDirty = JSON.stringify(values) !== JSON.stringify(savedValues);
  const {
    groomNickname, groomFullName, groomFatherName, groomMotherName,
    brideNickname, brideFullName, brideFatherName, brideMotherName,
    quoteText, quoteSource, slug,
  } = values;

  function updateValue(key: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isDirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const groomParentsPreview = formatParents({
    father: groomFatherName,
    mother: groomMotherName,
  });
  const brideParentsPreview = formatParents({
    father: brideFatherName,
    mother: brideMotherName,
  });
  const closingFamilyPreview = formatClosingFamily(groomParentsPreview, brideParentsPreview);

  const groomDisplayName = groomFullName.trim() || groomNickname.trim() || "Mempelai pria";
  const brideDisplayName = brideFullName.trim() || brideNickname.trim() || "Mempelai wanita";
  const coupleShortName = `${groomNickname.trim() || "Pria"} & ${brideNickname.trim() || "Wanita"}`;

  // Urungkan selalu kembali ke simpanan terakhir, termasuk hasil simpan sesi ini.
  function discardChanges() {
    setValues(savedValues);
  }

  return (
    <form
      action={formAction}
      className="space-y-8"
      aria-busy={pending}
    >
      <input type="hidden" name="invitationId" value={invitation.id} />
      <FormAlert state={state} />
      {!canEdit ? (
        <p role="status" className="text-sm text-[var(--bp-muted)]">
          Akses Anda hanya lihat. Pemilik atau editor dapat mengubah undangan.
        </p>
      ) : null}

      <section className="bp-panel p-4 sm:p-6">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            Mempelai &amp; orang tua
          </h2>
          <p className="mt-1 text-sm text-[var(--bp-muted)]">
            Isi nama Bapak dan Ibu tanpa awalan &ldquo;Bapak&rdquo; atau &ldquo;Ibu&rdquo;;
            awalan dan format keluarga besar di penutup diatur otomatis.
          </p>
          <Link
            href={`/dashboard/${invitation.id}/media?kind=couple`}
            className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-[var(--bp-gold-text)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
          >
            Atur foto mempelai di Galeri →
          </Link>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <fieldset className="space-y-4 rounded-xl border border-[var(--bp-line)] p-4">
            <legend className="bp-label px-1">Mempelai pria</legend>
            <TextField
              id="groom_nickname"
              label="Nama panggilan"
              value={groomNickname}
              onChange={(event) => updateValue("groomNickname", event.target.value)}
              placeholder="Rangga"
              maxLength={60}
              error={errors.groom_nickname}
              readOnly={!canEdit || pending}
              required
            />
            <TextField
              id="groom_full_name"
              label="Nama lengkap"
              value={groomFullName}
              onChange={(event) => updateValue("groomFullName", event.target.value)}
              placeholder="Rangga Pratama"
              maxLength={120}
              error={errors.groom_full_name}
              readOnly={!canEdit || pending}
            />
            <div className="border-t border-[var(--bp-line)] pt-4 space-y-4">
              <TextField
                id="groom_father_name"
                label="Nama Bapak"
                value={groomFatherName}
                onChange={(event) => updateValue("groomFatherName", event.target.value)}
                placeholder="H. Sutrisno"
                maxLength={70}
                error={errors.groom_father_name ?? errors.groom_parents}
                readOnly={!canEdit || pending}
              />
              <TextField
                id="groom_mother_name"
                label="Nama Ibu"
                value={groomMotherName}
                onChange={(event) => updateValue("groomMotherName", event.target.value)}
                placeholder="Hj. Ratna"
                maxLength={70}
                error={errors.groom_mother_name}
                readOnly={!canEdit || pending}
              />
            </div>
          </fieldset>

          <fieldset className="space-y-4 rounded-xl border border-[var(--bp-line)] p-4">
            <legend className="bp-label px-1">Mempelai wanita</legend>
            <TextField
              id="bride_nickname"
              label="Nama panggilan"
              value={brideNickname}
              onChange={(event) => updateValue("brideNickname", event.target.value)}
              placeholder="Ayu"
              maxLength={60}
              error={errors.bride_nickname}
              readOnly={!canEdit || pending}
              required
            />
            <TextField
              id="bride_full_name"
              label="Nama lengkap"
              value={brideFullName}
              onChange={(event) => updateValue("brideFullName", event.target.value)}
              placeholder="Ayu Lestari"
              maxLength={120}
              error={errors.bride_full_name}
              readOnly={!canEdit || pending}
            />
            <div className="border-t border-[var(--bp-line)] pt-4 space-y-4">
              <TextField
                id="bride_father_name"
                label="Nama Bapak"
                value={brideFatherName}
                onChange={(event) => updateValue("brideFatherName", event.target.value)}
                placeholder="I Made Wirawan"
                maxLength={70}
                error={errors.bride_father_name ?? errors.bride_parents}
                readOnly={!canEdit || pending}
              />
              <TextField
                id="bride_mother_name"
                label="Nama Ibu"
                value={brideMotherName}
                onChange={(event) => updateValue("brideMotherName", event.target.value)}
                placeholder="Ni Luh Sari"
                maxLength={70}
                error={errors.bride_mother_name}
                readOnly={!canEdit || pending}
              />
            </div>
          </fieldset>
        </div>

        <details className="mt-5 rounded-xl border border-[var(--bp-line)] bg-[var(--bp-stub)]/45 p-4">
          <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2">
            <span className="bp-label">Pratinjau teks kartu mempelai &amp; penutup</span>
          </summary>

          <Link
            href={`/dashboard/${invitation.id}/preview`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--bp-gold-text)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
          >
            Buka pratinjau penuh
          </Link>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--bp-line)] bg-[var(--bp-paper)] p-3">
              <p className="bp-label">Kartu mempelai pria</p>
              <p className="mt-1 font-[family-name:var(--font-display)] text-xl font-semibold leading-snug tracking-[-0.01em] text-[var(--bp-ink)]">
                {groomDisplayName}
              </p>
              <p className="mt-0.5 text-xs text-[var(--bp-muted)]">
                {groomParentsPreview ?? "Nama orang tua belum diisi"}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--bp-line)] bg-[var(--bp-paper)] p-3">
              <p className="bp-label">Kartu mempelai wanita</p>
              <p className="mt-1 font-[family-name:var(--font-display)] text-xl font-semibold leading-snug tracking-[-0.01em] text-[var(--bp-ink)]">
                {brideDisplayName}
              </p>
              <p className="mt-0.5 text-xs text-[var(--bp-muted)]">
                {brideParentsPreview ?? "Nama orang tua belum diisi"}
              </p>
            </div>
          </div>

          <div className="mt-3 rounded-lg border border-[var(--bp-line)] bg-[var(--bp-paper)] p-3 text-center">
            <p className="bp-label">Bagian penutup</p>
            <p className="mt-1 font-[family-name:var(--font-display)] text-xl font-semibold leading-snug tracking-[-0.01em] text-[var(--bp-ink)]">
              {coupleShortName}
            </p>
            <p className="mt-0.5 text-xs text-[var(--bp-muted)]">
              {closingFamilyPreview ?? "Baris keluarga besar tampil setelah nama orang tua diisi"}
            </p>
          </div>
        </details>
      </section>

      <section className="bp-panel p-4 sm:p-6">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
          Kutipan
        </h2>
        <div className="mt-4 space-y-4">
          <TextAreaField
            id="quote_text"
            label="Teks kutipan"
            value={quoteText}
            onChange={(event) => updateValue("quoteText", event.target.value)}
            maxLength={500}
            error={errors.quote_text}
            rows={4}
            readOnly={!canEdit || pending}
          />
          <TextField
            id="quote_source"
            label="Sumber kutipan"
            value={quoteSource}
            onChange={(event) => updateValue("quoteSource", event.target.value)}
            maxLength={120}
            error={errors.quote_source}
            readOnly={!canEdit || pending}
          />
        </div>
      </section>

      <section className="bp-panel p-4 sm:p-6">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
          Tautan publik
        </h2>
        <div className="mt-4 space-y-4">
          <TextField
            id="slug"
            label="Slug"
            value={slug}
            onChange={(event) => updateValue("slug", event.target.value)}
            error={errors.slug}
            readOnly={!isDraft || !canEdit || pending}
            hint={
              isDraft
                ? `Rencana URL: /${slug || invitation.slug}. Slug hanya bisa diubah selama undangan berstatus draf.`
                : "Slug terkunci karena undangan sudah dipublikasikan."
            }
          />
          {invitation.status === "active" ? (
            <p className="text-sm text-[var(--bp-muted)]">
              Halaman publik:{" "}
              <Link
                href={`/${invitation.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
              >
                /{invitation.slug}
              </Link>
            </p>
          ) : (
            <p className="text-sm text-[var(--bp-muted)]">
              Undangan masih draf.{" "}
              <Link
                href={`/dashboard/${invitation.id}/preview`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
              >
                Buka pratinjau
              </Link>
            </p>
          )}
        </div>
      </section>

      {canEdit ? (
        <div className="flex items-center gap-3">
          <button type="submit" disabled={pending} className="bp-button">
            {pending ? "Menyimpan…" : "Simpan perubahan"}
          </button>
        </div>
      ) : null}
      <StickySaveBar
        visible={canEdit && isDirty}
        pending={pending}
        onDiscard={discardChanges}
      />
      {canEdit && isDirty ? <div aria-hidden="true" className="bp-save-spacer" /> : null}
    </form>
  );
}
