"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteMedia, moveMedia, updateMedia, uploadMedia } from "@/lib/dashboard/actions/media";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/dashboard/form-state";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { FieldError, FormAlert, INPUT_CLASS, TextField } from "@/components/dashboard/form-ui";

export interface MediaRecord {
  id: string;
  kind: string;
  storage_path: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  sort_order: number;
}

export interface MediaListItem extends MediaRecord {
  url: string | null;
}

const KIND_LABELS: Record<string, string> = {
  gallery: "Galeri",
  couple: "Mempelai",
  story: "Cerita",
  cover: "Sampul",
};

// Hanya jenis yang dirender section publik: galeri dan cerita. Sampul dikelola
// lewat panel Foto sampul, bukan baris `media`.
const KIND_OPTIONS = ["gallery", "couple", "story"];

/**
 * Dimensi asli foto dikirim sebagai hidden field supaya `next/image` di halaman
 * undangan tidak perlu menebak rasio. Gagal membaca dimensi bukan alasan
 * membatalkan unggahan: field dibiarkan kosong dan server menyimpan null.
 */
async function readImageSize(file: File): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      const size = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      if (size.width > 0 && size.height > 0) return size;
    } catch {
      // Fallback ke elemen Image di bawah (mis. format tidak didukung decoder).
    }
  }

  const { promise, resolve } = Promise.withResolvers<{ width: number; height: number } | null>();
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    resolve(
      image.naturalWidth > 0 && image.naturalHeight > 0
        ? { width: image.naturalWidth, height: image.naturalHeight }
        : null,
    );
    URL.revokeObjectURL(objectUrl);
  };
  image.onerror = () => {
    resolve(null);
    URL.revokeObjectURL(objectUrl);
  };
  image.src = objectUrl;
  return promise;
}

export function MediaManager({
  invitationId,
  items,
}: {
  invitationId: string;
  items: MediaListItem[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<MediaRecord | "new" | null>(null);
  const [notice, setNotice] = useState<ActionState | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [readingFile, setReadingFile] = useState(false);

  const [uploadState, uploadAction, uploading] = useActionState(
    uploadMedia,
    INITIAL_ACTION_STATE,
  );
  const [updateState, updateAction, updating] = useActionState(
    updateMedia,
    INITIAL_ACTION_STATE,
  );
  const [deleteState, deleteAction, deleting] = useActionState(
    deleteMedia,
    INITIAL_ACTION_STATE,
  );
  const [moveState, moveAction, moving] = useActionState(moveMedia, INITIAL_ACTION_STATE);

  useEffect(() => {
    if (!uploadState.message) return;
    setNotice(uploadState);
    if (uploadState.ok) {
      setEditing(null);
      setDimensions(null);
      router.refresh();
    }
  }, [uploadState, router]);

  useEffect(() => {
    if (!updateState.message) return;
    setNotice(updateState);
    if (updateState.ok) {
      setEditing(null);
      router.refresh();
    }
  }, [updateState, router]);

  useEffect(() => {
    if (!deleteState.message) return;
    setNotice(deleteState);
    if (deleteState.ok) router.refresh();
  }, [deleteState, router]);

  useEffect(() => {
    if (!moveState.message) return;
    setNotice(moveState);
    if (moveState.ok) router.refresh();
  }, [moveState, router]);

  const current = editing === "new" ? null : editing;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Galeri</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Foto JPG, PNG, atau WebP, maksimal 4 MB per foto. Gunakan Naik/Turun untuk mengatur urutan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setNotice(null);
            setDimensions(null);
            setEditing("new");
          }}
          className="bp-button"
        >
          Tambah foto
        </button>
      </div>

      {notice ? <FormAlert state={notice} /> : null}

      {editing === "new" ? (
        <form
          action={uploadAction}
          className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <input type="hidden" name="width" value={dimensions?.width ?? ""} />
          <input type="hidden" name="height" value={dimensions?.height ?? ""} />

          <h2 className="text-lg font-semibold tracking-tight">Unggah foto</h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="media_file" className="block text-sm font-medium text-neutral-800">
                Berkas foto
              </label>
              <input
                id="media_file"
                name="file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                required
                onChange={async (event) => {
                  const file = event.currentTarget.files?.[0];
                  setDimensions(null);
                  if (!file) return;
                  setReadingFile(true);
                  const size = await readImageSize(file);
                  setDimensions(size);
                  setReadingFile(false);
                }}
                className="mt-1 block w-full text-sm text-neutral-700"
              />
              <p className="mt-1 text-xs text-neutral-500">
                JPG, PNG, atau WebP. Maksimal 4 MB.
                {readingFile ? " Membaca dimensi…" : null}
                {!readingFile && dimensions
                  ? ` Dimensi terdeteksi ${dimensions.width} × ${dimensions.height} px.`
                  : null}
              </p>
              <FieldError id="file" message={uploadState.fieldErrors?.file} />
            </div>

            <div>
              <label htmlFor="upload_kind" className="block text-sm font-medium text-neutral-800">
                Penempatan foto
              </label>
              <select
                id="upload_kind"
                name="kind"
                defaultValue="gallery"
                className={INPUT_CLASS}
              >
                {KIND_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {KIND_LABELS[option] ?? option}
                  </option>
                ))}
              </select>
              <FieldError id="kind" message={uploadState.fieldErrors?.kind} />
            </div>

            <TextField
              id="caption"
              label="Caption (opsional)"
              defaultValue=""
              error={uploadState.fieldErrors?.caption}
              hint="Maksimal 200 karakter."
            />
            <TextField
              id="sort_order"
              label="Urutan"
              type="number"
              defaultValue="0"
              error={uploadState.fieldErrors?.sort_order}
              hint="0–9999."
            />
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={uploading}
              className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? "Mengunggah…" : "Unggah foto"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 transition hover:border-neutral-500"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {current ? (
        <form
          key={current.id}
          action={updateAction}
          className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <input type="hidden" name="media_id" value={current.id} />

          <h2 className="text-lg font-semibold tracking-tight">Ubah foto</h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="media_kind" className="block text-sm font-medium text-neutral-800">
                Jenis
              </label>
              <select
                id="media_kind"
                name="kind"
                defaultValue={current.kind}
                className={INPUT_CLASS}
              >
                {KIND_OPTIONS.map((kind) => (
                  <option key={kind} value={kind}>
                    {KIND_LABELS[kind]}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-neutral-500">
                Hanya jenis Galeri yang tampil di section galeri undangan.
              </p>
              <FieldError id="kind" message={updateState.fieldErrors?.kind} />
            </div>
            <TextField
              id="sort_order"
              label="Urutan"
              type="number"
              defaultValue={String(current.sort_order)}
              error={updateState.fieldErrors?.sort_order}
              hint="0–9999."
            />
            <div className="sm:col-span-2">
              <TextField
                id="caption"
                label="Caption (opsional)"
                defaultValue={current.caption ?? ""}
                error={updateState.fieldErrors?.caption}
                hint="Maksimal 200 karakter."
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={updating}
              className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {updating ? "Menyimpan…" : "Simpan perubahan"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 transition hover:border-neutral-500"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-neutral-300 px-4 py-10 text-center text-sm text-neutral-500">
          Belum ada foto galeri.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm"
            >
              {item.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.url}
                  alt={item.caption ?? "Foto galeri"}
                  className="h-44 w-full object-cover"
                />
              ) : (
                <div className="flex h-44 w-full items-center justify-center bg-neutral-100 text-xs text-neutral-500">
                  Berkas tidak tersedia
                </div>
              )}
              <div className="space-y-3 p-4">
                <div>
                  <p className="text-sm font-medium text-neutral-900">
                    {item.caption ?? "Tanpa caption"}
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    Urutan {item.sort_order} · {KIND_LABELS[item.kind] ?? item.kind}
                    {item.width && item.height ? ` · ${item.width}×${item.height}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <form action={moveAction}>
                    <input type="hidden" name="invitationId" value={invitationId} />
                    <input type="hidden" name="media_id" value={item.id} />
                    <input type="hidden" name="direction" value="up" />
                    <button
                      type="submit"
                      disabled={moving}
                      className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 disabled:opacity-60"
                    >
                      Naik
                    </button>
                  </form>
                  <form action={moveAction}>
                    <input type="hidden" name="invitationId" value={invitationId} />
                    <input type="hidden" name="media_id" value={item.id} />
                    <input type="hidden" name="direction" value="down" />
                    <button
                      type="submit"
                      disabled={moving}
                      className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 disabled:opacity-60"
                    >
                      Turun
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(null);
                      setEditing(item);
                    }}
                    className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-800 transition hover:border-neutral-500"
                  >
                    Ubah
                  </button>
                  <form action={deleteAction}>
                    <input type="hidden" name="invitationId" value={invitationId} />
                    <input type="hidden" name="media_id" value={item.id} />
                    <ConfirmSubmit
                      title="Hapus foto?"
                      message="Foto dihapus dari galeri undangan. Tindakan ini tidak bisa dibatalkan."
                      disabled={deleting}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 transition hover:border-red-400 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {deleting ? "Menghapus…" : "Hapus"}
                    </ConfirmSubmit>
                  </form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
