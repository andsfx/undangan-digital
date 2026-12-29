"use client";

import { useActionState, useEffect, useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { removeCover, uploadCover } from "@/lib/dashboard/actions/settings";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/dashboard/form-state";
import { notifyPreviewRefresh } from "@/lib/dashboard/preview-sync";
import { compressImageFile, PHOTO_UPLOAD_OPTIONS } from "@/lib/client/image-compress";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { FileDropzone } from "@/components/dashboard/file-dropzone";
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
  canEdit,
}: {
  invitationId: string;
  coverPath: string | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [removeState, removeAction, removing] = useActionState(
    removeCover,
    INITIAL_ACTION_STATE,
  );
  const [uploadState, setUploadState] = useState<ActionState | null>(null);
  const [showRemoveState, setShowRemoveState] = useState(false);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [uploadResetKey, setUploadResetKey] = useState(0);

  useEffect(() => {
    if (!removeState.ok) return;
    router.refresh();
    notifyPreviewRefresh();
  }, [removeState, router]);

  const previewUrl = coverPath ? publicCoverUrl(coverPath) : null;
  const pending = busy;

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const fileInput = form.elements.namedItem("file");
    if (!(fileInput instanceof HTMLInputElement)) return;
    const file = fileInput.files?.[0];
    if (!file) {
      setUploadState({ ok: false, message: "Pilih foto sampul terlebih dahulu." });
      return;
    }

    setUploadState(null);
    setShowRemoveState(false);
    setInfo(null);
    setBusy(true);
    try {
      const prepared = await compressImageFile(file, PHOTO_UPLOAD_OPTIONS);
      const fd = new FormData();
      fd.set("invitationId", invitationId);
      fd.set("file", prepared.file, prepared.file.name);
      if (prepared.compressed) {
        const before = Math.round(prepared.originalBytes / 1024);
        const after = Math.round(prepared.file.size / 1024);
        setInfo(`Foto dikompres ${before} KB → ${after} KB (${prepared.width}×${prepared.height}).`);
      }
      const result = await uploadCover(INITIAL_ACTION_STATE, fd);
      setUploadState(result);
      if (result.ok) {
        fileInput.value = "";
        setUploadResetKey((key) => key + 1);
        router.refresh();
        notifyPreviewRefresh();
      }
    } catch (error) {
      setUploadState({
        ok: false,
        message: error instanceof Error ? error.message : "Gagal mengompres foto.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bp-panel p-6">
      <h2 className="font-[family-name:var(--font-display)] text-2xl tracking-[-0.02em]">
        Foto sampul
      </h2>
      <p className="mt-1 text-sm text-[var(--bp-muted)]">
        JPG, PNG, atau WebP hingga 20 MB. Foto dikompres otomatis di perangkat (maksimal 1600 px,
        di bawah 1 MB) sebelum diunggah. Foto ini tampil di halaman pembuka.
      </p>
      {!canEdit ? (
        <p role="status" className="mt-2 text-sm text-[var(--bp-muted)]">
          Akses Anda hanya lihat. Pemilik atau editor dapat mengubah undangan.
        </p>
      ) : null}

      {previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={previewUrl}
          alt="Pratinjau foto sampul"
          className="mt-4 h-44 w-full rounded-xl object-cover"
        />
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-[var(--bp-line-strong)] px-4 py-6 text-center text-sm text-[var(--bp-muted)]">
          Belum ada foto sampul.
        </p>
      )}

      {canEdit ? (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <input type="hidden" name="invitationId" value={invitationId} />
          <FileDropzone
            id="cover_file"
            name="file"
            accept="image/jpeg,image/png,image/webp"
            required
            disabled={pending}
            label="Pilih foto"
            buttonLabel="Pilih foto"
            emptyLabel="Klik untuk memilih atau tarik foto ke sini (JPG, PNG, WebP)."
            resetKey={uploadResetKey}
          />
          <button type="submit" disabled={pending} className="bp-button">
            {pending ? "Mengunggah…" : "Unggah foto"}
          </button>
        </form>
      ) : null}

      {info ? <p className="mt-2 text-xs text-[var(--bp-muted)]">{info}</p> : null}
      <div className="mt-3">
        {uploadState ? <FormAlert state={uploadState} /> : null}
      </div>

      {coverPath && canEdit ? (
        <>
          <form
            action={removeAction}
            onSubmit={() => {
              setUploadState(null);
              setShowRemoveState(true);
              setInfo(null);
            }}
            className="mt-3"
          >
            <input type="hidden" name="invitationId" value={invitationId} />
            <ConfirmSubmit
              title="Hapus foto sampul?"
              message="Sampul undangan kembali ke latar kertas tanpa foto. Tindakan ini tidak bisa dibatalkan."
              confirmLabel="Hapus sampul"
              disabled={removing}
              className="bp-button bp-button--ghost border-red-300 text-red-700"
            >
              {removing ? "Menghapus…" : "Hapus foto sampul"}
            </ConfirmSubmit>
          </form>
          {showRemoveState ? (
            <div className="mt-3">
              <FormAlert state={removeState} />
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
