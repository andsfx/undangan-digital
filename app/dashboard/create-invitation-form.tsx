"use client";

import { useActionState } from "react";
import { createInvitation } from "@/lib/dashboard/actions";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import { FieldError, FormAlert, INPUT_CLASS } from "@/components/dashboard/form-ui";

export function CreateInvitationForm({ plain = false }: { plain?: boolean }) {
  const [state, formAction, pending] = useActionState(createInvitation, INITIAL_ACTION_STATE);
  const errors = state.fieldErrors ?? {};

  const form = (
    <form action={formAction} className="space-y-4">
      <FormAlert state={state} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="create-groom" className="text-sm font-medium">
            Nama panggilan mempelai pria
          </label>
          <input
            id="create-groom"
            name="groom_nickname"
            required
            maxLength={60}
            className={INPUT_CLASS}
            aria-invalid={errors.groom_nickname ? true : undefined}
            aria-describedby={errors.groom_nickname ? "create-groom-error" : undefined}
          />
          <FieldError id="create-groom" message={errors.groom_nickname} />
        </div>

        <div>
          <label htmlFor="create-bride" className="text-sm font-medium">
            Nama panggilan mempelai wanita
          </label>
          <input
            id="create-bride"
            name="bride_nickname"
            required
            maxLength={60}
            className={INPUT_CLASS}
            aria-invalid={errors.bride_nickname ? true : undefined}
            aria-describedby={errors.bride_nickname ? "create-bride-error" : undefined}
          />
          <FieldError id="create-bride" message={errors.bride_nickname} />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="create-slug" className="text-sm font-medium">
            Slug publik (opsional)
          </label>
          <input
            id="create-slug"
            name="slug"
            maxLength={60}
            placeholder="rangga-ayu"
            className={INPUT_CLASS}
            aria-invalid={errors.slug ? true : undefined}
            aria-describedby={errors.slug ? "create-slug-error" : "create-slug-hint"}
          />
          <p id="create-slug-hint" className="mt-1 text-xs text-neutral-500">
            Kosongkan untuk dibuat otomatis. 3–60 karakter: huruf kecil, angka,
            tanda hubung.
          </p>
          <FieldError id="create-slug" message={errors.slug} />
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Membuat…" : "Buat undangan"}
      </button>
    </form>
  );

  if (plain) return form;

  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold tracking-tight">Buat undangan</h2>
      <p className="mt-1 text-sm text-neutral-600">
        Undangan baru dibuat sebagai draf. Anda bisa mengubah nama, acara, dan
        tampilannya sebelum publikasi.
      </p>
      <div className="mt-4">{form}</div>
    </section>
  );
}
