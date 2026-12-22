"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { addVendorContact, deleteVendor, upsertVendor } from "@/lib/dashboard/actions/vendors";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/dashboard/form-state";
import { formatJakartaDateTime } from "@/lib/dashboard/rsvp-utils";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import {
  VENDOR_CATEGORIES,
  VENDOR_CONTACT_CHANNELS,
  VENDOR_STATUSES,
} from "@/lib/dashboard/vendor-utils";
import {
  FieldError,
  FormAlert,
  INPUT_CLASS,
  TextAreaField,
  TextField,
} from "@/components/dashboard/form-ui";

export interface VendorContactRecord {
  id: string;
  channel: string;
  note: string | null;
  outcome: string | null;
  contacted_at: string;
}

export interface VendorRecord {
  id: string;
  name: string;
  category: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  rating: number | null;
  review_count: number;
  description: string | null;
  price_note: string | null;
  status: string;
  source_url: string | null;
  /** `null` berarti katalog bawaan (read-only bagi pengguna). */
  createdBy: string | null;
  contacts: VendorContactRecord[];
}

function categoryLabel(value: string): string {
  return VENDOR_CATEGORIES.find((category) => category.value === value)?.label ?? value;
}

function statusLabel(value: string): string {
  return VENDOR_STATUSES.find((status) => status.value === value)?.label ?? value;
}

function channelLabel(value: string): string {
  return VENDOR_CONTACT_CHANNELS.find((channel) => channel.value === value)?.label ?? value;
}

export function VendorsManager({ vendors }: { vendors: VendorRecord[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<VendorRecord | "new" | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<ActionState | null>(null);

  const [upsertState, upsertAction, upsertPending] = useActionState(
    upsertVendor,
    INITIAL_ACTION_STATE,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteVendor,
    INITIAL_ACTION_STATE,
  );
  const [contactState, contactAction, contactPending] = useActionState(
    addVendorContact,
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
    if (!contactState.message) return;
    setNotice(contactState);
    if (contactState.ok) router.refresh();
  }, [contactState, router]);

  const current = editing === "new" ? null : editing;
  const errors = upsertState.fieldErrors ?? {};

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--bp-muted)]">
          {vendors.length} vendor pada halaman ini.
        </p>
        <button
          type="button"
          onClick={() => {
            setNotice(null);
            setEditing(editing === "new" ? null : "new");
          }}
          className="bp-button"
        >
          Tambah vendor
        </button>
      </div>

      {notice ? <FormAlert state={notice} /> : null}

      {editing !== null ? (
        <form key={current?.id ?? "new"} action={upsertAction} className="bp-panel space-y-4 p-6">
          <input type="hidden" name="vendor_id" value={current?.id ?? ""} />
          <h2 className="font-[family-name:var(--font-display)] text-2xl tracking-[-0.02em]">
            {current ? "Ubah vendor" : "Tambah vendor"}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              id="name"
              label="Nama vendor"
              defaultValue={current?.name}
              error={errors.name}
              required
            />

            <div>
              <label htmlFor="category" className="bp-label block">
                Kategori
              </label>
              <select
                id="category"
                name="category"
                defaultValue={current?.category ?? "lainnya"}
                className={INPUT_CLASS}
              >
                {VENDOR_CATEGORIES.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </select>
              <FieldError id="category" message={errors.category} />
            </div>

            <TextField id="city" label="Kota" defaultValue={current?.city} error={errors.city} />
            <TextField
              id="address"
              label="Alamat"
              defaultValue={current?.address}
              error={errors.address}
            />
            <TextField
              id="phone"
              label="Telepon"
              defaultValue={current?.phone}
              error={errors.phone}
            />
            <TextField
              id="email"
              label="Email"
              type="email"
              defaultValue={current?.email}
              error={errors.email}
            />
            <TextField
              id="instagram"
              label="Instagram"
              defaultValue={current?.instagram}
              error={errors.instagram}
              placeholder="@nama"
            />

            <div>
              <label htmlFor="status" className="bp-label block">
                Status
              </label>
              <select
                id="status"
                name="status"
                defaultValue={current?.status ?? "baru"}
                className={INPUT_CLASS}
              >
                {VENDOR_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
              <FieldError id="status" message={errors.status} />
            </div>

            <TextField
              id="rating"
              label="Rating (0–5)"
              type="number"
              step="0.1"
              defaultValue={current?.rating !== null && current?.rating !== undefined ? String(current.rating) : ""}
              error={errors.rating}
            />
            <TextField
              id="review_count"
              label="Jumlah ulasan"
              type="number"
              step="1"
              defaultValue={String(current?.review_count ?? 0)}
              error={errors.review_count}
            />
            <TextField
              id="price_note"
              label="Catatan harga"
              defaultValue={current?.price_note}
              error={errors.price_note}
            />
            <div className="sm:col-span-2">
              <TextField
                id="source_url"
                label="URL sumber"
                type="url"
                defaultValue={current?.source_url}
                error={errors.source_url}
                hint="Unik; dipakai untuk menandai sumber data vendor."
              />
            </div>
            <div className="sm:col-span-2">
              <TextAreaField
                id="description"
                label="Deskripsi"
                defaultValue={current?.description}
                error={errors.description}
                rows={3}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={upsertPending} className="bp-button">
              {upsertPending ? "Menyimpan…" : "Simpan vendor"}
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

      {vendors.length === 0 ? (
        <p className="bp-panel border-dashed p-6 text-sm text-[var(--bp-muted)]">
          Belum ada vendor yang bisa ditampilkan. Longgarkan filter atau tambahkan vendor baru.
        </p>
      ) : (
        <ul className="space-y-3">
          {vendors.map((vendor) => {
            const expanded = expandedId === vendor.id;
            const isCatalog = vendor.createdBy === null;
            return (
              <li key={vendor.id} className="bp-panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {vendor.name}
                      {isCatalog ? (
                        <span className="ml-2 rounded-full border border-[var(--bp-line-strong)] px-2 py-0.5 font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.08em] text-[var(--bp-muted)]">
                          Katalog
                        </span>
                      ) : null}
                    </p>
                    <p className="text-sm text-[var(--bp-muted)]">
                      {categoryLabel(vendor.category)}
                      {vendor.city ? ` · ${vendor.city}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-[var(--bp-muted)]">
                      {[vendor.phone, vendor.email, vendor.instagram]
                        .filter(Boolean)
                        .join(" · ") || "Belum ada kontak"}
                    </p>
                    <p className="mt-1 text-xs text-[var(--bp-muted)]">
                      Status: {statusLabel(vendor.status)}
                      {vendor.rating !== null ? ` · Rating ${vendor.rating}` : ""}
                      {vendor.review_count > 0 ? ` (${vendor.review_count} ulasan)` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setNotice(null);
                        setExpandedId(expanded ? null : vendor.id);
                      }}
                      className="bp-button bp-button--ghost"
                    >
                      {expanded ? "Tutup kontak" : `Kontak (${vendor.contacts.length})`}
                    </button>
                    {isCatalog ? null : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setNotice(null);
                            setEditing(vendor);
                          }}
                          className="bp-button bp-button--ghost"
                        >
                          Ubah
                        </button>
                        <form action={deleteAction}>
                          <input type="hidden" name="vendor_id" value={vendor.id} />
                          <ConfirmSubmit
                            title="Hapus vendor?"
                            message="Vendor dihapus dari direktori. Catatan kontak tetap tersimpan di database."
                            disabled={deletePending}
                            className="bp-button bp-button--ghost border-red-300 text-red-700"
                          >
                            Hapus
                          </ConfirmSubmit>
                        </form>
                      </>
                    )}
                  </div>
                </div>

                {expanded ? (
                  <div className="mt-4 space-y-3 border-t border-[var(--bp-line)] pt-4">
                    {vendor.contacts.length === 0 ? (
                      <p className="text-sm text-[var(--bp-muted)]">Belum ada catatan kontak.</p>
                    ) : (
                      <ul className="space-y-2">
                        {vendor.contacts.map((contact) => (
                          <li
                            key={contact.id}
                            className="rounded-lg bg-[var(--bp-stub)] px-3 py-2 text-sm"
                          >
                            <p className="font-medium">
                              {channelLabel(contact.channel)}
                              <span className="ml-2 text-xs font-normal text-[var(--bp-muted)]">
                                {formatJakartaDateTime(contact.contacted_at)}
                              </span>
                            </p>
                            {contact.note ? (
                              <p className="mt-1 whitespace-pre-wrap">{contact.note}</p>
                            ) : null}
                            {contact.outcome ? (
                              <p className="text-xs text-[var(--bp-muted)]">
                                Hasil: {contact.outcome}
                              </p>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}

                    <form action={contactAction} className="grid gap-3 sm:grid-cols-3">
                      <input type="hidden" name="vendor_id" value={vendor.id} />
                      <div>
                        <label
                          htmlFor={`channel-${vendor.id}`}
                          className="bp-label block"
                        >
                          Kanal
                        </label>
                        <select
                          id={`channel-${vendor.id}`}
                          name="channel"
                          defaultValue="whatsapp"
                          className={INPUT_CLASS}
                        >
                          {VENDOR_CONTACT_CHANNELS.map((channel) => (
                            <option key={channel.value} value={channel.value}>
                              {channel.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor={`note-${vendor.id}`} className="bp-label block">
                          Catatan
                        </label>
                        <input
                          id={`note-${vendor.id}`}
                          name="note"
                          type="text"
                          className={INPUT_CLASS}
                        />
                        <FieldError id={`note-${vendor.id}`} message={contactState.fieldErrors?.note} />
                      </div>
                      <div>
                        <label htmlFor={`outcome-${vendor.id}`} className="bp-label block">
                          Hasil
                        </label>
                        <input
                          id={`outcome-${vendor.id}`}
                          name="outcome"
                          type="text"
                          className={INPUT_CLASS}
                        />
                        <FieldError
                          id={`outcome-${vendor.id}`}
                          message={contactState.fieldErrors?.outcome}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="submit"
                          disabled={contactPending}
                          className="bp-button"
                        >
                          {contactPending ? "Menyimpan…" : "Catat kontak"}
                        </button>
                      </div>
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
