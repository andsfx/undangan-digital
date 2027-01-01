"use client";

import { useEffect, useId, useRef, useState, type SyntheticEvent } from "react";
import { formatEventTime, formatShortDate } from "@/lib/invitation/format";
import type { EventData, RsvpAnswer } from "@/lib/invitation/types";
import { refreshBoardingTriggers } from "./boarding-motion";

type Attendance = "hadir" | "tidak_hadir";

const ATTENDANCE_OPTIONS: { value: Attendance; label: string }[] = [
  { value: "hadir", label: "Hadir" },
  { value: "tidak_hadir", label: "Tidak hadir" },
];

const ATTENDANCE_LABEL: Record<RsvpAnswer["attendance"], string> = {
  hadir: "Hadir",
  tidak_hadir: "Tidak hadir",
  ragu: "Ragu",
};

interface RsvpFormProps {
  invitation: string;
  guest: string;
  events: EventData[];
  seats: number;
  initialResponses: RsvpAnswer[];
  closed: boolean;
  preview: boolean;
  allowGuestMessage: boolean;
  onSaved: (answers: RsvpAnswer[]) => void;
}

interface Answer {
  attendance: Attendance | "";
  pax: number;
}

function readErrorCode(body: unknown): string | null {
  if (body && typeof body === "object" && "code" in body && typeof body.code === "string") {
    return body.code;
  }
  return null;
}

function errorMessageFor(code: string | null): string {
  if (code === "deadline") return "Konfirmasi kehadiran sudah ditutup. Hubungi mempelai jika perlu mengubah jawaban.";
  if (code === "rate_limited") return "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.";
  if (code === "seats") return "Jumlah orang melebihi kuota undangan. Periksa kembali.";
  if (code === "server") return "Jawaban belum tersimpan. Coba kirim lagi nanti.";
  if (code === "event") return "Acara ini tidak tersedia untuk tautan Anda. Muat ulang halaman.";
  if (code === "invalid") return "Periksa kembali pilihan kehadiran dan jumlah orang.";
  if (code === "closed") return "Ucapan di halaman undangan sedang ditutup.";
  if (code === "url") return "Pesan tidak boleh berisi tautan bila ditampilkan sebagai ucapan.";
  if (code === "not_found") return "Undangan atau tamu tidak ditemukan. Periksa tautan Anda.";
  return "Jawaban belum terkirim. Periksa koneksi lalu coba lagi.";
}

export function RsvpForm(props: RsvpFormProps) {
  const { events, initialResponses, closed, preview, onSaved } = props;
  const [editing, setEditing] = useState(false);
  const savedRef = useRef<HTMLDivElement>(null);
  const focusSummary = useRef(false);
  const answered = initialResponses.length > 0;
  const showingForm = !closed && (!answered || editing || preview);

  useEffect(() => {
    refreshBoardingTriggers();
    if (!showingForm && focusSummary.current) {
      focusSummary.current = false;
      savedRef.current?.focus({ preventScroll: true });
    }
  }, [showingForm, initialResponses]);

  if (showingForm) {
    return (
      <RsvpFields
        {...props}
        focusOnMount={editing}
        onSaved={(answers) => {
          focusSummary.current = true;
          onSaved(answers);
          setEditing(false);
        }}
        onCancel={() => {
          focusSummary.current = true;
          setEditing(false);
        }}
      />
    );
  }

  return (
    <div ref={savedRef} className="inv-rsvp__saved" role="group" tabIndex={-1} aria-label="Ringkasan jawaban kehadiran">
      {answered ? (
        <p className="inv-form__success" role="status">Jawaban Anda tersimpan.</p>
      ) : null}
      <ul className="inv-rsvp__summary">
        {events.map((event) => {
          const answer = initialResponses.find((item) => item.eventId === event.id);
          return (
            <li key={event.id}>
              <span className="inv-rsvp__summary-event">{event.title}</span>
              <span className="inv-rsvp__summary-value">
                {answer ? ATTENDANCE_LABEL[answer.attendance] : "Belum ada jawaban"}
                {answer && answer.attendance !== "tidak_hadir" && answer.paxCount > 0
                  ? ` · ${answer.paxCount} orang`
                  : ""}
              </span>
            </li>
          );
        })}
      </ul>
      {!closed && !preview ? (
        <button type="button" className="inv-button inv-button--ghost" onClick={() => setEditing(true)}>
          Ubah jawaban
        </button>
      ) : null}
    </div>
  );
}

function RsvpFields({
  invitation,
  guest,
  events,
  seats,
  initialResponses,
  preview,
  allowGuestMessage,
  onSaved,
  onCancel,
  focusOnMount,
}: RsvpFormProps & { onCancel: () => void; focusOnMount: boolean }) {
  const id = useId();
  const seatCap = Math.min(Math.max(seats, 1), 20);
  const eventsRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const requestInFlight = useRef(false);
  const focusError = useRef(false);

  useEffect(() => {
    if (focusOnMount) {
      const firstChoice = eventsRef.current?.querySelector<HTMLInputElement>("input[type=radio]:checked")
        ?? eventsRef.current?.querySelector<HTMLInputElement>("input[type=radio]");
      firstChoice?.focus({ preventScroll: true });
    }
  }, [focusOnMount]);

  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    Object.fromEntries(
      events.map((event) => {
        const saved = initialResponses.find((answer) => answer.eventId === event.id);
        return [
          event.id,
          {
            attendance: saved?.attendance === "hadir" || saved?.attendance === "tidak_hadir"
              ? saved.attendance
              : "",
            pax: saved?.paxCount && saved.paxCount > 0 ? Math.min(saved.paxCount, seatCap) : 1,
          },
        ];
      }),
    ),
  );
  const [message, setMessage] = useState(
    initialResponses.find((answer) => answer.message)?.message ?? "",
  );
  // Sesuai PRD, berbagi pesan sebagai ucapan aktif secara default.
  const [shareAsWish, setShareAsWish] = useState(allowGuestMessage);
  const singleSeat = seatCap === 1;
  const saved = initialResponses.length > 0;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const paxKey = events
    .map((event) => {
      const a = answers[event.id]?.attendance;
      return `${event.id}:${a === "hadir" ? "1" : "0"}`;
    })
    .join("|");

  useEffect(() => {
    refreshBoardingTriggers();
  }, [paxKey]);

  useEffect(() => {
    if (!submitting && error && focusError.current) {
      focusError.current = false;
      errorRef.current?.focus({ preventScroll: true });
    }
  }, [submitting, error]);

  function changeAttendance(eventId: string, next: Attendance) {
    setAnswers((current) => ({
      ...current,
      [eventId]: {
        attendance: next,
        pax: next === "tidak_hadir" ? 0 : Math.max(current[eventId]?.pax ?? 1, 1),
      },
    }));
    setError(null);
  }

  function stepPax(eventId: string, direction: -1 | 1) {
    setError(null);
    setAnswers((current) => {
      const previous = current[eventId]?.pax ?? 1;
      const next = Math.min(Math.max(previous + direction, 1), seatCap);
      return {
        ...current,
        [eventId]: { ...current[eventId], pax: next },
      };
    });
  }

  async function onSubmit(formEvent: SyntheticEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (preview || requestInFlight.current) return;

    const responses: { eventId: string; attendance: Attendance; paxCount: number }[] = [];
    for (const event of events) {
      const answer = answers[event.id];
      const attendance = answer?.attendance;
      if (attendance !== "hadir" && attendance !== "tidak_hadir") {
        setError("Pilih kehadiran untuk setiap acara sebelum mengirim.");
        const firstMissing = Array.from(formEvent.currentTarget.querySelectorAll<HTMLInputElement>("input[type=radio]"))
          .find((input) => input.value === "hadir" && !input.closest("fieldset")?.querySelector("input:checked"));
        firstMissing?.focus();
        return;
      }
      const pax = singleSeat ? 1 : answer.pax;
      responses.push({
        eventId: event.id,
        attendance,
        paxCount: attendance === "tidak_hadir" ? 0 : Math.min(pax, seatCap),
      });
    }

    requestInFlight.current = true;
    setSubmitting(true);
    setError(null);

    const trimmedMessage = message.trim();
    const shouldShareWish =
      allowGuestMessage && shareAsWish && trimmedMessage.length > 0;

    try {
      const response = await fetch("/api/rsvp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          invitation,
          guest,
          responses,
          ...(trimmedMessage.length > 0 ? { message: trimmedMessage } : {}),
          ...(shouldShareWish ? { shareAsWish: true } : {}),
        }),
      });
      const body: unknown = await response.json().catch(() => null);

      if (response.ok && body && typeof body === "object" && "ok" in body && body.ok === true) {
        onSaved(
          responses.map((answer, index) => ({
            ...answer,
            message: index === 0 && trimmedMessage.length > 0 ? trimmedMessage : null,
          })),
        );
      } else {
        setError(errorMessageFor(readErrorCode(body)));
      }
    } catch {
      setError("Jawaban belum terkirim. Periksa koneksi lalu coba lagi.");
    } finally {
      requestInFlight.current = false;
      focusError.current = true;
      setSubmitting(false);
    }
  }

  const fields = (
    <>
      <div ref={eventsRef} className="inv-rsvp__events">
        {events.map((event) => {
          const answer = answers[event.id] ?? { attendance: "", pax: 1 };
          const groupName = `attendance-${id}-${event.id}`;
          return (
            <fieldset className="inv-rsvp__event" key={event.id} disabled={preview || submitting}>
              <legend className="inv-rsvp__event-title">{event.title}</legend>
              <p className="inv-rsvp__event-meta">
                {formatShortDate(event.startsAt)} · {formatEventTime(event.startsAt)}
                {event.venueName ? ` · ${event.venueName}` : ""}
              </p>

              <div className="inv-choice-group">
                {ATTENDANCE_OPTIONS.map((option) => (
                  <label className="inv-choice" key={option.value}>
                    <input
                      type="radio"
                      name={groupName}
                      value={option.value}
                      checked={answer.attendance === option.value}
                      required
                      aria-invalid={error && !answer.attendance ? true : undefined}
                      aria-describedby={error && !answer.attendance ? `${id}-error` : undefined}
                      onChange={() => changeAttendance(event.id, option.value)}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>

              {answer.attendance === "hadir" ? (
                singleSeat ? (
                  <p className="inv-field__hint" data-pax-event={event.id}>
                    Kuota undangan: 1 orang.
                  </p>
                ) : (
                  <div className="inv-field inv-rsvp__pax" data-pax-event={event.id}>
                    <span className="inv-field__label" id={`${id}-${event.id}-pax`}>
                      Jumlah orang
                    </span>
                    <div
                      className="inv-stepper"
                      role="group"
                      aria-labelledby={`${id}-${event.id}-pax`}
                    >
                      <button
                        type="button"
                        className="inv-stepper__button"
                        onClick={() => stepPax(event.id, -1)}
                        disabled={answer.pax <= 1}
                        aria-label="Kurangi jumlah orang"
                      >
                        −
                      </button>
                      <output
                        className="inv-stepper__value"
                        aria-live="polite"
                        aria-label={`Jumlah orang: ${answer.pax}`}
                      >
                        {answer.pax}
                      </output>
                      <button
                        type="button"
                        className="inv-stepper__button"
                        onClick={() => stepPax(event.id, 1)}
                        disabled={answer.pax >= seatCap}
                        aria-label="Tambah jumlah orang"
                      >
                        +
                      </button>
                    </div>
                    <span className="inv-field__hint">
                      Kuota undangan: {seatCap} orang, termasuk Anda.
                    </span>
                  </div>
                )
              ) : null}
            </fieldset>
          );
        })}
      </div>

      <label className="inv-field" htmlFor={`${id}-message`}>
        <span className="inv-field__label">Pesan untuk mempelai (opsional)</span>
        <textarea
          id={`${id}-message`}
          className="inv-textarea"
          rows={3}
          maxLength={500}
          value={message}
          readOnly={preview || submitting}
          aria-describedby={`${id}-message-hint`}
          onChange={(changeEvent) => {
            setMessage(changeEvent.target.value);
            setError(null);
          }}
        />
        <span id={`${id}-message-hint`} className="inv-field__hint">Maksimal 500 karakter.</span>
        <span className="inv-form__counter" aria-hidden="true">{message.length}/500</span>
      </label>

      {allowGuestMessage ? (
        <label className="inv-check" htmlFor={`${id}-share-wish`}>
          <input
            id={`${id}-share-wish`}
            type="checkbox"
            checked={shareAsWish}
            disabled={preview || submitting}
            onChange={(changeEvent) => {
              setShareAsWish(changeEvent.target.checked);
              setError(null);
            }}
          />
          <span>Tampilkan juga pesan ini sebagai ucapan setelah mempelai menyetujuinya</span>
        </label>
      ) : null}
    </>
  );

  if (preview) return <div className="inv-rsvp-form">{fields}</div>;

  return (
    <form className="inv-rsvp-form" aria-label="Konfirmasi kehadiran" aria-busy={submitting} onSubmit={onSubmit} noValidate>
      {fields}
      {error ? (
        <p ref={errorRef} className="inv-form__error" id={`${id}-error`} role="alert" tabIndex={-1}>
          {error}
        </p>
      ) : null}

      <div className="inv-form__actions">
        <button className="inv-button inv-button--submit" type="submit" disabled={submitting}>
          {submitting ? "Mengirim…" : saved ? "Simpan perubahan" : "Kirim jawaban"}
        </button>
        {saved ? (
          <button
            type="button"
            className="inv-button inv-button--ghost"
            disabled={submitting}
            onClick={onCancel}
          >
            Batal
          </button>
        ) : null}
      </div>
    </form>
  );
}
