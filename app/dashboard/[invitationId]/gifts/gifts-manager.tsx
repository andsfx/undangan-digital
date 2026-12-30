"use client";

import { useActionState, useEffect, useRef, useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import {
  deleteGift,
  removeGiftQris,
  uploadGiftQris,
  upsertGift,
} from "@/lib/dashboard/actions/gifts";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/dashboard/form-state";
import { notifyPreviewRefresh } from "@/lib/dashboard/preview-sync";
import { compressImageFile, QRIS_UPLOAD_OPTIONS } from "@/lib/client/image-compress";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { FileDropzone } from "@/components/dashboard/file-dropzone";
import { FieldError, FormAlert, INPUT_CLASS, TextField } from "@/components/dashboard/form-ui";
import {
  GIFT_KIND_OPTIONS,
  giftKindFields,
  normalizeGiftKind,
  supportsQris,
  type GiftKind,
} from "@/lib/dashboard/ui-utils";
import { MAX_QRIS_BYTES, qrisExtensionForMime, qrisFileError } from "@/lib/invitation/qris";

export interface GiftRecord {
  id: string;
  kind: string;
  provider: string;
  account_number: string | null;
  account_name: string | null;
  address: string | null;
  qris_path: string | null;
  qris_url?: string | null;
  sort_order: number;
}

const KIND_LABELS: Record<string, string> = Object.fromEntries(
  GIFT_KIND_OPTIONS.map((option) => [option.value, option.label]),
);

export function GiftsManager({
  invitationId,
  gifts,
  canEdit,
}: {
  invitationId: string;
  gifts: GiftRecord[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<GiftRecord | "new" | null>(null);
  const [notice, setNotice] = useState<ActionState | null>(null);
  const [draft, setDraft] = useState<FormData | null>(null);
  const [restoreVersion, setRestoreVersion] = useState(0);
  const [failedPreviews, setFailedPreviews] = useState<Record<string, boolean>>({});
  const [qrisCompressing, setQrisCompressing] = useState(false);
  const [kind, setKind] = useState<GiftKind>("bank");
  const [qrisOpenId, setQrisOpenId] = useState<string | null>(null);
  const [qrisResetKey, setQrisResetKey] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const pendingScrollRef = useRef(false);

  // Form Ubah dirender di atas daftar; gulir ke form setelah ter-mount.
  useEffect(() => {
    if (editing === null || !pendingScrollRef.current) return;
    pendingScrollRef.current = false;
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [editing]);

  const [upsertState, upsertAction, upsertPending] = useActionState(
    upsertGift,
    INITIAL_ACTION_STATE,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteGift,
    INITIAL_ACTION_STATE,
  );

  // Aksi berbagi status pending agar unggah, hapus, dan ubah tidak bertabrakan.
  const [qrisBusy, setQrisBusy] = useState(false);
  const [qrisRemoveState, qrisRemoveAction, qrisRemovePending] = useActionState(
    removeGiftQris,
    INITIAL_ACTION_STATE,
  );

  useEffect(() => {
    if (!upsertState.message) return;
    setNotice(upsertState);
    if (upsertState.ok) {
      setEditing(null);
      setDraft(null);
      router.refresh();
      notifyPreviewRefresh();
    } else {
      // React 19 me-reset form uncontrolled setelah action; remount dengan
      // isian terakhir agar nilai yang diketik tidak hilang.
      setRestoreVersion((version) => version + 1);
    }
  }, [upsertState, router]);

  useEffect(() => {
    if (!deleteState.message) return;
    setNotice(deleteState);
    if (deleteState.ok) {
      router.refresh();
      notifyPreviewRefresh();
    }
  }, [deleteState, router]);

  useEffect(() => {
    if (!qrisRemoveState.message) return;
    setNotice(qrisRemoveState);
    if (qrisRemoveState.ok) {
      router.refresh();
      notifyPreviewRefresh();
    }
  }, [qrisRemoveState, router]);

  const current = editing === "new" ? null : editing;
  const formKey = `${editing === "new" ? "new" : (current?.id ?? "closed")}-${restoreVersion}`;

  function draftValue(name: string, fallback: string): string {
    if (!draft) return fallback;
    const value = draft.get(name);
    return typeof value === "string" ? value : fallback;
  }
  const busy =
    upsertPending || deletePending || qrisBusy || qrisRemovePending || qrisCompressing;
  const kindFields = giftKindFields(kind);

  async function handleQrisSubmit(
    event: SubmitEvent<HTMLFormElement>,
    gift: GiftRecord,
  ) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const input = form.elements.namedItem("qris_file");
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    if (!file) {
      setNotice({ ok: false, message: "Pilih gambar QRIS terlebih dahulu." });
      return;
    }
    if (file.size === 0 || !qrisExtensionForMime(file.type)) {
      setNotice({ ok: false, message: "Gambar QRIS harus JPG, PNG, atau WebP." });
      return;
    }

    setNotice(null);
    setQrisCompressing(true);
    try {
      const prepared = await compressImageFile(file, QRIS_UPLOAD_OPTIONS);
      if (prepared.file.size > MAX_QRIS_BYTES) {
        setNotice({ ok: false, message: "Ukuran gambar QRIS maksimal 2 MB setelah dikompres." });
        return;
      }
      const serverError = qrisFileError(prepared.file);
      if (serverError) {
        setNotice({ ok: false, message: serverError });
        return;
      }

      const fd = new FormData();
      fd.set("invitationId", invitationId);
      fd.set("gift_id", gift.id);
      fd.set("qris_file", prepared.file, prepared.file.name);
      setQrisBusy(true);
      const result = await uploadGiftQris(INITIAL_ACTION_STATE, fd);
      setNotice(result);
      if (result.ok) {
        setQrisOpenId(null);
        setQrisResetKey((key) => key + 1);
        router.refresh();
        notifyPreviewRefresh();
      }
    } catch (error) {
      setNotice({
        ok: false,
        message: error instanceof Error ? error.message : "Gagal mengompres gambar QRIS.",
      });
    } finally {
      setQrisCompressing(false);
      setQrisBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="bp-sec-head">
        <div className="min-w-0">
          <p className="bp-label">Manifest hadiah</p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-[-0.015em]">
            Hadiah
          </h1>
          <p className="mt-1 max-w-prose text-sm text-[var(--bp-muted)]">
            Rekening bank, e-wallet, atau alamat kirim. Urutan kecil tampil lebih dulu.
          </p>
        </div>
        <button
          type="button"
          disabled={busy || !canEdit}
          onClick={() => {
            setNotice(null);
            setDraft(null);
            setRestoreVersion(0);
            setKind("bank");
            pendingScrollRef.current = true;
            setEditing("new");
          }}
          className="bp-button"
        >
          Tambah hadiah
        </button>
      </header>

      {!canEdit ? (
        <p role="status" className="text-sm text-[var(--bp-muted)]">
          Akses Anda hanya lihat. Pemilik atau editor dapat mengubah hadiah.
        </p>
      ) : null}

      {notice ? <FormAlert state={notice} /> : null}

      {canEdit && editing !== null ? (
        <form
          ref={formRef}
          key={formKey}
          action={upsertAction}
          onSubmit={(event) => setDraft(new FormData(event.currentTarget))}
          className="bp-panel scroll-mt-6 p-6"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <input type="hidden" name="gift_id" value={current?.id ?? ""} />

          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            {current ? "Ubah hadiah" : "Tambah hadiah"}
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="gift_kind" className="bp-label block">
                Jenis
              </label>
              <select
                id="gift_kind"
                name="kind"
                value={kind}
                onChange={(event) => setKind(normalizeGiftKind(event.target.value))}
                className={`${INPUT_CLASS} mt-1`}
              >
                {GIFT_KIND_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError id="kind" message={upsertState.fieldErrors?.kind} />
            </div>
            <TextField
              id="sort_order"
              label="Urutan"
              type="number"
              defaultValue={draftValue("sort_order", String(current?.sort_order ?? 0))}
              error={upsertState.fieldErrors?.sort_order}
              hint="0–9999."
            />
            <div className="sm:col-span-2">
              <TextField
                id="provider"
                label={kindFields.providerLabel}
                defaultValue={draftValue("provider", current?.provider ?? "")}
                error={upsertState.fieldErrors?.provider}
                hint={kindFields.providerHint}
                required
              />
            </div>
            {kindFields.showAccount ? (
              <>
                <TextField
                  id="account_number"
                  label="Nomor rekening / e-wallet"
                  defaultValue={draftValue("account_number", current?.account_number ?? "")}
                  error={upsertState.fieldErrors?.account_number}
                  hint="Maksimal 120 karakter."
                />
                <TextField
                  id="account_name"
                  label="Atas nama"
                  defaultValue={draftValue("account_name", current?.account_name ?? "")}
                  error={upsertState.fieldErrors?.account_name}
                  hint="Maksimal 120 karakter."
                />
              </>
            ) : null}
            {kindFields.showAddress ? (
              <div className="sm:col-span-2">
                <TextField
                  id="address"
                  label="Alamat lengkap"
                  defaultValue={draftValue("address", current?.address ?? "")}
                  error={upsertState.fieldErrors?.address}
                  hint="Maksimal 300 karakter."
                />
              </div>
            ) : null}
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button type="submit" disabled={busy || !canEdit} className="bp-button">
              {upsertPending ? "Menyimpan…" : current ? "Simpan perubahan" : "Tambah hadiah"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(null);
                setDraft(null);
              }}
              className="bp-button bp-button--ghost"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {gifts.length === 0 ? (
        <p className="bp-panel px-4 py-10 text-center text-sm text-[var(--bp-muted)]">
          Belum ada hadiah.
        </p>
      ) : (
        <ul className="space-y-3">
          {gifts.map((gift) => {
            const giftKind = normalizeGiftKind(gift.kind);
            const qrisAllowed = supportsQris(gift.kind);
            const qrisOpen = qrisOpenId === gift.id;
            const qrisPanelId = `qris-panel-${gift.id}`;
            return (
            <li key={gift.id} className="bp-panel flex flex-wrap items-start justify-between gap-4 p-4">
              <div className="min-w-0">
                <p className="bp-label">
                  {KIND_LABELS[gift.kind] ?? gift.kind} · urutan {gift.sort_order}
                </p>
                <p className="mt-1 text-sm font-medium text-[var(--bp-ink)]">{gift.provider}</p>
                {gift.account_number ? (
                  <p className="mt-0.5 font-[family-name:var(--font-code)] text-sm text-[var(--bp-ink)]">
                    {gift.account_number}
                  </p>
                ) : null}
                {gift.account_name ? (
                  <p className="mt-0.5 text-xs text-[var(--bp-muted)]">a.n. {gift.account_name}</p>
                ) : null}
                {gift.address ? (
                  <p className="mt-0.5 text-xs text-[var(--bp-muted)]">{gift.address}</p>
                ) : null}
              </div>
              <div className="w-full space-y-3 sm:w-auto">
                {gift.qris_path ? (
                  <div className="flex flex-wrap items-center gap-3">
                    {gift.qris_url && !failedPreviews[gift.qris_url] ? (
                      // eslint-disable-next-line @next/next/no-img-element -- signed URL dinamis
                      <img
                        src={gift.qris_url}
                        alt={`Gambar QRIS ${gift.provider}`}
                        width={64}
                        height={64}
                        onError={() => {
                          const url = gift.qris_url;
                          if (url) setFailedPreviews((previous) => ({ ...previous, [url]: true }));
                        }}
                        className="h-16 w-16 rounded-lg border border-[var(--bp-line)] bg-white object-contain"
                      />
                    ) : (
                      <p role="alert" className="text-xs text-[var(--bp-ink)]">
                        Pratinjau QRIS gagal dimuat. Muat ulang, unggah pengganti, atau hapus gambar.
                      </p>
                    )}
                    {canEdit ? (
                      <form action={qrisRemoveAction} aria-label={`Hapus QRIS ${gift.provider}`}>
                        <input type="hidden" name="invitationId" value={invitationId} />
                        <input type="hidden" name="gift_id" value={gift.id} />
                        <ConfirmSubmit
                          title="Hapus gambar QRIS?"
                          message="Gambar QRIS ini dihapus dari halaman undangan. Rekening dan alamat tetap tersimpan."
                          disabled={busy}
                          className="bp-button bp-button--danger"
                        >
                          {qrisRemovePending ? "Menghapus…" : "Hapus QRIS"}
                        </ConfirmSubmit>
                      </form>
                    ) : null}
                  </div>
                ) : null}
                {canEdit && qrisAllowed ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      aria-expanded={qrisOpen}
                      aria-controls={qrisPanelId}
                      disabled={busy}
                      onClick={() => {
                        setNotice(null);
                        setQrisResetKey((key) => key + 1);
                        setQrisOpenId(qrisOpen ? null : gift.id);
                      }}
                      className="bp-button bp-button--ghost"
                    >
                      {qrisOpen ? "Tutup" : gift.qris_path ? "Ganti QRIS" : "Unggah QRIS"}
                    </button>
                    {qrisOpen ? (
                      <form
                        id={qrisPanelId}
                        aria-label={`${gift.qris_path ? "Ganti" : "Unggah"} QRIS ${gift.provider}`}
                        onSubmit={(event) => void handleQrisSubmit(event, gift)}
                        className="w-full space-y-2 rounded-xl border border-[var(--bp-line)] p-3 sm:w-80"
                      >
                        <input type="hidden" name="invitationId" value={invitationId} />
                        <input type="hidden" name="gift_id" value={gift.id} />
                        <FileDropzone
                          id={`qris_file_${gift.id}`}
                          name="qris_file"
                          accept="image/jpeg,image/png,image/webp"
                          required
                          disabled={busy}
                          label={`Gambar QRIS untuk ${gift.provider}`}
                          hint="JPG, PNG, atau WebP; maks. 2 MB; dikompres otomatis ke maks. 1200 px."
                          resetKey={qrisResetKey}
                        />
                        <button type="submit" disabled={busy} className="bp-button">
                          {qrisCompressing
                            ? "Mengompres…"
                            : qrisBusy
                              ? "Mengunggah…"
                              : gift.qris_path
                                ? "Ganti QRIS"
                                : "Unggah QRIS"}
                        </button>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {canEdit ? (
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setNotice(null);
                      setDraft(null);
                      setRestoreVersion(0);
                      setKind(giftKind);
                      pendingScrollRef.current = true;
                      setEditing(gift);
                    }}
                    className="bp-button bp-button--ghost"
                  >
                    Ubah
                  </button>
                  <form action={deleteAction}>
                    <input type="hidden" name="invitationId" value={invitationId} />
                    <input type="hidden" name="gift_id" value={gift.id} />
                    <ConfirmSubmit
                      title="Hapus hadiah?"
                      message="Rekening atau alamat ini dihapus dari halaman undangan. Tindakan ini tidak bisa dibatalkan."
                      disabled={busy}
                      className="bp-button bp-button--danger"
                    >
                      {deletePending ? "Menghapus…" : "Hapus"}
                    </ConfirmSubmit>
                  </form>
                </div>
              ) : null}
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
