"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { updateInvitation } from "@/lib/dashboard/actions/invitations";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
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

export function EditInvitationForm({ invitation }: { invitation: EditableInvitation }) {
  const [state, formAction, pending] = useActionState(updateInvitation, INITIAL_ACTION_STATE);
  const errors = state.fieldErrors ?? {};
  const isDraft = invitation.status === "draft";
  const formRef = useRef<HTMLFormElement>(null);
  const dirtyRef = useRef(false);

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
    if (state.ok) dirtyRef.current = false;
  }, [state.ok]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="space-y-8"
      onChange={() => {
        dirtyRef.current = true;
      }}
    >
      <input type="hidden" name="invitationId" value={invitation.id} />
      <FormAlert state={state} />

      <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold tracking-tight">Mempelai</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <TextField
            id="groom_nickname"
            label="Nama panggilan mempelai pria"
            defaultValue={invitation.groom_nickname}
            error={errors.groom_nickname}
            required
          />
          <TextField
            id="bride_nickname"
            label="Nama panggilan mempelai wanita"
            defaultValue={invitation.bride_nickname}
            error={errors.bride_nickname}
            required
          />
          <TextField
            id="groom_full_name"
            label="Nama lengkap mempelai pria"
            defaultValue={invitation.groom_full_name}
            error={errors.groom_full_name}
          />
          <TextField
            id="bride_full_name"
            label="Nama lengkap mempelai wanita"
            defaultValue={invitation.bride_full_name}
            error={errors.bride_full_name}
          />
          <TextAreaField
            id="groom_parents"
            label="Orang tua mempelai pria"
            defaultValue={invitation.groom_parents}
            error={errors.groom_parents}
            rows={2}
          />
          <TextAreaField
            id="bride_parents"
            label="Orang tua mempelai wanita"
            defaultValue={invitation.bride_parents}
            error={errors.bride_parents}
            rows={2}
          />
        </div>
      </section>

      <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold tracking-tight">Kutipan</h2>
        <div className="mt-4 space-y-4">
          <TextAreaField
            id="quote_text"
            label="Teks kutipan"
            defaultValue={invitation.quote_text}
            error={errors.quote_text}
            rows={4}
          />
          <TextAreaField
            id="quote_source"
            label="Sumber kutipan"
            defaultValue={invitation.quote_source}
            error={errors.quote_source}
            rows={1}
          />
        </div>
      </section>

      <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold tracking-tight">Tautan publik</h2>
        <div className="mt-4 space-y-4">
          <TextField
            id="slug"
            label="Slug"
            defaultValue={invitation.slug}
            error={errors.slug}
            readOnly={!isDraft}
            hint={
              isDraft
                ? `Rencana URL: /${invitation.slug}. Slug hanya bisa diubah selama undangan berstatus draf.`
                : "Slug terkunci karena undangan sudah dipublikasikan."
            }
          />
          {invitation.status === "active" ? (
            <p className="text-sm text-neutral-600">
              Halaman publik:{" "}
              <Link
                href={`/${invitation.slug}`}
                target="_blank"
                rel="noreferrer"
                className="font-medium underline underline-offset-4"
              >
                /{invitation.slug}
              </Link>
            </p>
          ) : null}
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Menyimpan…" : "Simpan perubahan"}
        </button>
      </div>
    </form>
  );
}