"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  deleteGift,
  removeGiftQris,
  uploadGiftQris,
  upsertGift,
} from "@/lib/dashboard/actions/gifts";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/dashboard/form-state";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { FieldError, FormAlert, INPUT_CLASS, TextField } from "@/components/dashboard/form-ui";
import { qrisFileError } from "@/lib/invitation/qris";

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

const KIND_LABELS: Record<string, string> = {
  bank: "Bank",
  ewallet: "E-wallet",
  alamat: "Alamat",
};

const KIND_OPTIONS = ["bank", "ewallet", "alamat"];

export function GiftsManager({
  invitationId,
  gifts,
}: {
  invitationId: string;
  gifts: GiftRecord[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<GiftRecord | "new" | null>(null);
  const [notice, setNotice] = useState<ActionState | null>(null);
  const [failedPreviews, setFailedPreviews] = useState<Record<string, boolean>>({});

  const [upsertState, upsertAction, upsertPending] = useActionState(
    upsertGift,
    INITIAL_ACTION_STATE,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteGift,
    INITIAL_ACTION_STATE,
  );

  // Aksi berbagi status pending agar unggah, hapus, dan ubah tidak bertabrakan.
  const [qrisState, qrisAction, qrisPending] = useActionState(
    uploadGiftQris,
    INITIAL_ACTION_STATE,
  );
  const [qrisRemoveState, qrisRemoveAction, qrisRemovePending] = useActionState(
    removeGiftQris,
    INITIAL_ACTION_STATE,
  );

  useEffect(() => {
    if (!upsertState.message) return;
    setNotice(upsertState);
    if (upsertState.ok) {
      setEditing(null);
      router.refresh();
    }
  }, [upsertState, router]);

  useEffect(() => {
    if (!deleteState.message) return;
    setNotice(deleteState);
    if (deleteState.ok) router.refresh();
  }, [deleteState, router]);

  useEffect(() => {
    if (!qrisState.message) return;
    setNotice(qrisState);
    if (qrisState.ok) router.refresh();
  }, [qrisState, router]);

  useEffect(() => {
    if (!qrisRemoveState.message) return;
    setNotice(qrisRemoveState);
    if (qrisRemoveState.ok) router.refresh();
  }, [qrisRemoveState, router]);

  const current = editing === "new" ? null : editing;
  const formKey = editing === "new" ? "new" : (current?.id ?? "closed");
  const busy = upsertPending || deletePending || qrisPending || qrisRemovePending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hadiah</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Rekening bank, e-wallet, atau alamat kirim. Urutan kecil tampil lebih dulu.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setNotice(null);
            setEditing("new");
          }}
          className="bp-button"
        >
          Tambah hadiah
        </button>
      </div>

      {notice ? <FormAlert state={notice} /> : null}

      {editing !== null ? (
        <form
          key={formKey}
          action={upsertAction}
          className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <input type="hidden" name="gift_id" value={current?.id ?? ""} />

          <h2 className="text-lg font-semibold tracking-tight">
            {current ? "Ubah hadiah" : "Tambah hadiah"}
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="gift_kind" className="block text-sm font-medium text-neutral-800">
                Jenis
              </label>
              <select
                id="gift_kind"
                name="kind"
                defaultValue={current?.kind ?? "bank"}
                className={INPUT_CLASS}
              >
                {KIND_OPTIONS.map((kind) => (
                  <option key={kind} value={kind}>
                    {KIND_LABELS[kind]}
                  </option>
                ))}
              </select>
              <FieldError id="kind" message={upsertState.fieldErrors?.kind} />
            </div>
            <TextField
              id="sort_order"
              label="Urutan"
              type="number"
              defaultValue={String(current?.sort_order ?? 0)}
              error={upsertState.fieldErrors?.sort_order}
              hint="0–9999."
            />
            <div className="sm:col-span-2">
              <TextField
                id="provider"
                label="Nama bank / e-wallet / lokasi"
                defaultValue={current?.provider ?? ""}
                error={upsertState.fieldErrors?.provider}
                hint="Contoh: BCA, GoPay, atau “Rumah mempelai wanita”. Maksimal 120 karakter."
                required
              />
            </div>
            <TextField
              id="account_number"
              label="Nomor rekening / e-wallet"
              defaultValue={current?.account_number ?? ""}
              error={upsertState.fieldErrors?.account_number}
              hint="Kosongkan untuk hadiah berupa alamat. Maksimal 120 karakter."
            />
            <TextField
              id="account_name"
              label="Atas nama"
              defaultValue={current?.account_name ?? ""}
              error={upsertState.fieldErrors?.account_name}
              hint="Maksimal 120 karakter."
            />
            <div className="sm:col-span-2">
              <TextField
                id="address"
                label="Alamat (untuk hadiah barang)"
                defaultValue={current?.address ?? ""}
                error={upsertState.fieldErrors?.address}
                hint="Maksimal 300 karakter."
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {upsertPending ? "Menyimpan…" : current ? "Simpan perubahan" : "Tambah hadiah"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditing(null)}
              className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 transition hover:border-neutral-500"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {gifts.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-neutral-300 px-4 py-10 text-center text-sm text-neutral-500">
          Belum ada hadiah.
        </p>
      ) : (
        <ul className="space-y-3">
          {gifts.map((gift) => (
            <li
              key={gift.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  {KIND_LABELS[gift.kind] ?? gift.kind} · urutan {gift.sort_order}
                </p>
                <p className="mt-1 text-sm font-medium text-neutral-900">{gift.provider}</p>
                {gift.account_number ? (
                  <p className="mt-0.5 font-mono text-sm text-neutral-700">{gift.account_number}</p>
                ) : null}
                {gift.account_name ? (
                  <p className="mt-0.5 text-xs text-neutral-500">a.n. {gift.account_name}</p>
                ) : null}
                {gift.address ? (
                  <p className="mt-0.5 text-xs text-neutral-500">{gift.address}</p>
                ) : null}
              </div>
              <div className="w-full sm:w-auto">
                {gift.qris_path ? (
                  <div className="flex items-center gap-3">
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
                        className="h-16 w-16 rounded-lg border border-neutral-200 object-contain bg-white"
                      />
                    ) : (
                      <p role="alert" className="text-xs text-neutral-700">
                        Pratinjau QRIS gagal dimuat. Muat ulang, unggah pengganti, atau hapus gambar.
                      </p>
                    )}
                    <form action={qrisRemoveAction} aria-label={`Hapus QRIS ${gift.provider}`}>
                      <input type="hidden" name="invitationId" value={invitationId} />
                      <input type="hidden" name="gift_id" value={gift.id} />
                      <ConfirmSubmit
                        title="Hapus gambar QRIS?"
                        message="Gambar QRIS ini dihapus dari halaman undangan. Rekening dan alamat tetap tersimpan."
                        disabled={busy}
                        className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:border-neutral-500 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {qrisRemovePending ? "Menghapus…" : "Hapus QRIS"}
                      </ConfirmSubmit>
                    </form>
                  </div>
                ) : null}
                  <form
                    action={qrisAction}
                    aria-label={`${gift.qris_path ? "Ganti" : "Unggah"} QRIS ${gift.provider}`}
                    onSubmit={(event) => {
                      const input = event.currentTarget.elements.namedItem("qris_file");
                      if (!(input instanceof HTMLInputElement)) return;
                      const file = input.files?.[0];
                      const error = file ? qrisFileError(file) : "Pilih gambar QRIS terlebih dahulu.";
                      if (error) {
                        event.preventDefault();
                        input.setCustomValidity(error);
                        input.reportValidity();
                        setNotice({ ok: false, message: error });
                      } else {
                        setNotice(null);
                      }
                    }}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="invitationId" value={invitationId} />
                    <input type="hidden" name="gift_id" value={gift.id} />
                    <label className="text-xs font-medium text-neutral-700">
                      <span>Gambar QRIS untuk {gift.provider} (JPG, PNG, WebP; maksimal 2 MB)</span>
                      <input
                        type="file"
                        name="qris_file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={busy}
                        onChange={(event) => event.currentTarget.setCustomValidity("")}
                        required
                        className="block w-full max-w-[15rem] text-xs file:mr-2 file:rounded-lg file:border file:border-neutral-300 file:px-2 file:py-1 file:text-xs file:font-medium"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-800 transition hover:border-neutral-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {qrisPending ? "Mengunggah…" : gift.qris_path ? "Ganti QRIS" : "Unggah QRIS"}
                    </button>
                  </form>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setNotice(null);
                    setEditing(gift);
                  }}
                  className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-800 transition hover:border-neutral-500"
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
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 transition hover:border-red-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {deletePending ? "Menghapus…" : "Hapus"}
                  </ConfirmSubmit>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
