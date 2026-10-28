"use client";

import { useId, useState, type SyntheticEvent } from "react";
import { formatEventTime, formatShortDate } from "@/lib/invitation/format";
import type { EventData } from "@/lib/invitation/types";

type Attendance = "hadir" | "tidak_hadir" | "ragu";

const ATTENDANCE_OPTIONS: { value: Attendance; label: string }[] = [
  { value: "hadir", label: "Hadir" },
  { value: "tidak_hadir", label: "Tidak hadir" },
  { value: "ragu", label: "Ragu" },
];

interface RsvpFormProps {
  invitation: string;
  guest: string;
  event: EventData;
  seats: number;
}

function readErrorCode(body: unknown): string | null {
  if (body && typeof body === "object" && "code" in body && typeof body.code === "string") {
    return body.code;
  }
  return null;
}

function errorMessageFor(code: string | null): string {
  if (code === "deadline") return "RSVP sudah ditutup.";
  if (code === "rate_limited") return "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.";
  if (code === "event" || code === "not_found" || code === "invalid") {
    return "Jawaban tidak dapat dikirim. Muat ulang halaman lalu coba lagi.";
  }
  return "Jawaban belum terkirim. Periksa koneksi lalu coba lagi.";
}

export function RsvpForm({ invitation, guest, event, seats }: RsvpFormProps) {
  const id = useId();
  const defaultPax = Math.min(Math.max(seats, 1), 20);

  const [attendance, setAttendance] = useState<Attendance>("hadir");
  const [pax, setPax] = useState(defaultPax);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function changeAttendance(next: Attendance) {
    setAttendance(next);
    setError(null);
    if (next !== "tidak_hadir" && pax < 1) setPax(defaultPax);
  }

  async function onSubmit(formEvent: SyntheticEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError(null);

    const trimmedMessage = message.trim();
    const payload = {
      invitation,
      guest,
      eventId: event.id,
      attendance,
      paxCount: attendance === "tidak_hadir" ? 0 : pax,
      ...(trimmedMessage.length > 0 ? { message: trimmedMessage } : {}),
    };

    try {
      const response = await fetch("/api/rsvp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body: unknown = await response.json().catch(() => null);

      if (response.ok) {
        setSuccess(true);
      } else {
        setError(errorMessageFor(readErrorCode(body)));
      }
    } catch {
      setError("Jawaban belum terkirim. Periksa koneksi lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="inv-rsvp-form" onSubmit={onSubmit}>
      <h4 className="inv-rsvp-form__title">{event.title}</h4>
      <p className="inv-rsvp-form__meta">
        {formatShortDate(event.startsAt)} · {formatEventTime(event.startsAt)}
        {event.venueName ? ` · ${event.venueName}` : ""}
      </p>

      {success ? (
        <p className="inv-form__success" role="status">
          Terima kasih, jawaban tersimpan.
        </p>
      ) : (
        <>
          <fieldset className="inv-field">
            <legend className="inv-field__label">Kehadiran</legend>
            <div className="inv-choice-group">
              {ATTENDANCE_OPTIONS.map((option) => (
                <label className="inv-choice" key={option.value}>
                  <input
                    type="radio"
                    name={`attendance-${id}`}
                    value={option.value}
                    checked={attendance === option.value}
                    onChange={() => changeAttendance(option.value)}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="inv-field" htmlFor={`${id}-pax`}>
            <span className="inv-field__label">Jumlah orang</span>
            <input
              id={`${id}-pax`}
              className="inv-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={20}
              value={attendance === "tidak_hadir" ? 0 : pax}
              disabled={attendance === "tidak_hadir"}
              onChange={(changeEvent) => {
                const next = Number(changeEvent.target.value);
                setPax(Number.isFinite(next) ? Math.min(Math.max(Math.trunc(next), 0), 20) : 0);
              }}
            />
            <span className="inv-field__hint">Maksimal 20 orang, termasuk Anda.</span>
          </label>

          <label className="inv-field" htmlFor={`${id}-message`}>
            <span className="inv-field__label">Pesan (opsional)</span>
            <textarea
              id={`${id}-message`}
              className="inv-textarea"
              rows={3}
              maxLength={500}
              value={message}
              onChange={(changeEvent) => setMessage(changeEvent.target.value)}
            />
            <span className="inv-form__counter">{message.length}/500</span>
          </label>

          {error ? (
            <p className="inv-form__error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="inv-form__actions">
            <button className="inv-button" type="submit" disabled={submitting}>
              {submitting ? "Mengirim…" : "Kirim jawaban"}
            </button>
          </div>
        </>
      )}
    </form>
  );
}