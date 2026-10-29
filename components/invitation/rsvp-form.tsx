"use client";

import { useId, useState, type SyntheticEvent } from "react";
import { formatEventTime, formatShortDate } from "@/lib/invitation/format";
import type { EventData, RsvpAnswer } from "@/lib/invitation/types";

type Attendance = "hadir" | "tidak_hadir" | "ragu";

const ATTENDANCE_OPTIONS: { value: Attendance; label: string }[] = [
  { value: "hadir", label: "Hadir" },
  { value: "tidak_hadir", label: "Tidak hadir" },
  { value: "ragu", label: "Ragu" },
];

const ATTENDANCE_LABEL: Record<Attendance, string> = {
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
  closed?: boolean;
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
  if (code === "deadline") return "Batas RSVP sudah lewat. Hubungi mempelai bila perlu mengubah jawaban.";
  if (code === "rate_limited") return "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.";
  if (code === "seats") return "Jumlah orang melebihi kursi yang diundang. Periksa kembali.";
  if (code === "event") return "Acara ini tidak tersedia untuk tautan Anda. Muat ulang halaman.";
  if (code === "invalid") return "Periksa kembali pilihan kehadiran dan jumlah orang.";
  if (code === "not_found") return "Undangan atau tamu tidak ditemukan. Periksa tautan Anda.";
  return "Jawaban belum terkirim. Periksa koneksi lalu coba lagi.";
}

export function RsvpForm({
  invitation,
  guest,
  events,
  seats,
  initialResponses,
  closed = false,
}: RsvpFormProps) {
  const id = useId();
  const seatCap = Math.min(Math.max(seats, 1), 20);
  const savedByEvent = new Map(initialResponses.map((answer) => [answer.eventId, answer]));

  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    Object.fromEntries(
      events.map((event) => {
        const saved = savedByEvent.get(event.id);
        return [
          event.id,
          {
            attendance: saved?.attendance ?? "",
            pax: saved?.paxCount && saved.paxCount > 0 ? Math.min(saved.paxCount, seatCap) : 1,
          },
        ];
      }),
    ),
  );
  const [message, setMessage] = useState(
    initialResponses.find((answer) => answer.message)?.message ?? "",
  );
  const [saved, setSaved] = useState<RsvpAnswer[] | null>(
    initialResponses.length > 0 ? initialResponses : null,
  );
  const [editing, setEditing] = useState(initialResponses.length === 0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  function changePax(eventId: string, raw: string) {
    const next = Number(raw);
    const clamped = Number.isFinite(next)
      ? Math.min(Math.max(Math.trunc(next), 1), seatCap)
      : 1;
    setAnswers((current) => ({
      ...current,
      [eventId]: { ...current[eventId], pax: clamped },
    }));
  }

  async function onSubmit(formEvent: SyntheticEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (submitting) return;

    const missing = events.some((event) => !answers[event.id]?.attendance);
    if (missing) {
      setError("Pilih kehadiran untuk setiap acara sebelum mengirim.");
      return;
    }

    setSubmitting(true);
    setError(null);

    const responses = events.map((event) => {
      const answer = answers[event.id];
      const attendance = answer.attendance as Attendance;
      return {
        eventId: event.id,
        attendance,
        paxCount: attendance === "tidak_hadir" ? 0 : Math.min(answer.pax, seatCap),
      };
    });

    const trimmedMessage = message.trim();

    try {
      const response = await fetch("/api/rsvp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          invitation,
          guest,
          responses,
          ...(trimmedMessage.length > 0 ? { message: trimmedMessage } : {}),
        }),
      });
      const body: unknown = await response.json().catch(() => null);

      if (response.ok) {
        setSaved(
          responses.map((answer, index) => ({
            ...answer,
            message: index === 0 && trimmedMessage.length > 0 ? trimmedMessage : null,
          })),
        );
        setEditing(false);
      } else {
        setError(errorMessageFor(readErrorCode(body)));
      }
    } catch {
      setError("Jawaban belum terkirim. Periksa koneksi lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  const summary = saved
    ? saved
        .map((answer) => {
          const event = events.find((item) => item.id === answer.eventId);
          return event ? { event, answer } : null;
        })
        .filter((item): item is { event: EventData; answer: RsvpAnswer } => item !== null)
    : [];

  if (!editing && summary.length > 0) {
    return (
      <div className="inv-rsvp__saved">
        <p className="inv-form__success" role="status">
          Jawaban Anda tersimpan.
        </p>
        <ul className="inv-rsvp__summary">
          {summary.map(({ event, answer }) => (
            <li key={event.id}>
              <span className="inv-rsvp__summary-event">{event.title}</span>
              <span className="inv-rsvp__summary-value">
                {ATTENDANCE_LABEL[answer.attendance]}
                {answer.attendance === "hadir" ? ` · ${answer.paxCount} orang` : ""}
              </span>
            </li>
          ))}
        </ul>
        {closed ? null : (
          <button
            type="button"
            className="inv-button inv-button--ghost"
            onClick={() => {
              setError(null);
              setEditing(true);
            }}
          >
            Ubah jawaban
          </button>
        )}
      </div>
    );
  }

  return (
    <form className="inv-rsvp-form" onSubmit={onSubmit} noValidate>
      <div className="inv-rsvp__events">
        {events.map((event) => {
          const answer = answers[event.id] ?? { attendance: "", pax: 1 };
          const groupName = `attendance-${id}-${event.id}`;
          return (
            <fieldset className="inv-rsvp__event" key={event.id}>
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
                      onChange={() => changeAttendance(event.id, option.value)}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>

              {answer.attendance === "hadir" || answer.attendance === "ragu" ? (
                <label className="inv-field inv-rsvp__pax" htmlFor={`${id}-${event.id}-pax`}>
                  <span className="inv-field__label">Jumlah orang</span>
                  <input
                    id={`${id}-${event.id}-pax`}
                    className="inv-input"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={seatCap}
                    value={answer.pax}
                    onChange={(changeEvent) => changePax(event.id, changeEvent.target.value)}
                  />
                  <span className="inv-field__hint">
                    Kursi Anda: {seatCap} orang, termasuk Anda.
                  </span>
                </label>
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
          {submitting ? "Mengirim…" : saved ? "Simpan perubahan" : "Kirim jawaban"}
        </button>
        {saved ? (
          <button
            type="button"
            className="inv-button inv-button--ghost"
            onClick={() => setEditing(false)}
          >
            Batal
          </button>
        ) : null}
      </div>
    </form>
  );
}
