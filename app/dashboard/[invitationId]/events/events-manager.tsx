"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteEvent, upsertEvent } from "@/lib/dashboard/actions/events";
import { toJakartaDateTimeLocal } from "@/lib/dashboard/datetime";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/dashboard/form-state";
import { notifyPreviewRefresh } from "@/lib/dashboard/preview-sync";
import { formatEventDay, formatTimeRange } from "@/lib/invitation/format";
import { resolveEventLocation } from "@/lib/invitation/maps";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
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
  canEdit,
}: {
  invitationId: string;
  events: EventRecord[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<EventRecord | "new" | null>(null);
  const [notice, setNotice] = useState<ActionState | null>(null);
  const [draft, setDraft] = useState<FormData | null>(null);
  const [restoreVersion, setRestoreVersion] = useState(0);
  const [mapDraft, setMapDraft] = useState({ url: "", lat: "", lng: "" });
  const formRef = useRef<HTMLFormElement>(null);
  const pendingFocusRef = useRef(false);

  // Pindahkan konteks ke form baru tanpa animasi agar alur keyboard dan
  // penyuntingan berulang tetap langsung.
  useEffect(() => {
    if (editing === null || !pendingFocusRef.current) return;
    pendingFocusRef.current = false;
    formRef.current?.querySelector<HTMLSelectElement>("[name='kind']")?.focus({ preventScroll: true });
    formRef.current?.scrollIntoView({ behavior: "instant", block: "nearest" });
  }, [editing, restoreVersion]);

  const [upsertState, upsertAction, upsertPending] = useActionState(
    upsertEvent,
    INITIAL_ACTION_STATE,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteEvent,
    INITIAL_ACTION_STATE,
  );

  useEffect(() => {
    if (!upsertState.message && !upsertState.ok && !Object.keys(upsertState.fieldErrors ?? {}).length) return;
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
    if (!deleteState.message && !deleteState.ok && !Object.keys(deleteState.fieldErrors ?? {}).length) return;
    setNotice(deleteState);
    if (deleteState.ok) {
      router.refresh();
      notifyPreviewRefresh();
    }
  }, [deleteState, router]);

  const current = editing === "new" ? null : editing;
  const formKey = `${editing === "new" ? "new" : (current?.id ?? "closed")}-${restoreVersion}`;
  const busy = upsertPending || deletePending;
  const formNotice = notice && notice === upsertState && !notice.ok ? notice : null;
  const errors = formNotice?.fieldErrors ?? {};
  const hasMapsUrl = Boolean(mapDraft.url.trim());
  const urlCoordinates = resolveEventLocation({ mapsUrl: mapDraft.url }).coordinates;

  function draftValue(name: string, fallback: string): string {
    if (!draft) return fallback;
    const value = draft.get(name);
    return typeof value === "string" ? value : fallback;
  }

  function openEditor(event: EventRecord | "new") {
    setNotice(null);
    setDraft(null);
    setRestoreVersion((version) => version + 1);
    setMapDraft(event === "new" ? { url: "", lat: "", lng: "" } : {
      url: event.maps_url ?? "",
      lat: event.maps_lat === null ? "" : String(event.maps_lat),
      lng: event.maps_lng === null ? "" : String(event.maps_lng),
    });
    pendingFocusRef.current = true;
    setEditing(event);
  }

  return (
    <div className="space-y-6">
      <header className="bp-sec-head">
        <div className="min-w-0">
          <p className="bp-label">Manifest acara</p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-[-0.015em]">
            Acara
          </h1>
          <p className="mt-1 text-sm text-[var(--bp-muted)]">
            Waktu diisi dalam WIB (Asia/Jakarta), disimpan sebagai UTC.
          </p>
        </div>
        <button
          type="button"
          disabled={!canEdit || busy}
          onClick={() => openEditor("new")}
          className="bp-button"
        >
          Tambah acara
        </button>
      </header>

      {!canEdit ? (
        <p role="status" className="text-sm text-[var(--bp-muted)]">
          Akses Anda hanya lihat. Pemilik atau editor dapat mengubah acara.
        </p>
      ) : null}

      {notice && !formNotice ? <FormAlert state={notice} /> : null}

      {canEdit && editing !== null ? (
        <form
          ref={formRef}
          key={formKey}
          action={upsertAction}
          onSubmit={(event) => {
            setDraft(new FormData(event.currentTarget));
            setNotice(null);
          }}
          aria-busy={busy}
          className="bp-panel scroll-mt-6 p-6"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <input type="hidden" name="event_id" value={current?.id ?? ""} />

          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            {current ? "Ubah acara" : "Tambah acara"}
          </h2>
          {formNotice ? <div className="mt-4"><FormAlert state={formNotice} /></div> : null}

          <fieldset disabled={busy} className="min-w-0">
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="kind" className="bp-label block">
                Jenis acara
              </label>
              <select
                id="kind"
                name="kind"
                defaultValue={draftValue("kind", current?.kind ?? "resepsi")}
                className={`${INPUT_CLASS} mt-1`}
                aria-invalid={errors.kind ? true : undefined}
                aria-describedby={errors.kind ? "kind-error" : undefined}
              >
                <option value="akad">Akad Nikah</option>
                <option value="resepsi">Resepsi</option>
                <option value="lainnya">Lainnya</option>
              </select>
              <FieldError id="kind" message={errors.kind} />
            </div>

            <TextField
              id="title"
              label="Judul acara"
              defaultValue={draftValue("title", current?.title ?? "")}
              error={errors.title}
              required
            />

            <TextField
              id="starts_at"
              label="Mulai (WIB)"
              type="datetime-local"
              defaultValue={draftValue(
                "starts_at",
                current ? toJakartaDateTimeLocal(current.starts_at) : "",
              )}
              error={errors.starts_at}
              required
            />

            <TextField
              id="ends_at"
              label="Selesai (WIB, opsional)"
              type="datetime-local"
              defaultValue={draftValue(
                "ends_at",
                current?.ends_at ? toJakartaDateTimeLocal(current.ends_at) : "",
              )}
              error={errors.ends_at}
            />

            <TextField
              id="venue_name"
              label="Nama tempat"
              defaultValue={draftValue("venue_name", current?.venue_name ?? "")}
              error={errors.venue_name}
            />

            <div className="sm:col-span-2">
              <TextAreaField
                id="address"
                label="Alamat"
                defaultValue={draftValue("address", current?.address ?? "")}
                error={errors.address}
                rows={2}
              />
            </div>

            <div className="sm:col-span-2">
              <TextField
                id="maps_url"
                label="URL Google Maps (opsional)"
                type="url"
                value={mapDraft.url}
                onChange={(event) => setMapDraft((value) => ({ ...value, url: event.target.value }))}
                maxLength={4096}
                error={errors.maps_url}
                hint="Tautan ini menjadi acuan lokasi dan koordinat. Tautan pendek Google Maps diproses saat disimpan. Kosongkan untuk mengisi koordinat secara manual."
              />
            </div>

          </div>

          <details
            className="mt-4 rounded-xl border border-[var(--bp-line)] p-3"
            open={Boolean(
              errors.maps_lat || errors.maps_lng || errors.sort_order,
            )}
          >
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-[var(--bp-ink)]">
              Pengaturan lanjutan (koordinat peta &amp; urutan)
            </summary>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <TextField
                id="sort_order"
                label="Urutan tampil"
                type="number"
                step="1"
                defaultValue={draftValue("sort_order", String(current?.sort_order ?? 0))}
                error={errors.sort_order}
              />

              <TextField
                id="maps_lat"
                label="Lintang (opsional)"
                type="number"
                step="any"
                value={hasMapsUrl ? (urlCoordinates ? String(urlCoordinates.lat) : "") : mapDraft.lat}
                onChange={(event) => setMapDraft((value) => ({ ...value, lat: event.target.value }))}
                readOnly={hasMapsUrl}
                hint={hasMapsUrl ? "Mengikuti URL Google Maps. Jika belum terbaca, koordinat diperiksa saat disimpan." : undefined}
                error={errors.maps_lat}
              />

              <TextField
                id="maps_lng"
                label="Bujur (opsional)"
                type="number"
                step="any"
                value={hasMapsUrl ? (urlCoordinates ? String(urlCoordinates.lng) : "") : mapDraft.lng}
                onChange={(event) => setMapDraft((value) => ({ ...value, lng: event.target.value }))}
                readOnly={hasMapsUrl}
                error={errors.maps_lng}
              />
            </div>
          </details>

          <label className="mt-4 flex min-h-11 items-center gap-2 text-sm text-[var(--bp-ink)]">
            <input
              type="checkbox"
              name="is_active"
              defaultChecked={draft ? draft.has("is_active") : current ? current.is_active : true}
              className="h-4 w-4 rounded border-[var(--bp-line-strong)]"
            />
            Tampilkan acara ini di halaman undangan
          </label>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy || !canEdit} className="bp-button">
              {upsertPending ? "Menyimpan…" : "Simpan acara"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(null);
                setDraft(null);
                setNotice(null);
              }}
              className="bp-button bp-button--ghost"
            >
              Batal
            </button>
          </div>
          </fieldset>
        </form>
      ) : null}

      {events.length === 0 ? (
        <p className="bp-panel border-dashed p-6 text-sm text-[var(--bp-muted)]">
          Belum ada acara. Tambahkan akad atau resepsi agar undangan bisa dipublikasikan.
        </p>
      ) : (
        <ul className="space-y-3">
          {events.map((event) => {
            const location = resolveEventLocation({
              mapsUrl: event.maps_url,
              mapsLat: event.maps_lat === null ? null : Number(event.maps_lat),
              mapsLng: event.maps_lng === null ? null : Number(event.maps_lng),
              address: event.address,
              venueName: event.venue_name,
            });
            return (
              <li key={event.id} className="bp-panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    {event.is_active ? null : (
                      <span className="bp-badge">Nonaktif</span>
                    )}
                    <h2 className={`font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]${event.is_active ? "" : " mt-1"}`}>
                      {event.title}
                    </h2>
                    <p className="mt-1 text-sm text-[var(--bp-muted)]">
                      {formatEventDay(event.starts_at)} ·{" "}
                      {formatTimeRange(event.starts_at, event.ends_at)}
                    </p>
                    {event.venue_name ? (
                      <p className="mt-1 text-sm text-[var(--bp-muted)]">{event.venue_name}</p>
                    ) : null}
                    {event.address ? (
                      <p className="text-sm text-[var(--bp-muted)]">{event.address}</p>
                    ) : null}
                    {location.href ? (
                      <a
                        href={location.href}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex min-h-11 items-center text-sm underline underline-offset-4"
                      >
                        Buka peta
                      </a>
                    ) : null}
                  </div>
                  {canEdit ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openEditor(event)}
                        className="bp-button bp-button--ghost"
                      >
                        Ubah
                      </button>
                      <form action={deleteAction}>
                        <input type="hidden" name="invitationId" value={invitationId} />
                        <input type="hidden" name="event_id" value={event.id} />
                        <ConfirmSubmit
                          title="Hapus acara?"
                          message="RSVP dan jadwal tamu untuk acara ini ikut terhapus. Tindakan ini tidak bisa dibatalkan."
                          disabled={busy}
                          className="bp-button bp-button--danger"
                        >
                          Hapus
                        </ConfirmSubmit>
                      </form>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
