"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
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

export function EditInvitationForm({
  invitation,
  canEdit,
}: {
  invitation: EditableInvitation;
  canEdit: boolean;
}) {
  const [state, formAction, pending] = useActionState(updateInvitation, INITIAL_ACTION_STATE);
  const errors = state.fieldErrors ?? {};
  const isDraft = invitation.status === "draft";
  const formRef = useRef<HTMLFormElement>(null);
  const dirtyRef = useRef(false);
  const [isDirty, setIsDirty] = useState(false);

  const initialGroomParents = parseParents(invitation.groom_parents);
  const initialBrideParents = parseParents(invitation.bride_parents);

  const [groomNickname, setGroomNickname] = useState(invitation.groom_nickname);
  const [groomFullName, setGroomFullName] = useState(invitation.groom_full_name ?? "");
  const [groomFatherName, setGroomFatherName] = useState(initialGroomParents.father);
  const [groomMotherName, setGroomMotherName] = useState(initialGroomParents.mother);

  const [brideNickname, setBrideNickname] = useState(invitation.bride_nickname);
  const [brideFullName, setBrideFullName] = useState(invitation.bride_full_name ?? "");
  const [brideFatherName, setBrideFatherName] = useState(initialBrideParents.father);
  const [brideMotherName, setBrideMotherName] = useState(initialBrideParents.mother);

  const [quoteText, setQuoteText] = useState(invitation.quote_text ?? "");
  const [quoteSource, setQuoteSource] = useState(invitation.quote_source ?? "");
  const [slug, setSlug] = useState(invitation.slug);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  useEffect(() => {
    if (!state.ok) return;
    dirtyRef.current = false;
    setIsDirty(false);
    setGroomNickname((value) => value.trim());
    setGroomFullName((value) => value.trim());
    setGroomFatherName((value) => normalizeParentName(value, "father"));
    setGroomMotherName((value) => normalizeParentName(value, "mother"));
    setBrideNickname((value) => value.trim());
    setBrideFullName((value) => value.trim());
    setBrideFatherName((value) => normalizeParentName(value, "father"));
    setBrideMotherName((value) => normalizeParentName(value, "mother"));
    setQuoteText((value) => value.trim());
    setQuoteSource((value) => value.trim());
    setSlug((value) => value.trim());
    notifyPreviewRefresh();
  }, [state]);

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

  function markDirty() {
    dirtyRef.current = true;
    setIsDirty(true);
  }

  // "Urungkan" mengembalikan setiap field terkontrol ke nilai props awal.
  function discardChanges() {
    dirtyRef.current = false;
    setIsDirty(false);
    setGroomNickname(invitation.groom_nickname);
    setGroomFullName(invitation.groom_full_name ?? "");
    setGroomFatherName(initialGroomParents.father);
    setGroomMotherName(initialGroomParents.mother);
    setBrideNickname(invitation.bride_nickname);
    setBrideFullName(invitation.bride_full_name ?? "");
    setBrideFatherName(initialBrideParents.father);
    setBrideMotherName(initialBrideParents.mother);
    setQuoteText(invitation.quote_text ?? "");
    setQuoteSource(invitation.quote_source ?? "");
    setSlug(invitation.slug);
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      className="space-y-8"
      onChange={markDirty}
    >
      <input type="hidden" name="invitationId" value={invitation.id} />
      <FormAlert state={state} />
      {!canEdit ? (
        <p role="status" className="text-sm text-[var(--bp-muted)]">
          Akses Anda hanya lihat. Pemilik atau editor dapat mengubah undangan.
        </p>
      ) : null}

      <section className="bp-panel p-6">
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
              onChange={(event) => {
                setGroomNickname(event.target.value);
                markDirty();
              }}
              placeholder="Rangga"
              maxLength={60}
              error={errors.groom_nickname}
              readOnly={!canEdit}
              required
            />
            <TextField
              id="groom_full_name"
              label="Nama lengkap"
              value={groomFullName}
              onChange={(event) => {
                setGroomFullName(event.target.value);
                markDirty();
              }}
              placeholder="Rangga Pratama"
              maxLength={120}
              error={errors.groom_full_name}
              readOnly={!canEdit}
            />
            <div className="border-t border-[var(--bp-line)] pt-4 space-y-4">
              <TextField
                id="groom_father_name"
                label="Nama Bapak"
                value={groomFatherName}
                onChange={(event) => {
                  setGroomFatherName(event.target.value);
                  markDirty();
                }}
                placeholder="H. Sutrisno"
                maxLength={70}
                error={errors.groom_father_name ?? errors.groom_parents}
                readOnly={!canEdit}
              />
              <TextField
                id="groom_mother_name"
                label="Nama Ibu"
                value={groomMotherName}
                onChange={(event) => {
                  setGroomMotherName(event.target.value);
                  markDirty();
                }}
                placeholder="Hj. Ratna"
                maxLength={70}
                error={errors.groom_mother_name}
                readOnly={!canEdit}
              />
            </div>
          </fieldset>

          <fieldset className="space-y-4 rounded-xl border border-[var(--bp-line)] p-4">
            <legend className="bp-label px-1">Mempelai wanita</legend>
            <TextField
              id="bride_nickname"
              label="Nama panggilan"
              value={brideNickname}
              onChange={(event) => {
                setBrideNickname(event.target.value);
                markDirty();
              }}
              placeholder="Ayu"
              maxLength={60}
              error={errors.bride_nickname}
              readOnly={!canEdit}
              required
            />
            <TextField
              id="bride_full_name"
              label="Nama lengkap"
              value={brideFullName}
              onChange={(event) => {
                setBrideFullName(event.target.value);
                markDirty();
              }}
              placeholder="Ayu Lestari"
              maxLength={120}
              error={errors.bride_full_name}
              readOnly={!canEdit}
            />
            <div className="border-t border-[var(--bp-line)] pt-4 space-y-4">
              <TextField
                id="bride_father_name"
                label="Nama Bapak"
                value={brideFatherName}
                onChange={(event) => {
                  setBrideFatherName(event.target.value);
                  markDirty();
                }}
                placeholder="I Made Wirawan"
                maxLength={70}
                error={errors.bride_father_name ?? errors.bride_parents}
                readOnly={!canEdit}
              />
              <TextField
                id="bride_mother_name"
                label="Nama Ibu"
                value={brideMotherName}
                onChange={(event) => {
                  setBrideMotherName(event.target.value);
                  markDirty();
                }}
                placeholder="Ni Luh Sari"
                maxLength={70}
                error={errors.bride_mother_name}
                readOnly={!canEdit}
              />
            </div>
          </fieldset>
        </div>

        <details className="mt-5 rounded-xl border border-[var(--bp-line)] bg-[var(--bp-stub)]/45 p-4">
          <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2">
            <span className="bp-label">Pratinjau teks kartu mempelai &amp; penutup</span>
            <Link
              href={`/dashboard/${invitation.id}/preview`}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-medium text-[var(--bp-gold-text)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
            >
              Buka pratinjau penuh
            </Link>
          </summary>

          <div aria-live="polite" className="mt-3 grid gap-3 sm:grid-cols-2">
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

      <section className="bp-panel p-6">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
          Kutipan
        </h2>
        <div className="mt-4 space-y-4">
          <TextAreaField
            id="quote_text"
            label="Teks kutipan"
            value={quoteText}
            onChange={(event) => {
              setQuoteText(event.target.value);
              markDirty();
            }}
            maxLength={500}
            error={errors.quote_text}
            rows={4}
            readOnly={!canEdit}
          />
          <TextField
            id="quote_source"
            label="Sumber kutipan"
            value={quoteSource}
            onChange={(event) => {
              setQuoteSource(event.target.value);
              markDirty();
            }}
            maxLength={120}
            error={errors.quote_source}
            readOnly={!canEdit}
          />
        </div>
      </section>

      <section className="bp-panel p-6">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
          Tautan publik
        </h2>
        <div className="mt-4 space-y-4">
          <TextField
            id="slug"
            label="Slug"
            value={slug}
            onChange={(event) => {
              setSlug(event.target.value);
              markDirty();
            }}
            error={errors.slug}
            readOnly={!isDraft || !canEdit}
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
      {canEdit && isDirty ? <div aria-hidden="true" className="h-20" /> : null}
    </form>
  );
}
