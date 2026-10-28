"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteEvent, upsertEvent } from "@/lib/dashboard/actions";
import { toJakartaDateTimeLocal } from "@/lib/dashboard/datetime";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/dashboard/form-state";
import { eventKindLabel, formatEventDay, formatTimeRange } from "@/lib/invitation/format";
import { FieldError, FormAlert, INPUT_CLASS, TextAreaField, TextField } from "@/components/dashboard/form-ui";

export interface EventRecord {
  id: string;
  kind: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  venue_name: string | null;
  address: string | null;
  maps_url: string | null;
  maps_lat: number | string | null;
  maps_lng: number | string | null;
  sort_order: number;
  is_active: boolean;
}

export function EventsManager({
  invitationId,
  events,
}: {
  invitationId: string;
  events: EventRecord[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<EventRecord | "new" | null>(null);
  const [notice, setNotice] = useState<ActionState | null>(null);

  const [upsertState, upsertAction, upsertPending] = useActionState(
    upsertEvent,
    INITIAL_ACTION_STATE,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteEvent,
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

  const current = editing === "new" ? null : editing;
  const formKey = editing === "new" ? "new" : (current?.id ?? "closed");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Acara</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Waktu diisi dalam WIB (Asia/Jakarta), disimpan sebagai UTC.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setNotice(null);
            setEditing("new");
          }}
          className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700"
        >
          Tambah acara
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
          <input type="hidden" name="event_id" value={current?.id ?? ""} />

          <h2 className="text-lg font-semibold tracking-tight">
            {current ? "Ubah acara" : "Tambah acara"}
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="kind" className="block text-sm font-medium text-neutral-800">
                Jenis acara
              </label>
              <select
                id="kind"
                name="kind"
                defaultValue={current?.kind ?? "resepsi"}
                className={INPUT_CLASS}
                aria-invalid={upsertState.fieldErrors?.kind ? true : undefined}
                aria-describedby={upsertState.fieldErrors?.kind ? "kind-error" : undefined}
              >
                <option value="akad">Akad Nikah</option>
                <option value="resepsi">Resepsi</option>
                <option value="lainnya">Lainnya</option>
              </select>
              <FieldError id="kind" message={upsertState.fieldErrors?.kind} />
            </div>

            <TextField
              id="title"
              label="Judul acara"
              defaultValue={current?.title}
              error={upsertState.fieldErrors?.title}
              required
            />

            <TextField
              id="starts_at"
              label="Mulai (WIB)"
              type="datetime-local"
              defaultValue={current ? toJakartaDateTimeLocal(current.starts_at) : ""}
              error={upsertState.fieldErrors?.starts_at}
              required
            />

            <TextField
              id="ends_at"
              label="Selesai (WIB, opsional)"
              type="datetime-local"
              defaultValue={current?.ends_at ? toJakartaDateTimeLocal(current.ends_at) : ""}
              error={upsertState.fieldErrors?.ends_at}
            />

            <TextField
              id="venue_name"
              label="Nama tempat"
              defaultValue={current?.venue_name}
              error={upsertState.fieldErrors?.venue_name}
            />

            <TextField
              id="sort_order"
              label="Urutan tampil"
              type="number"
              step="1"
              defaultValue={String(current?.sort_order ?? 0)}
              error={upsertState.fieldErrors?.sort_order}
            />

            <div className="sm:col-span-2">
              <TextAreaField
                id="address"
                label="Alamat"
                defaultValue={current?.address}
                error={upsertState.fieldErrors?.address}
                rows={2}
              />
            </div>

            <div className="sm:col-span-2">
              <TextField
                id="maps_url"
                label="URL peta (opsional)"
                type="url"
                defaultValue={current?.maps_url}
                error={upsertState.fieldErrors?.maps_url}
                hint="Tautan Google Maps atau sejenisnya."
              />
            </div>

            <TextField
              id="maps_lat"
              label="Lintang (opsional)"
              type="number"
              step="0.000001"
              defaultValue={current?.maps_lat !== null && current?.maps_lat !== undefined ? String(current.maps_lat) : ""}
              error={upsertState.fieldErrors?.maps_lat}
            />

            <TextField
              id="maps_lng"
              label="Bujur (opsional)"
              type="number"
              step="0.000001"
              defaultValue={current?.maps_lng !== null && current?.maps_lng !== undefined ? String(current.maps_lng) : ""}
              error={upsertState.fieldErrors?.maps_lng}
            />
          </div>

          <label className="mt-4 flex items-center gap-2 text-sm text-neutral-800">
            <input
              type="checkbox"
              name="is_active"
              defaultChecked={current ? current.is_active : true}
              className="h-4 w-4 rounded border-neutral-300"
            />
            Tampilkan acara ini di halaman undangan
          </label>

          <div className="mt-5 flex items-center gap-3">
            <button
              type="submit"
              disabled={upsertPending}
              className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {upsertPending ? "Menyimpan…" : "Simpan acara"}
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

      {events.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-neutral-300 bg-white p-6 text-sm text-neutral-600">
          Belum ada acara. Tambahkan akad atau resepsi agar undangan bisa
          dipublikasikan.
        </p>
      ) : (
        <ul className="space-y-3">
          {events.map((event) => (
            <li
              key={event.id}
              className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-neutral-400">
                    {eventKindLabel(
                      event.kind === "akad" || event.kind === "lainnya" ? event.kind : "resepsi",
                    )}
                    {event.is_active ? "" : " · Nonaktif"}
                  </p>
                  <h2 className="mt-1 font-medium">{event.title}</h2>
                  <p className="mt-1 text-sm text-neutral-600">
                    {formatEventDay(event.starts_at)} ·{" "}
                    {formatTimeRange(event.starts_at, event.ends_at)}
                  </p>
                  {event.venue_name ? (
                    <p className="mt-1 text-sm text-neutral-600">{event.venue_name}</p>
                  ) : null}
                  {event.address ? (
                    <p className="text-sm text-neutral-500">{event.address}</p>
                  ) : null}
                  {event.maps_url ? (
                    <a
                      href={event.maps_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block text-sm underline underline-offset-4"
                    >
                      Buka peta
                    </a>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(null);
                      setEditing(event);
                    }}
                    className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
                  >
                    Ubah
                  </button>
                  <form
                    action={deleteAction}
                    onSubmit={(submitEvent) => {
                      const confirmed = window.confirm(
                        "Hapus acara ini? RSVP dan jadwal tamu (guest_events) untuk acara ini ikut terhapus.",
                      );
                      if (!confirmed) submitEvent.preventDefault();
                    }}
                  >
                    <input type="hidden" name="invitationId" value={invitationId} />
                    <input type="hidden" name="event_id" value={event.id} />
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
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}