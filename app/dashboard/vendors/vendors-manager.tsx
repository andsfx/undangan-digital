"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { addVendorContact, deleteVendor, upsertVendor } from "@/lib/dashboard/actions";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/dashboard/form-state";
import { formatJakartaDateTime } from "@/lib/dashboard/rsvp-utils";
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
        <p className="text-sm text-neutral-600">
          {vendors.length} vendor pada halaman ini.
        </p>
        <button
          type="button"
          onClick={() => {
            setNotice(null);
            setEditing(editing === "new" ? null : "new");
          }}
          className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700"
        >
          Tambah vendor
        </button>
      </div>

      {notice ? <FormAlert state={notice} /> : null}

      {editing !== null ? (
        <form
          key={current?.id ?? "new"}
          action={upsertAction}
          className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm"
        >
          <input type="hidden" name="vendor_id" value={current?.id ?? ""} />
          <h2 className="text-lg font-semibold tracking-tight">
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
              <label htmlFor="category" className="block text-sm font-medium text-neutral-800">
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
              <label htmlFor="status" className="block text-sm font-medium text-neutral-800">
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

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={upsertPending}
              className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {upsertPending ? "Menyimpan…" : "Simpan vendor"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {vendors.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-neutral-300 bg-white p-6 text-sm text-neutral-600">
          Tidak ada vendor yang cocok dengan filter ini.
        </p>
      ) : (
        <ul className="space-y-3">
          {vendors.map((vendor) => {
            const expanded = expandedId === vendor.id;
            return (
              <li
                key={vendor.id}
                className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{vendor.name}</p>
                    <p className="text-sm text-neutral-600">
                      {categoryLabel(vendor.category)}
                      {vendor.city ? ` · ${vendor.city}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-neutral-600">
                      {[vendor.phone, vendor.email, vendor.instagram]
                        .filter(Boolean)
                        .join(" · ") || "Belum ada kontak"}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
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
                      className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
                    >
                      {expanded ? "Tutup kontak" : `Kontak (${vendor.contacts.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotice(null);
                        setEditing(vendor);
                      }}
                      className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
                    >
                      Ubah
                    </button>
                    <form
                      action={deleteAction}
                      onSubmit={(submitEvent) => {
                        const confirmed = window.confirm(
                          "Hapus vendor ini dari daftar? Catatan kontak tetap tersimpan di database.",
                        );
                        if (!confirmed) submitEvent.preventDefault();
                      }}
                    >
                      <input type="hidden" name="vendor_id" value={vendor.id} />
                      <button
                        type="submit"
                        disabled={deletePending}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                      >
                        Hapus
                      </button>
                    </form>
                  </div>
                </div>

                {expanded ? (
                  <div className="mt-4 space-y-3 border-t border-neutral-100 pt-4">
                    {vendor.contacts.length === 0 ? (
                      <p className="text-sm text-neutral-500">Belum ada catatan kontak.</p>
                    ) : (
                      <ul className="space-y-2">
                        {vendor.contacts.map((contact) => (
                          <li
                            key={contact.id}
                            className="rounded-lg bg-neutral-50 px-3 py-2 text-sm"
                          >
                            <p className="font-medium">
                              {channelLabel(contact.channel)}
                              <span className="ml-2 text-xs font-normal text-neutral-500">
                                {formatJakartaDateTime(contact.contacted_at)}
                              </span>
                            </p>
                            {contact.note ? (
                              <p className="mt-1 whitespace-pre-wrap">{contact.note}</p>
                            ) : null}
                            {contact.outcome ? (
                              <p className="text-xs text-neutral-500">Hasil: {contact.outcome}</p>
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
                          className="block text-sm font-medium text-neutral-800"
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
                        <label
                          htmlFor={`note-${vendor.id}`}
                          className="block text-sm font-medium text-neutral-800"
                        >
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
                        <label
                          htmlFor={`outcome-${vendor.id}`}
                          className="block text-sm font-medium text-neutral-800"
                        >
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
                          className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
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