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
import { csvCell, csvDocument } from "@/lib/dashboard/csv";
import {
  INITIAL_ACTION_STATE,
  INITIAL_GUEST_IMPORT_STATE,
  type ActionState,
} from "@/lib/dashboard/form-state";
import {
  DELIVERY_LABELS,
  GUEST_CATEGORIES,
  GUEST_FILTERS,
  GUEST_TITLES,
  normalizeWhatsAppPhone,
  type GuestFilterValue,
} from "@/lib/dashboard/guest-utils";
import { presetForCategory, renderTemplate, type WhatsappTemplates } from "@/lib/dashboard/whatsapp";
import { SendQueue } from "./send-queue";
import { WhatsappTemplatesForm } from "./whatsapp-templates-form";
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
  allGuests,
  filter,
  canEdit,
  templates,
  templatesUnavailable,
}: {
  invitationId: string;
  invitationSlug: string;
  couple: string;
  baseUrl: string;
  defaultTitle: string;
  events: EventOption[];
  guests: GuestRecord[];
  allGuests: GuestRecord[];
  filter: GuestFilterValue;
  canEdit: boolean;
  templates: WhatsappTemplates;
  templatesUnavailable: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"none" | "create" | "import">("none");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [updateTargetId, setUpdateTargetId] = useState<string | null>(null);
  const [notice, setNotice] = useState<ActionState | null>(null);
  const [createDraft, setCreateDraft] = useState<FormData | null>(null);
  const [updateDraft, setUpdateDraft] = useState<FormData | null>(null);
  const [createVersion, setCreateVersion] = useState(0);
  const [updateVersion, setUpdateVersion] = useState(0);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("semua");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);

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


  useEffect(() => {
    if (!createState.message && !createState.fieldErrors) return;
    setNotice(createState);
    if (createState.ok) {
      setMode("none");
      setCreateDraft(null);
      router.refresh();
    } else {
      // React 19 me-reset form uncontrolled setelah action; remount dengan
      // isian terakhir agar nilai yang diketik tidak hilang.
      setCreateVersion((version) => version + 1);
    }
  }, [createState, router]);

  useEffect(() => {
    if (!updateState.message && !updateState.fieldErrors) return;
    setNotice(updateState);
    if (updateState.ok) {
      setEditingId(null);
      setUpdateDraft(null);
      router.refresh();
    } else {
      setUpdateVersion((version) => version + 1);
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

  function whatsappMessage(guest: GuestRecord, link: string): string {
    const eventTitles = guest.eventIds
      .map((id) => eventsById.get(id)?.title)
      .filter((title): title is string => Boolean(title));
    return renderTemplate(templates.bodies[presetForCategory(guest.category, templates.preset)], {
      nama: guestDisplayName(guest.title, guest.name),
      mempelai: couple,
      link,
      acara: eventTitles.length > 0 ? eventTitles.join(" dan ") : "acara pernikahan",
      kursi: `${guest.seats} orang`,
    });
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

  function downloadSampleCsv() {
    const csv = csvDocument([
      "nama,gelar,telepon,kategori,kursi,acara",
      "Budi Santoso,bapak,081234567890,vip,2,akad;resepsi",
      "Siti Aminah,ibu,081298765432,keluarga,4,",
    ]);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "contoh-import-tamu.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function downloadLinks() {
    const rows = selectedGuests.length > 0 ? selectedGuests : visibleGuests;
    if (rows.length === 0) {
      setNotice({ ok: false, message: "Tidak ada tamu yang bisa diunduh." });
      return;
    }
    const csv = csvDocument([
      "nama,tautan",
      ...rows.map((guest) =>
        [csvCell(guestDisplayName(guest.title, guest.name)), csvCell(guestLink(guest.slug))].join(","),
      ),
    ]);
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
          <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-[-0.03em]">Tamu</h1>
          <p className="mt-1 text-sm text-[var(--bp-muted)]">
            {visibleGuests.length} dari {guests.length} tamu. Undangan per tamu memakai tautan
            pribadi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => {
              setNotice(null);
              setEditingId(null);
              setCreateDraft(null);
              setCreateVersion(0);
              setMode(mode === "create" ? "none" : "create");
            }}
            className="bp-button"
          >
            Tambah tamu
          </button>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => {
              setNotice(null);
              setMode(mode === "import" ? "none" : "import");
            }}
            className="bp-button bp-button--ghost"
          >
            Import CSV
          </button>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => {
              setNotice(null);
              setQueueOpen((current) => !current);
            }}
            className="bp-button bp-button--ghost"
          >
            {queueOpen ? "Sembunyikan Sebar Cepat" : "Mode Sebar Cepat"}
          </button>
        </div>
      </div>

      {notice ? <FormAlert state={notice} /> : null}
      {!canEdit ? <p role="status" className="text-sm text-[var(--bp-muted)]">Akses Anda hanya lihat. Pemilik atau editor dapat mengubah tamu dan template pesan.</p> : null}

      {mode === "create" ? (
        <form
          key={`create-${createVersion}`}
          action={createAction}
          onSubmit={(event) => setCreateDraft(new FormData(event.currentTarget))}
          className="bp-panel p-6"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <h2 className="mb-4 text-lg font-semibold tracking-tight">Tambah tamu</h2>
          <GuestFieldset
            prefix="create"
            defaultTitle={defaultTitle}
            events={events}
            errors={createState.fieldErrors ?? {}}
            draft={createDraft}
          />
          <div className="mt-5 flex items-center gap-3">
            <button
              type="submit"
              disabled={!canEdit || createPending}
              className="bp-button"
            >
              {createPending ? "Menyimpan..." : "Simpan tamu"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("none");
                setCreateDraft(null);
              }}
              className="bp-button bp-button--ghost"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {queueOpen ? (
        <SendQueue
          invitationId={invitationId}
          invitationSlug={invitationSlug}
          couple={couple}
          baseUrl={baseUrl}
          events={events}
          guests={allGuests}
          templates={templates}
          templatesUnavailable={templatesUnavailable}
          canEdit={canEdit}
          onCloseAction={() => setQueueOpen(false)}
        />
      ) : null}

      {mode === "import" ? (
        <form
          action={importAction}
          className="bp-panel space-y-3 p-6"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
            <h2 className="text-lg font-semibold tracking-tight">Import CSV</h2>
            <p className="mt-1 text-sm text-[var(--bp-muted)]">
              Header wajib: <code>nama,gelar,telepon,kategori,kursi,acara</code>. Kolom
              <code> acara </code> berisi jenis acara dipisah <code>;</code> (mis.
              <code> akad;resepsi</code>); kosong berarti semua acara aktif.
            </p>
            </div>
            <button
              type="button"
              onClick={downloadSampleCsv}
              className="bp-button bp-button--ghost"
            >
              Unduh Contoh CSV
            </button>
          </div>

          <div>
            <label htmlFor="import-file" className="block text-sm font-medium text-[var(--bp-ink)]">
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
            <label htmlFor="import-csv" className="block text-sm font-medium text-[var(--bp-ink)]">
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
              disabled={!canEdit || importPending}
              className="bp-button"
            >
              {importPending ? "Mengimpor..." : "Import tamu"}
            </button>
            <span className="text-xs text-[var(--bp-muted)]">
              Semua baris divalidasi dulu; satu error membatalkan seluruh import.
            </span>
          </div>
        </form>
      ) : null}

      <WhatsappTemplatesForm
        key={`${invitationId}-${templatesUnavailable ? "unavailable" : "available"}`}
        invitationId={invitationId}
        templates={templates}
        canEdit={canEdit && !templatesUnavailable}
        unavailable={templatesUnavailable}
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-72">
          <label htmlFor="guest-search" className="mb-1 block text-sm font-medium">Cari tamu</label>
        <input
          type="search"
          id="guest-search"
          value={query}
          onChange={(changeEvent) => {
            setQuery(changeEvent.target.value);
            setSelected(new Set());
          }}
          placeholder="Cari nama, telepon, atau slug"
          className="bp-field"
        />
        </div>
        <div>
          <label htmlFor="guest-category-filter" className="mb-1 block text-sm font-medium">Kategori</label>
        <select
          id="guest-category-filter"
          value={category}
          onChange={(changeEvent) => {
            setCategory(changeEvent.target.value);
            setSelected(new Set());
          }}
          className="bp-field"
        >
          <option value="semua">Semua kategori</option>
          {GUEST_CATEGORIES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        </div>
        {query || category !== "semua" ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory("semua");
              setSelected(new Set());
            }}
            className="bp-button bp-button--ghost"
          >
            Reset
          </button>
        ) : null}
        <button
          type="button"
          onClick={downloadLinks}
          className="bp-button bp-button--ghost"
        >
          Unduh CSV tautan
        </button>
      </div>

      {selectedGuests.length > 0 ? (
        <form
          action={bulkAction}
          className="bp-panel flex flex-wrap items-center gap-2 p-3"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          {selectedGuests.map((guest) => (
            <input key={guest.id} type="hidden" name="guest_ids" value={guest.id} />
          ))}
          <span className="text-sm font-medium">{selectedGuests.length} dipilih</span>
          <button
            type="submit"
            disabled={!canEdit || bulkPending}
            className="bp-button"
          >
            {bulkPending ? "Menandai..." : "Tandai terkirim"}
          </button>
          <button
            type="button"
            onClick={() => {
              void copyText(
                selectedGuests.map((guest) => guestLink(guest.slug)).join("\n"),
                "bulk",
              );
            }}
            className="bp-button bp-button--ghost"
          >
            {copiedId === "bulk" ? "Tersalin" : "Salin tautan"}
          </button>
          <button
            type="button"
            onClick={downloadLinks}
            className="bp-button bp-button--ghost"
          >
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="bp-button bp-button--ghost"
          >
            Batal
          </button>
        </form>
      ) : null}

      {editingGuest ? (
        <form
          key={`${editingGuest.id}-${updateVersion}`}
          action={updateAction}
          onSubmit={(event) => {
            setUpdateTargetId(editingGuest.id);
            setUpdateDraft(new FormData(event.currentTarget));
          }}
          className="bp-panel p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold tracking-tight">
              Ubah {guestDisplayName(editingGuest.title, editingGuest.name)}
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setUpdateDraft(null);
              }}
              className="min-h-11 text-sm font-medium text-[var(--bp-muted)] underline underline-offset-4"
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
              draft={updateDraft}
            />
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button
              type="submit"
              disabled={!canEdit || updatePending}
              className="bp-button"
            >
              {updatePending ? "Menyimpan..." : "Simpan perubahan"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setUpdateDraft(null);
              }}
              className="bp-button bp-button--ghost"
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
                  ? "bp-button"
                  : "bp-button bp-button--ghost"
              }
            >
              {filterOption.label}
            </Link>
          );
        })}
      </nav>

      {visibleGuests.length === 0 ? (
        <div className="bp-panel border-dashed p-6 text-sm text-[var(--bp-muted)]">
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
              className="bp-button bp-button--ghost mt-2"
            >
              Reset pencarian
            </button>
          ) : null}
        </div>
      ) : (
        <div className="bp-panel hidden overflow-x-auto md:block">
          <table className="min-w-full text-sm">
            <thead className="bg-[var(--bp-paper)] text-left text-xs uppercase tracking-wide text-[var(--bp-muted)]">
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
            <tbody className="divide-y divide-[var(--bp-line)]">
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
                const message = whatsappMessage(guest, invitationLink);
                const whatsappHref = phone && !templatesUnavailable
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
                      <span className="block text-xs text-[var(--bp-muted)]">/{guest.slug}</span>
                    </td>
                    <td className="px-3 py-2">{titleLabel}</td>
                    <td className="px-3 py-2">{guest.phone ?? "Belum diisi"}</td>
                    <td className="px-3 py-2">{categoryLabel}</td>
                      <td className="px-3 py-2">{guest.seats}</td>
                      <td className="px-3 py-2">
                        {eventLabels.length > 0 ? (
                          <span className="text-xs text-[var(--bp-ink)]">
                            {eventLabels.join("; ")}
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--bp-muted)]">Semua acara</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className="rounded-full bg-[var(--bp-stub)] px-2 py-0.5 text-xs text-[var(--bp-ink)]">
                          {guest.first_opened_at
                            ? DELIVERY_LABELS.dibuka
                            : (DELIVERY_LABELS[guest.delivery] ?? guest.delivery)}
                        </span>
                        {guest.sent_at ? (
                          <span className="mt-1 block text-xs text-[var(--bp-muted)]">
                            {formatShortDate(guest.sent_at)}
                          </span>
                        ) : null}
                        {guest.hasRsvp ? (
                          <span className="mt-1 block text-xs text-[var(--bp-teal)]">Sudah RSVP</span>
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
                                className="bp-button bp-button--ghost w-full"
                              >
                                WhatsApp
                              </a>
                            ) : (
                              <span className="block rounded-lg border border-[var(--bp-line)] px-2 py-1 text-center text-xs text-[var(--bp-muted)]">
                                {templatesUnavailable ? "Template belum dimuat" : hasPhone ? "Nomor tidak valid" : "Belum ada nomor"}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void copyText(invitationLink, guest.id)}
                            className="bp-button bp-button--ghost"
                          >
                            {copiedId === guest.id ? "Tersalin" : "Salin"}
                          </button>
                          <form action={markAction}>
                            <input type="hidden" name="invitationId" value={invitationId} />
                            <input type="hidden" name="guest_id" value={guest.id} />
                            <button
                              type="submit"
                              disabled={!canEdit || markPending}
                              title="Tandai sudah dikirim"
                              className="bp-button bp-button--ghost w-full"
                            >
                              Tandai
                            </button>
                          </form>
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => {
                              setNotice(null);
                              setUpdateTargetId(null);
                              setUpdateDraft(null);
                              setUpdateVersion(0);
                              setEditingId(editingId === guest.id ? null : guest.id);
                            }}
                            className="bp-button bp-button--ghost"
                          >
                            Ubah
                          </button>
                          <form action={deleteAction}>
                            <input type="hidden" name="invitationId" value={invitationId} />
                            <input type="hidden" name="guest_id" value={guest.id} />
                            <ConfirmSubmit
                              title="Hapus tamu?"
                              message="Tamu tidak bisa membuka undangan lagi. Data RSVP dan ucapan tetap tersimpan."
                              disabled={!canEdit || deletePending}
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
            const message = whatsappMessage(guest, invitationLink);
            const whatsappHref = phone && !templatesUnavailable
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
                className="bp-panel p-4"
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
                    <p className="break-words font-medium">{display}</p>
                    <p className="break-all text-xs text-[var(--bp-muted)]">/{guest.slug}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--bp-stub)] px-2 py-0.5 text-xs text-[var(--bp-ink)]">
                    {guest.first_opened_at
                      ? DELIVERY_LABELS.dibuka
                      : (DELIVERY_LABELS[guest.delivery] ?? guest.delivery)}
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                  <div>
                    <dt className="text-[var(--bp-muted)]">Telepon</dt>
                    <dd className="text-[var(--bp-ink)]">
                      {guest.phone ?? "Belum diisi"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--bp-muted)]">Kategori</dt>
                    <dd className="text-[var(--bp-ink)]">{categoryLabel}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--bp-muted)]">Kursi</dt>
                    <dd className="text-[var(--bp-ink)]">{guest.seats}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--bp-muted)]">Acara</dt>
                    <dd className="text-[var(--bp-ink)]">
                      {eventLabels.length > 0 ? eventLabels.join("; ") : "Semua acara"}
                    </dd>
                  </div>
                </dl>

                {guest.hasRsvp ? (
                  <p className="mt-2 text-xs font-medium text-[var(--bp-teal)]">Sudah RSVP</p>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  {whatsappHref ? (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noreferrer"
                      className="bp-button bp-button--ghost"
                    >
                      WhatsApp
                    </a>
                  ) : (
                    <span className="inline-flex min-h-11 items-center rounded-lg border border-[var(--bp-line)] px-3 text-xs text-[var(--bp-muted)]">
                      {templatesUnavailable ? "Template belum dimuat" : hasPhone ? "Nomor tidak valid" : "Belum ada nomor"}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void copyText(invitationLink, guest.id)}
                    className="bp-button bp-button--ghost"
                  >
                    {copiedId === guest.id ? "Tersalin" : "Salin tautan"}
                  </button>
                </div>

                <details className="mt-2">
                  <summary className="flex min-h-11 cursor-pointer items-center text-xs font-medium text-[var(--bp-muted)]">
                    Aksi lain
                  </summary>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => {
                        setNotice(null);
                        setUpdateTargetId(null);
                        setUpdateDraft(null);
                        setUpdateVersion(0);
                        setEditingId(guest.id);
                      }}
                      className="bp-button bp-button--ghost"
                    >
                      Ubah
                    </button>
                    <form action={markAction}>
                      <input type="hidden" name="invitationId" value={invitationId} />
                      <input type="hidden" name="guest_id" value={guest.id} />
                      <button
                        type="submit"
                        disabled={!canEdit || markPending}
                        className="bp-button bp-button--ghost"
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
                        disabled={!canEdit || deletePending}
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