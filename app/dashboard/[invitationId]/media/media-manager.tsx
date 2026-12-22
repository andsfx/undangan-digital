"use client";

import { useActionState, useEffect, useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { deleteMedia, moveMedia, updateMedia, uploadMedia } from "@/lib/dashboard/actions/media";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/dashboard/form-state";
import { compressImageFile, PHOTO_UPLOAD_OPTIONS } from "@/lib/client/image-compress";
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

// Hanya jenis yang dirender section publik: galeri, mempelai, dan cerita.
// Sampul dikelola lewat panel Foto sampul, bukan baris `media`.
const KIND_OPTIONS = ["gallery", "couple", "story"];
const MAX_UPLOAD_BATCH = 10;

type UploadStatus = "antri" | "kompres" | "unggah" | "selesai" | "gagal";

interface UploadProgressRow {
  name: string;
  status: UploadStatus;
  detail?: string;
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
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressRow[]>([]);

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

  async function handleUpload(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploadBusy) return;

    const form = event.currentTarget;
    const fileInput = form.elements.namedItem("file");
    if (!(fileInput instanceof HTMLInputElement)) return;

    const files = Array.from(fileInput.files ?? []);
    if (files.length === 0) {
      setNotice({ ok: false, message: "Pilih foto terlebih dahulu." });
      return;
    }
    if (files.length > MAX_UPLOAD_BATCH) {
      setNotice({ ok: false, message: `Maksimal ${MAX_UPLOAD_BATCH} foto per unggahan.` });
      return;
    }

    const formData = new FormData(form);
    const kind = String(formData.get("kind") ?? "gallery");
    const caption = String(formData.get("caption") ?? "");
    const baseOrderRaw = Number(String(formData.get("sort_order") ?? "0"));
    const baseOrder = Number.isFinite(baseOrderRaw) ? Math.max(0, Math.round(baseOrderRaw)) : 0;

    setNotice(null);
    setUploadBusy(true);
    setUploadProgress(files.map((file) => ({ name: file.name, status: "antri" })));

    let success = 0;
    let failed = 0;
    let lastError = "";

    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      const mark = (status: UploadStatus, detail?: string) => {
        setUploadProgress((rows) =>
          rows.map((row, rowIndex) =>
            rowIndex === index ? { name: file.name, status, detail } : row,
          ),
        );
      };

      mark("kompres");
      try {
        const prepared = await compressImageFile(file, PHOTO_UPLOAD_OPTIONS);
        mark("unggah");

        const fd = new FormData();
        fd.set("invitationId", invitationId);
        fd.set("kind", kind);
        fd.set("caption", caption);
        fd.set("width", String(prepared.width));
        fd.set("height", String(prepared.height));
        fd.set("sort_order", String(Math.min(9999, baseOrder + index)));
        fd.set("file", prepared.file, prepared.file.name);

        const result = await uploadMedia(INITIAL_ACTION_STATE, fd);
        if (result.ok) {
          success += 1;
          mark("selesai");
        } else {
          failed += 1;
          lastError = result.message ?? "Gagal mengunggah foto.";
          mark("gagal", lastError);
        }
      } catch (error) {
        failed += 1;
        lastError = error instanceof Error ? error.message : "Gagal mengompres foto.";
        mark("gagal", lastError);
      }
    }

    setUploadBusy(false);
    if (failed === 0) {
      setNotice({ ok: true, message: `${success} foto ditambahkan ke galeri.` });
      setEditing(null);
      setUploadProgress([]);
      router.refresh();
      return;
    }

    setNotice({
      ok: success > 0,
      message:
        success > 0
          ? `${success} foto berhasil, ${failed} gagal. ${lastError}`.trim()
          : lastError,
    });
    if (success > 0) router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-[-0.03em]">
            Galeri
          </h1>
          <p className="mt-1 max-w-prose text-sm text-[var(--bp-muted)]">
            Foto JPG, PNG, atau WebP hingga 20 MB. Browser mengompres otomatis ke webp/jpeg
            maksimal 1600 px dan di bawah 1 MB sebelum unggah. Maksimal {MAX_UPLOAD_BATCH} foto
            per batch.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setNotice(null);
            setUploadProgress([]);
            setEditing("new");
          }}
          className="bp-button"
        >
          Tambah foto
        </button>
      </div>

      {notice ? <FormAlert state={notice} /> : null}

      {editing === "new" ? (
        <form onSubmit={handleUpload} className="bp-panel p-6">
          <input type="hidden" name="invitationId" value={invitationId} />

          <h2 className="font-[family-name:var(--font-display)] text-2xl tracking-[-0.02em]">
            Unggah foto
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="media_file" className="bp-label block">
                Berkas foto (bisa pilih beberapa)
              </label>
              <input
                id="media_file"
                name="file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                required
                disabled={uploadBusy}
                className="bp-field mt-1"
              />
              <p className="mt-1 text-xs text-[var(--bp-muted)]">
                JPG, PNG, atau WebP. Pilih hingga {MAX_UPLOAD_BATCH} foto sekaligus; tiap foto
                dikompres di perangkat lalu diunggah satu per satu.
              </p>
              <FieldError id="file" message={updateState.fieldErrors?.file} />
            </div>

            <div>
              <label htmlFor="upload_kind" className="bp-label block">
                Penempatan foto
              </label>
              <select
                id="upload_kind"
                name="kind"
                defaultValue="gallery"
                disabled={uploadBusy}
                className={`${INPUT_CLASS} mt-1`}
              >
                {KIND_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {KIND_LABELS[option] ?? option}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-[var(--bp-muted)]">
                <strong>Galeri</strong> tampil di section galeri. <strong>Mempelai</strong>{" "}
                mengisi kartu mempelai: foto pertama untuk mempelai pria, foto kedua untuk
                mempelai wanita (bila hanya satu, kartu wanita tanpa foto).{" "}
                <strong>Cerita</strong> tampil di section cerita.
              </p>
              <FieldError id="kind" message={updateState.fieldErrors?.kind} />
            </div>

            <TextField
              id="caption"
              label="Caption (opsional)"
              defaultValue=""
              error={updateState.fieldErrors?.caption}
              hint="Maksimal 200 karakter."
            />
            <TextField
              id="sort_order"
              label="Urutan awal"
              type="number"
              defaultValue="0"
              error={updateState.fieldErrors?.sort_order}
              hint="0–9999. Foto berikutnya dalam batch memakai urutan +1."
            />
          </div>

          {uploadProgress.length > 0 ? (
            <ul aria-live="polite" className="mt-4 space-y-1 text-sm">
              {uploadProgress.map((row, index) => (
                <li key={`${row.name}-${index}`} className="flex flex-wrap justify-between gap-2 border-t border-[var(--bp-line)] py-1.5">
                  <span className="min-w-0 truncate text-[var(--bp-ink)]">{row.name}</span>
                  <span
                    className={
                      row.status === "gagal"
                        ? "text-red-700"
                        : row.status === "selesai"
                          ? "text-[var(--bp-teal)]"
                          : "text-[var(--bp-muted)]"
                    }
                  >
                    {row.status === "antri"
                      ? "Menunggu"
                      : row.status === "kompres"
                        ? "Mengompres…"
                        : row.status === "unggah"
                          ? "Mengunggah…"
                          : row.status === "selesai"
                            ? "Selesai"
                            : `Gagal${row.detail ? ` — ${row.detail}` : ""}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-3">
            <button type="submit" disabled={uploadBusy} className="bp-button">
              {uploadBusy ? "Mengunggah…" : "Unggah foto"}
            </button>
            <button
              type="button"
              disabled={uploadBusy}
              onClick={() => {
                setEditing(null);
                setUploadProgress([]);
              }}
              className="bp-button bp-button--ghost"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {current ? (
        <form key={current.id} action={updateAction} className="bp-panel p-6">
          <input type="hidden" name="invitationId" value={invitationId} />
          <input type="hidden" name="media_id" value={current.id} />

          <h2 className="font-[family-name:var(--font-display)] text-2xl tracking-[-0.02em]">
            Ubah foto
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="media_kind" className="bp-label block">
                Penempatan foto
              </label>
              <select
                id="media_kind"
                name="kind"
                defaultValue={current.kind}
                className={`${INPUT_CLASS} mt-1`}
              >
                {KIND_OPTIONS.map((kind) => (
                  <option key={kind} value={kind}>
                    {KIND_LABELS[kind]}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-[var(--bp-muted)]">
                Galeri untuk section galeri, Mempelai untuk kartu kedua mempelai, Cerita untuk
                section cerita.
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
            <button type="submit" disabled={updating} className="bp-button">
              {updating ? "Menyimpan…" : "Simpan perubahan"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="bp-button bp-button--ghost"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {items.length === 0 ? (
        <p className="bp-panel px-4 py-10 text-center text-sm text-[var(--bp-muted)]">
          Belum ada foto galeri.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li key={item.id} className="bp-panel overflow-hidden">
              {item.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.url}
                  alt={item.caption ?? "Foto galeri"}
                  className="h-44 w-full object-cover"
                />
              ) : (
                <div className="flex h-44 w-full items-center justify-center bg-[var(--bp-stub)] text-xs text-[var(--bp-muted)]">
                  Berkas tidak tersedia
                </div>
              )}
              <div className="space-y-3 p-4">
                <div>
                  <p className="text-sm font-medium text-[var(--bp-ink)]">
                    {item.caption ?? "Tanpa caption"}
                  </p>
                  <p className="mt-1 text-xs text-[var(--bp-muted)]">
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
                      className="bp-button bp-button--ghost min-h-11 px-3"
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
                      className="bp-button bp-button--ghost min-h-11 px-3"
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
                    className="bp-button bp-button--ghost min-h-11 px-3"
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
                      className="bp-button bp-button--ghost min-h-11 border-red-300 px-3 text-red-700"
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
