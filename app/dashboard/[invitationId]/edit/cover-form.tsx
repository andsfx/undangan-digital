"use client";

import { useActionState } from "react";
import { removeCover, uploadCover } from "@/lib/dashboard/actions/settings";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { FormAlert } from "@/components/dashboard/form-ui";

function publicCoverUrl(path: string): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/covers/${encoded}`;
}

export function CoverForm({
  invitationId,
  coverPath,
}: {
  invitationId: string;
  coverPath: string | null;
}) {
  const [uploadState, uploadAction, uploading] = useActionState(
    uploadCover,
    INITIAL_ACTION_STATE,
  );
  const [removeState, removeAction, removing] = useActionState(
    removeCover,
    INITIAL_ACTION_STATE,
  );

  const previewUrl = coverPath ? publicCoverUrl(coverPath) : null;

  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold tracking-tight">Foto sampul</h2>
      <p className="mt-1 text-sm text-neutral-600">
        JPG, PNG, atau WebP, maksimal 4 MB. Foto ini tampil di halaman pembuka.
      </p>

      {previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={previewUrl}
          alt="Pratinjau foto sampul"
          className="mt-4 h-44 w-full rounded-xl object-cover"
        />
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-neutral-300 px-4 py-6 text-center text-sm text-neutral-500">
          Belum ada foto sampul.
        </p>
      )}

      <form action={uploadAction} className="mt-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="invitationId" value={invitationId} />
        <div className="min-w-0 flex-1">
          <label htmlFor="cover_file" className="text-sm font-medium">
            Pilih foto
          </label>
          <input
            id="cover_file"
            name="file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required
            className="mt-1 block w-full text-sm text-neutral-700"
          />
        </div>
        <button
          type="submit"
          disabled={uploading}
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {uploading ? "Mengunggah…" : "Unggah foto"}
        </button>
      </form>

      <div className="mt-3">
        <FormAlert state={uploadState} />
      </div>

      {coverPath ? (
        <>
          <form action={removeAction} className="mt-3">
            <input type="hidden" name="invitationId" value={invitationId} />
            <ConfirmSubmit
              title="Hapus foto sampul?"
              message="Sampul undangan kembali ke latar kertas tanpa foto. Tindakan ini tidak bisa dibatalkan."
              confirmLabel="Hapus sampul"
              disabled={removing}
              className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-700 transition hover:border-red-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {removing ? "Menghapus…" : "Hapus foto sampul"}
            </ConfirmSubmit>
          </form>
          <div className="mt-3">
            <FormAlert state={removeState} />
          </div>
        </>
      ) : null}
    </section>
  );
}
