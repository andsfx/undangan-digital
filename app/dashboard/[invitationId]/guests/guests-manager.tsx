"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useState } from "react";
import {
  bulkMarkSent,
  createGuest,
  deleteGuest,
  importGuestsCsv,
  markSent,
  updateGuest,
} from "@/lib/dashboard/actions/guests";
import {
  INITIAL_ACTION_STATE,
  INITIAL_GUEST_IMPORT_STATE,
  type ActionState,
} from "@/lib/dashboard/form-state";
import {
  DEFAULT_WA_TEMPLATE,
  DELIVERY_LABELS,
  GUEST_CATEGORIES,
  GUEST_FILTERS,
  GUEST_TITLES,
  normalizeWhatsAppPhone,
  renderWhatsAppMessage,
  type GuestFilterValue,
} from "@/lib/dashboard/guest-utils";
import { formatShortDate } from "@/lib/invitation/format";
import { guestDisplayName } from "@/lib/invitation/guest-name";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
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
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("semua");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
  const [bulkState, bulkAction, bulkPending] = useActionState(
    bulkMarkSent,
    INITIAL_ACTION_STATE,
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

  useEffect(() => {
    if (!bulkState.message) return;
    setNotice(bulkState);
    if (bulkState.ok) {
      setSelected(new Set());
      router.refresh();
    }
  }, [bulkState, router]);

  const eventsById = new Map(events.map((event) => [event.id, event]));
  const updateErrors =
    editingId !== null && updateTargetId === editingId
      ? (updateState.fieldErrors ?? {})
      : {};

  function guestLink(guestSlug: string): string {
    const base = baseUrl.replace(/\/+$/, "");
    return `${base}/${invitationSlug}/${guestSlug}`;
  }

  const visibleGuests = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return guests.filter((guest) => {
      if (category !== "semua" && guest.category !== category) return false;
      if (!needle) return true;
      const display = guestDisplayName(guest.title, guest.name);
      return [display, guest.name, guest.phone ?? "", guest.slug]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [guests, query, category]);

  const editingGuest = editingId ? guests.find((guest) => guest.id === editingId) ?? null : null;
  const selectedGuests = visibleGuests.filter((guest) => selected.has(guest.id));
  const allVisibleSelected =
    visibleGuests.length > 0 && visibleGuests.every((guest) => selected.has(guest.id));

  function toggleSelected(guestId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(guestId)) next.delete(guestId);
      else next.add(guestId);
      return next;
    });
  }

  function toggleAllVisible() {
    setSelected((current) => {
      const next = new Set(current);
      if (allVisibleSelected) {
        for (const guest of visibleGuests) next.delete(guest.id);
      } else {
        for (const guest of visibleGuests) next.add(guest.id);
      }
      return next;
    });
  }

  async function copyText(text: string, id: string) {
    if (!text.trim()) {
      setNotice({ ok: false, message: "Tidak ada tamu yang tampil untuk disalin." });
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setNotice({ ok: true, message: "Tautan disalin." });
      window.setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 2000);
    } catch {
      setNotice({ ok: false, message: "Browser menolak akses clipboard. Salin tautan secara manual." });
    }
  }

  function downloadLinks() {
    const rows = selectedGuests.length > 0 ? selectedGuests : visibleGuests;
    if (rows.length === 0) {
      setNotice({ ok: false, message: "Tidak ada tamu yang bisa diunduh." });
      return;
    }
    const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const csv = [
      "nama,tautan",
      ...rows.map((guest) =>
        [escape(guestDisplayName(guest.title, guest.name)), escape(guestLink(guest.slug))].join(","),
      ),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "tautan-tamu.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tamu</h1>
          <p className="mt-1 text-sm text-neutral-600">
            {visibleGuests.length} dari {guests.length} tamu. Undangan per tamu memakai tautan
            pribadi.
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
            className="bp-button"
          >
            Tambah tamu
          </button>
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setMode(mode === "import" ? "none" : "import");
            }}
            className="bp-button bp-button--ghost"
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

      <details className="rounded-2xl border border-neutral-200 bg-white shadow-sm">
        <summary className="cursor-pointer px-5 py-4 text-sm font-semibold">
          Template WhatsApp
          <span className="ml-2 font-normal text-neutral-500">disimpan di browser ini</span>
        </summary>
        <div className="border-t border-neutral-100 p-5">
          <p className="text-xs text-neutral-600">
            Placeholder: {"{nama}"}, {"{mempelai}"}, {"{link}"}. Template tidak ikut ke
            perangkat lain; salin teksnya bila berpindah browser.
          </p>
          <textarea
            aria-label="Template pesan WhatsApp"
            rows={3}
            value={template}
            onChange={(changeEvent) => {
              setTemplate(changeEvent.target.value);
              setTemplateSaved(false);
            }}
            className={`${INPUT_CLASS} mt-2`}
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
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(changeEvent) => {
            setQuery(changeEvent.target.value);
            setSelected(new Set());
          }}
          placeholder="Cari nama, telepon, atau slug"
          aria-label="Cari tamu"
          className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 outline-none transition focus:border-neutral-500 focus:ring-2 focus:ring-neutral-200 sm:w-72"
        />
        <select
          value={category}
          onChange={(changeEvent) => {
            setCategory(changeEvent.target.value);
            setSelected(new Set());
          }}
          aria-label="Filter kategori tamu"
          className="rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
        >
          <option value="semua">Semua kategori</option>
          {GUEST_CATEGORIES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {query || category !== "semua" ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory("semua");
              setSelected(new Set());
            }}
            className="rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 underline underline-offset-4 hover:text-neutral-900"
          >
            Reset
          </button>
        ) : null}
        <button
          type="button"
          onClick={downloadLinks}
          className="rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
        >
          Unduh CSV tautan
        </button>
      </div>

      {selectedGuests.length > 0 ? (
        <form
          action={bulkAction}
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-neutral-200 bg-white p-3 shadow-sm"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          {selectedGuests.map((guest) => (
            <input key={guest.id} type="hidden" name="guest_ids" value={guest.id} />
          ))}
          <span className="text-sm font-medium">{selectedGuests.length} dipilih</span>
          <button
            type="submit"
            disabled={bulkPending}
            className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:opacity-60"
          >
            {bulkPending ? "Menandai…" : "Tandai terkirim"}
          </button>
          <button
            type="button"
            onClick={() => {
              void copyText(
                selectedGuests.map((guest) => guestLink(guest.slug)).join("\n"),
                "bulk",
              );
            }}
            className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
          >
            {copiedId === "bulk" ? "Tersalin" : "Salin tautan"}
          </button>
          <button
            type="button"
            onClick={downloadLinks}
            className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
          >
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-neutral-700 underline underline-offset-4 hover:text-neutral-900"
          >
            Batal
          </button>
        </form>
      ) : null}

      {editingGuest ? (
        <form
          key={editingGuest.id}
          action={updateAction}
          onSubmit={() => setUpdateTargetId(editingGuest.id)}
          className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold tracking-tight">
              Ubah {guestDisplayName(editingGuest.title, editingGuest.name)}
            </h2>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="text-sm font-medium text-neutral-600 underline underline-offset-4"
            >
              Tutup
            </button>
          </div>
          <input type="hidden" name="invitationId" value={invitationId} />
          <input type="hidden" name="guest_id" value={editingGuest.id} />
          <div className="mt-4">
            <GuestFieldset
              prefix={`edit-${editingGuest.id}`}
              guest={editingGuest}
              events={events}
              errors={updateErrors}
            />
          </div>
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
      ) : null}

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
                  ? "inline-flex min-h-11 items-center rounded-full bg-neutral-900 px-3 font-medium text-white"
                  : "inline-flex min-h-11 items-center rounded-full border border-neutral-300 px-3 text-neutral-700 transition hover:bg-neutral-100"
              }
            >
              {filterOption.label}
            </Link>
          );
        })}
      </nav>

      {visibleGuests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-6 text-sm text-neutral-600">
          <p>
            {guests.length === 0
              ? "Belum ada tamu. Tambahkan tamu pertama lewat tombol di atas."
              : "Tidak ada tamu yang cocok dengan pencarian atau filter ini."}
          </p>
          {guests.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("semua");
              }}
              className="mt-2 font-medium text-neutral-900 underline underline-offset-4"
            >
              Reset pencarian
            </button>
          ) : null}
        </div>
      ) : (
        <div className="hidden overflow-x-auto rounded-2xl border border-neutral-200 bg-white shadow-sm md:block">
          <table className="min-w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th scope="col" className="w-8 px-3 py-2">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    aria-label="Pilih semua tamu yang tampil"
                    className="h-4 w-4"
                  />
                </th>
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
              {visibleGuests.map((guest) => {
                const display = guestDisplayName(guest.title, guest.name);
                const hasPhone = Boolean(guest.phone?.trim());
                const phone = normalizeWhatsAppPhone(guest.phone ?? "");
                const titleLabel =
                  GUEST_TITLES.find((option) => option.value === guest.title)?.label ?? guest.title;
                const categoryLabel =
                  GUEST_CATEGORIES.find((option) => option.value === guest.category)?.label ??
                  guest.category;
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
                    return event ? event.title : null;
                  })
                  .filter((label): label is string => label !== null);

                return (
                  <tr key={guest.id} className="align-top">
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selected.has(guest.id)}
                        onChange={() => toggleSelected(guest.id)}
                        aria-label={`Pilih ${display}`}
                        className="h-4 w-4"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-medium">{display}</span>
                      <span className="block text-xs text-neutral-500">/{guest.slug}</span>
                    </td>
                    <td className="px-3 py-2">{titleLabel}</td>
                    <td className="px-3 py-2">{guest.phone ?? "—"}</td>
                    <td className="px-3 py-2">{categoryLabel}</td>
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
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
                          {guest.first_opened_at
                            ? DELIVERY_LABELS.dibuka
                            : (DELIVERY_LABELS[guest.delivery] ?? guest.delivery)}
                        </span>
                        {guest.sent_at ? (
                          <span className="mt-1 block text-xs text-neutral-500">
                            {formatShortDate(guest.sent_at)}
                          </span>
                        ) : null}
                        {guest.hasRsvp ? (
                          <span className="mt-1 block text-xs text-emerald-700">Sudah RSVP</span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        <div className="grid min-w-[10.5rem] grid-cols-2 gap-1.5">
                          <div className="col-span-2">
                            {whatsappHref ? (
                              <a
                                href={whatsappHref}
                                target="_blank"
                                rel="noreferrer"
                                className="flex min-h-11 items-center justify-center rounded-lg border border-emerald-300 px-2 text-center text-xs font-medium text-emerald-800 transition hover:bg-emerald-50"
                              >
                                WhatsApp
                              </a>
                            ) : (
                              <span className="block rounded-lg border border-neutral-200 px-2 py-1 text-center text-xs text-neutral-500">
                                {hasPhone ? "Nomor tidak valid" : "Belum ada nomor"}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void copyText(invitationLink, guest.id)}
                            className="rounded-lg border border-neutral-300 px-2 py-1 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100"
                          >
                            {copiedId === guest.id ? "Tersalin" : "Salin"}
                          </button>
                          <form action={markAction}>
                            <input type="hidden" name="invitationId" value={invitationId} />
                            <input type="hidden" name="guest_id" value={guest.id} />
                            <button
                              type="submit"
                              disabled={markPending}
                              title="Tandai sudah dikirim"
                              className="w-full rounded-lg border border-neutral-300 px-2 py-1 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-60"
                            >
                              Tandai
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
                          <form action={deleteAction}>
                            <input type="hidden" name="invitationId" value={invitationId} />
                            <input type="hidden" name="guest_id" value={guest.id} />
                            <ConfirmSubmit
                              title="Hapus tamu?"
                              message="Tamu tidak bisa membuka undangan lagi. Data RSVP dan ucapan tetap tersimpan."
                              disabled={deletePending}
                              className="w-full rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                            >
                              Hapus
                            </ConfirmSubmit>
                          </form>
                        </div>
                      </td>
                    </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {visibleGuests.length > 0 ? (
        <ul className="grid gap-3 md:hidden">
          {visibleGuests.map((guest) => {
            const display = guestDisplayName(guest.title, guest.name);
            const hasPhone = Boolean(guest.phone?.trim());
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
            const categoryLabel =
              GUEST_CATEGORIES.find((option) => option.value === guest.category)?.label ??
              guest.category;
            const eventLabels = guest.eventIds
              .map((eventId) => {
                const event = eventsById.get(eventId);
                return event ? event.title : null;
              })
              .filter((label): label is string => label !== null);

            return (
              <li
                key={guest.id}
                className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={selected.has(guest.id)}
                    onChange={() => toggleSelected(guest.id)}
                    aria-label={`Pilih ${display}`}
                    className="mt-1 h-4 w-4"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{display}</p>
                    <p className="text-xs text-neutral-500">/{guest.slug}</p>
                  </div>
                  <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
                    {guest.first_opened_at
                      ? DELIVERY_LABELS.dibuka
                      : (DELIVERY_LABELS[guest.delivery] ?? guest.delivery)}
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                  <div>
                    <dt className="text-neutral-500">Telepon</dt>
                    <dd className="text-neutral-800">
                      {guest.phone ?? (hasPhone ? "Tidak valid" : "—")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Kategori</dt>
                    <dd className="text-neutral-800">{categoryLabel}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Kursi</dt>
                    <dd className="text-neutral-800">{guest.seats}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Acara</dt>
                    <dd className="text-neutral-800">
                      {eventLabels.length > 0 ? eventLabels.join("; ") : "Semua acara"}
                    </dd>
                  </div>
                </dl>

                {guest.hasRsvp ? (
                  <p className="mt-2 text-xs font-medium text-emerald-700">Sudah RSVP</p>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  {whatsappHref ? (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center rounded-lg border border-emerald-300 px-3 text-xs font-medium text-emerald-800"
                    >
                      WhatsApp
                    </a>
                  ) : (
                    <span className="inline-flex min-h-11 items-center rounded-lg border border-neutral-200 px-3 text-xs text-neutral-500">
                      {hasPhone ? "Nomor tidak valid" : "Belum ada nomor"}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void copyText(invitationLink, guest.id)}
                    className="inline-flex min-h-11 items-center rounded-lg border border-neutral-300 px-3 text-xs font-medium text-neutral-700"
                  >
                    {copiedId === guest.id ? "Tersalin" : "Salin tautan"}
                  </button>
                </div>

                <details className="mt-2">
                  <summary className="flex min-h-11 cursor-pointer items-center text-xs font-medium text-neutral-600">
                    Aksi lain
                  </summary>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setNotice(null);
                        setUpdateTargetId(null);
                        setEditingId(guest.id);
                      }}
                      className="inline-flex min-h-11 items-center rounded-lg border border-neutral-300 px-3 text-xs font-medium text-neutral-700"
                    >
                      Ubah
                    </button>
                    <form action={markAction}>
                      <input type="hidden" name="invitationId" value={invitationId} />
                      <input type="hidden" name="guest_id" value={guest.id} />
                      <button
                        type="submit"
                        disabled={markPending}
                        className="inline-flex min-h-11 items-center rounded-lg border border-neutral-300 px-3 text-xs font-medium text-neutral-700 disabled:opacity-60"
                      >
                        Tandai terkirim
                      </button>
                    </form>
                    <form action={deleteAction}>
                      <input type="hidden" name="invitationId" value={invitationId} />
                      <input type="hidden" name="guest_id" value={guest.id} />
                      <ConfirmSubmit
                        title="Hapus tamu?"
                        message="Tamu tidak bisa membuka undangan lagi. Data RSVP dan ucapan tetap tersimpan."
                        disabled={deletePending}
                        className="inline-flex min-h-11 items-center rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 disabled:opacity-60"
                      >
                        Hapus
                      </ConfirmSubmit>
                    </form>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}