"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useActionState, useEffect, useState } from "react";
import {
  createGuest,
  deleteGuest,
  importGuestsCsv,
  markSent,
  updateGuest,
} from "@/lib/dashboard/actions";
import {
  INITIAL_ACTION_STATE,
  INITIAL_GUEST_IMPORT_STATE,
  type ActionState,
} from "@/lib/dashboard/form-state";
import {
  DEFAULT_WA_TEMPLATE,
  DELIVERY_LABELS,
  GUEST_FILTERS,
  normalizeWhatsAppPhone,
  renderWhatsAppMessage,
  type GuestFilterValue,
} from "@/lib/dashboard/guest-utils";
import { formatShortDate } from "@/lib/invitation/format";
import { guestDisplayName } from "@/lib/invitation/guest-name";
import { FormAlert, INPUT_CLASS } from "@/components/dashboard/form-ui";
import type { EventOption, GuestDefaults } from "./guest-fields";
import { GuestFieldset } from "./guest-fields";

export interface GuestRecord extends GuestDefaults {
  id: string;
  slug: string;
  delivery: string;
  sent_at: string | null;
  first_opened_at: string | null;
  hasRsvp: boolean;
}

function labelForKind(kind: string): string {
  if (kind === "akad") return "Akad";
  if (kind === "lainnya") return "Lainnya";
  return "Resepsi";
}

export function GuestsManager({
  invitationId,
  invitationSlug,
  couple,
  baseUrl,
  defaultTitle,
  events,
  guests,
  filter,
}: {
  invitationId: string;
  invitationSlug: string;
  couple: string;
  baseUrl: string;
  defaultTitle: string;
  events: EventOption[];
  guests: GuestRecord[];
  filter: GuestFilterValue;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"none" | "create" | "import">("none");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [updateTargetId, setUpdateTargetId] = useState<string | null>(null);
  const [notice, setNotice] = useState<ActionState | null>(null);
  const [template, setTemplate] = useState(DEFAULT_WA_TEMPLATE);
  const [templateSaved, setTemplateSaved] = useState(false);

  const [createState, createAction, createPending] = useActionState(
    createGuest,
    INITIAL_ACTION_STATE,
  );
  const [updateState, updateAction, updatePending] = useActionState(
    updateGuest,
    INITIAL_ACTION_STATE,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteGuest,
    INITIAL_ACTION_STATE,
  );
  const [markState, markAction, markPending] = useActionState(
    markSent,
    INITIAL_ACTION_STATE,
  );
  const [importState, importAction, importPending] = useActionState(
    importGuestsCsv,
    INITIAL_GUEST_IMPORT_STATE,
  );

  const templateKey = `undangan:wa-template:${invitationId}`;

  useEffect(() => {
    const stored = window.localStorage.getItem(templateKey);
    if (stored !== null) setTemplate(stored);
  }, [templateKey]);

  useEffect(() => {
    if (!createState.message) return;
    setNotice(createState);
    if (createState.ok) {
      setMode("none");
      router.refresh();
    }
  }, [createState, router]);

  useEffect(() => {
    if (!updateState.message) return;
    setNotice(updateState);
    if (updateState.ok) {
      setEditingId(null);
      router.refresh();
    }
  }, [updateState, router]);

  useEffect(() => {
    if (!deleteState.message) return;
    setNotice(deleteState);
    if (deleteState.ok) router.refresh();
  }, [deleteState, router]);

  useEffect(() => {
    if (!markState.message) return;
    setNotice(markState);
    if (markState.ok) router.refresh();
  }, [markState, router]);

  useEffect(() => {
    if (!importState.message) return;
    setNotice(importState);
    if (importState.ok) router.refresh();
  }, [importState, router]);

  const eventsById = new Map(events.map((event) => [event.id, event]));
  const updateErrors =
    editingId !== null && updateTargetId === editingId
      ? (updateState.fieldErrors ?? {})
      : {};

  function guestLink(guestSlug: string): string {
    const base = baseUrl.replace(/\/+$/, "");
    return `${base}/${invitationSlug}/${guestSlug}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tamu</h1>
          <p className="mt-1 text-sm text-neutral-600">
            {guests.length} tamu pada filter ini. Undangan per tamu memakai tautan pribadi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setEditingId(null);
              setMode(mode === "create" ? "none" : "create");
            }}
            className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700"
          >
            Tambah tamu
          </button>
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setMode(mode === "import" ? "none" : "import");
            }}
            className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
          >
            Import CSV
          </button>
        </div>
      </div>

      {notice ? <FormAlert state={notice} /> : null}

      {mode === "create" ? (
        <form
          action={createAction}
          className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <h2 className="mb-4 text-lg font-semibold tracking-tight">Tambah tamu</h2>
          <GuestFieldset
            prefix="create"
            defaultTitle={defaultTitle}
            events={events}
            errors={createState.fieldErrors ?? {}}
          />
          <div className="mt-5 flex items-center gap-3">
            <button
              type="submit"
              disabled={createPending}
              className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {createPending ? "Menyimpan…" : "Simpan tamu"}
            </button>
            <button
              type="button"
              onClick={() => setMode("none")}
              className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {mode === "import" ? (
        <form
          action={importAction}
          className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Import CSV</h2>
            <p className="mt-1 text-sm text-neutral-600">
              Header wajib: <code>nama,gelar,telepon,kategori,kursi,acara</code>. Kolom
              <code> acara </code> berisi jenis acara dipisah <code>;</code> (mis.
              <code> akad;resepsi</code>); kosong berarti semua acara aktif.
            </p>
          </div>

          <div>
            <label htmlFor="import-file" className="block text-sm font-medium text-neutral-800">
              File CSV (maks. 256 KB)
            </label>
            <input
              id="import-file"
              name="file"
              type="file"
              accept=".csv,text/csv"
              className="mt-1 block w-full text-sm"
            />
          </div>

          <div>
            <label htmlFor="import-csv" className="block text-sm font-medium text-neutral-800">
              atau tempel teks CSV
            </label>
            <textarea
              id="import-csv"
              name="csv"
              rows={5}
              placeholder={
                "nama,gelar,telepon,kategori,kursi,acara\nBudi Santoso,bapak,081234567890,vip,2,akad;resepsi"
              }
              className={INPUT_CLASS}
            />
          </div>

          {importState.rowErrors && importState.rowErrors.length > 0 ? (
            <ul role="alert" className="space-y-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {importState.rowErrors.map((rowError) => (
                <li key={rowError.line}>
                  Baris {rowError.line}: {rowError.message}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={importPending}
              className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {importPending ? "Mengimpor…" : "Import tamu"}
            </button>
            <span className="text-xs text-neutral-500">
              Semua baris divalidasi dulu; satu error membatalkan seluruh import.
            </span>
          </div>
        </form>
      ) : null}

      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Template WhatsApp</h2>
        <p className="mt-1 text-xs text-neutral-500">
          Placeholder: {"{nama}"}, {"{mempelai}"}, {"{link}"}. Template disimpan di browser
          ini saja; nomor tamu tidak pernah disimpan di localStorage.
        </p>
        <textarea
          aria-label="Template pesan WhatsApp"
          rows={3}
          value={template}
          onChange={(changeEvent) => {
            setTemplate(changeEvent.target.value);
            setTemplateSaved(false);
          }}
          className={INPUT_CLASS}
        />
        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              window.localStorage.setItem(templateKey, template);
              setTemplateSaved(true);
            }}
            className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
          >
            Simpan template
          </button>
          {templateSaved ? (
            <span role="status" className="text-xs text-emerald-700">
              Template tersimpan di perangkat ini.
            </span>
          ) : null}
        </div>
      </section>

      <nav aria-label="Filter tamu" className="flex flex-wrap gap-2 text-sm">
        {GUEST_FILTERS.map((filterOption) => {
          const href =
            filterOption.value === "semua"
              ? `/dashboard/${invitationId}/guests`
              : `/dashboard/${invitationId}/guests?status=${filterOption.value}`;
          const active = filter === filterOption.value;
          return (
            <Link
              key={filterOption.value}
              href={href}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "rounded-full bg-neutral-900 px-3 py-1 font-medium text-white"
                  : "rounded-full border border-neutral-300 px-3 py-1 text-neutral-700 transition hover:bg-neutral-100"
              }
            >
              {filterOption.label}
            </Link>
          );
        })}
      </nav>

      {guests.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-neutral-300 bg-white p-6 text-sm text-neutral-600">
          Belum ada tamu pada filter ini.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th scope="col" className="px-3 py-2">Nama</th>
                <th scope="col" className="px-3 py-2">Gelar</th>
                <th scope="col" className="px-3 py-2">Telepon</th>
                <th scope="col" className="px-3 py-2">Kategori</th>
                <th scope="col" className="px-3 py-2">Kursi</th>
                <th scope="col" className="px-3 py-2">Acara</th>
                <th scope="col" className="px-3 py-2">Status</th>
                <th scope="col" className="px-3 py-2">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {guests.map((guest) => {
                const display = guestDisplayName(guest.title, guest.name);
                const phone = normalizeWhatsAppPhone(guest.phone ?? "");
                const invitationLink = guestLink(guest.slug);
                const message = renderWhatsAppMessage(template, {
                  name: display,
                  couple,
                  link: invitationLink,
                });
                const whatsappHref = phone
                  ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
                  : null;
                const eventLabels = guest.eventIds
                  .map((eventId) => {
                    const event = eventsById.get(eventId);
                    return event ? `${labelForKind(event.kind)}: ${event.title}` : null;
                  })
                  .filter((label): label is string => label !== null);

                return (
                  <Fragment key={guest.id}>
                    <tr className="align-top">
                      <td className="px-3 py-2">
                        <span className="font-medium">{display}</span>
                        <span className="block text-xs text-neutral-500">/{guest.slug}</span>
                      </td>
                      <td className="px-3 py-2">
                        {guest.title === "tanpa_gelar" ? "—" : guest.title}
                      </td>
                      <td className="px-3 py-2">{guest.phone ?? "—"}</td>
                      <td className="px-3 py-2">{guest.category}</td>
                      <td className="px-3 py-2">{guest.seats}</td>
                      <td className="px-3 py-2">
                        {eventLabels.length > 0 ? (
                          <span className="text-xs text-neutral-700">
                            {eventLabels.join("; ")}
                          </span>
                        ) : (
                          <span className="text-xs text-neutral-500">Semua acara</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {guest.first_opened_at
                          ? DELIVERY_LABELS.dibuka
                          : (DELIVERY_LABELS[guest.delivery] ?? guest.delivery)}
                        {guest.sent_at ? (
                          <span className="block text-xs text-neutral-500">
                            {formatShortDate(guest.sent_at)}
                          </span>
                        ) : null}
                        {guest.hasRsvp ? (
                          <span className="block text-xs text-emerald-700">Sudah RSVP</span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-col items-start gap-1.5">
                          {whatsappHref ? (
                            <a
                              href={whatsappHref}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-lg border border-emerald-300 px-2 py-1 text-xs font-medium text-emerald-800 transition hover:bg-emerald-50"
                            >
                              WhatsApp
                            </a>
                          ) : (
                            <span
                              aria-disabled="true"
                              title="Perbaiki nomor telepon tamu"
                              className="rounded-lg border border-neutral-200 px-2 py-1 text-xs text-neutral-400"
                            >
                              Nomor tidak valid
                            </span>
                          )}
                          <form action={markAction}>
                            <input type="hidden" name="invitationId" value={invitationId} />
                            <input type="hidden" name="guest_id" value={guest.id} />
                            <button
                              type="submit"
                              disabled={markPending}
                              className="rounded-lg border border-neutral-300 px-2 py-1 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-60"
                            >
                              Tandai terkirim
                            </button>
                          </form>
                          <button
                            type="button"
                            onClick={() => {
                              setNotice(null);
                              setUpdateTargetId(null);
                              setEditingId(editingId === guest.id ? null : guest.id);
                            }}
                            className="rounded-lg border border-neutral-300 px-2 py-1 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100"
                          >
                            Ubah
                          </button>
                          <form
                            action={deleteAction}
                            onSubmit={(submitEvent) => {
                              const confirmed = window.confirm(
                                "Hapus tamu ini? Tamu tidak bisa membuka undangan lagi; data RSVP dan ucapan tetap tersimpan.",
                              );
                              if (!confirmed) submitEvent.preventDefault();
                            }}
                          >
                            <input type="hidden" name="invitationId" value={invitationId} />
                            <input type="hidden" name="guest_id" value={guest.id} />
                            <button
                              type="submit"
                              disabled={deletePending}
                              className="rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                            >
                              Hapus
                            </button>
                          </form>
                        </div>
                      </td>
                    </tr>
                    {editingId === guest.id ? (
                      <tr>
                        <td colSpan={8} className="bg-neutral-50 px-3 py-4">
                          <form
                            key={guest.id}
                            action={updateAction}
                            onSubmit={() => setUpdateTargetId(guest.id)}
                          >
                            <input type="hidden" name="invitationId" value={invitationId} />
                            <input type="hidden" name="guest_id" value={guest.id} />
                            <GuestFieldset
                              prefix={`edit-${guest.id}`}
                              guest={guest}
                              events={events}
                              errors={updateErrors}
                            />
                            <div className="mt-4 flex items-center gap-3">
                              <button
                                type="submit"
                                disabled={updatePending}
                                className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {updatePending ? "Menyimpan…" : "Simpan perubahan"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
                              >
                                Batal
                              </button>
                            </div>
                          </form>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}