"use client";

import { useEffect, useId, useRef, useState, type SyntheticEvent } from "react";

interface WishesFormProps {
  invitation: string;
  preview: boolean;
  /** Slug tamu; bila diisi, nama diambil dari data tamu dan tidak bisa diubah. */
  guest?: string;
  guestName?: string;
}

function readErrorCode(body: unknown): string | null {
  if (body && typeof body === "object" && "code" in body && typeof body.code === "string") {
    return body.code;
  }
  return null;
}

function errorMessageFor(code: string | null): string {
  if (code === "closed") return "Formulir ucapan sudah ditutup.";
  if (code === "url") return "Ucapan tidak boleh memuat tautan.";
  if (code === "rate_limited") return "Terlalu banyak ucapan dalam waktu singkat. Coba lagi nanti.";
  if (code === "not_found") return "Undangan tidak ditemukan.";
  if (code === "server") return "Ucapan belum tersimpan. Coba kirim lagi nanti.";
  if (code === "invalid") return "Periksa kembali nama dan ucapan Anda.";
  return "Ucapan belum terkirim. Periksa koneksi lalu coba lagi.";
}

export function WishesForm({ invitation, guest, guestName, preview }: WishesFormProps) {
  const id = useId();
  const isGuest = Boolean(guest);
  const formRef = useRef<HTMLFormElement>(null);
  const feedbackRef = useRef<HTMLParagraphElement>(null);
  const requestInFlight = useRef(false);
  const focusFeedback = useRef(false);

  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidFields, setInvalidFields] = useState({ name: false, message: false });

  useEffect(() => {
    if (submitting || !focusFeedback.current) return;
    focusFeedback.current = false;
    feedbackRef.current?.focus({ preventScroll: true });
  }, [submitting, success, error]);

  function clearFeedback(field: "name" | "message") {
    setError(null);
    setSuccess(false);
    setInvalidFields((current) => ({ ...current, [field]: false }));
  }

  async function onSubmit(formEvent: SyntheticEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (preview || requestInFlight.current) return;

    const trimmedMessage = message.trim();
    const trimmedName = name.trim();
    const invalid = { name: !isGuest && trimmedName.length === 0, message: trimmedMessage.length === 0 };
    setInvalidFields(invalid);
    if (invalid.name || invalid.message) {
      setSuccess(false);
      setError(invalid.name && invalid.message
        ? "Isi nama dan ucapan Anda terlebih dahulu."
        : invalid.name ? "Isi nama Anda terlebih dahulu." : "Tulis ucapan Anda terlebih dahulu.");
      formRef.current?.querySelector<HTMLElement>(invalid.name ? "input" : "textarea")?.focus();
      return;
    }

    requestInFlight.current = true;
    setSubmitting(true);
    setSuccess(false);
    setError(null);

    const payload = {
      invitation,
      message: trimmedMessage,
      ...(guest ? { guest } : { name: trimmedName }),
    };

    try {
      const response = await fetch("/api/wishes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body: unknown = await response.json().catch(() => null);

      if (response.ok && body && typeof body === "object" && "ok" in body && body.ok === true) {
        setSuccess(true);
        setMessage("");
      } else {
        setSuccess(false);
        const code = readErrorCode(body);
        setInvalidFields({ name: false, message: code === "url" });
        setError(errorMessageFor(code));
      }
    } catch {
      setSuccess(false);
      setError("Ucapan belum terkirim. Periksa koneksi lalu coba lagi.");
    } finally {
      requestInFlight.current = false;
      focusFeedback.current = true;
      setSubmitting(false);
    }
  }

  const fields = (
    <>
      <label className="inv-field" htmlFor={`${id}-name`}>
        <span className="inv-field__label">Nama</span>
        {isGuest ? (
          <input
            id={`${id}-name`}
            className="inv-input"
            type="text"
            value={guestName ?? "Tamu"}
            readOnly
            aria-describedby={`${id}-name-hint`}
          />
        ) : (
          <input
            id={`${id}-name`}
            className="inv-input"
            type="text"
            value={name}
            maxLength={80}
            readOnly={preview || submitting}
            required={!preview}
            autoComplete={preview ? "off" : "name"}
            aria-invalid={invalidFields.name || undefined}
            aria-describedby={invalidFields.name && error ? `${id}-feedback` : undefined}
            onChange={(changeEvent) => {
              setName(changeEvent.target.value);
              clearFeedback("name");
            }}
          />
        )}
        {isGuest ? <span id={`${id}-name-hint`} className="inv-field__hint">Nama mengikuti undangan Anda.</span> : null}
      </label>

      <label className="inv-field" htmlFor={`${id}-message`}>
        <span className="inv-field__label">Ucapan</span>
        <textarea
          id={`${id}-message`}
          className="inv-textarea"
          rows={4}
          maxLength={500}
          readOnly={preview || submitting}
          required={!preview}
          value={message}
          aria-invalid={invalidFields.message || undefined}
          aria-describedby={`${id}-message-hint${invalidFields.message && error ? ` ${id}-feedback` : ""}`}
          onChange={(changeEvent) => {
            setMessage(changeEvent.target.value);
            clearFeedback("message");
          }}
        />
        <span id={`${id}-message-hint`} className="inv-field__hint">Maksimal 500 karakter, tanpa tautan.</span>
        <span className="inv-form__counter" aria-hidden="true">{message.length}/500</span>
      </label>
    </>
  );

  if (preview) return <div className="inv-rsvp-form">{fields}</div>;

  return (
    <form ref={formRef} className="inv-rsvp-form" aria-label="Kirim ucapan" aria-busy={submitting} onSubmit={onSubmit} noValidate>
      {fields}
      {error ? (
        <p ref={feedbackRef} id={`${id}-feedback`} className="inv-form__error" role="alert" tabIndex={-1}>
          {error}
        </p>
      ) : null}

      {success ? (
        <p ref={feedbackRef} id={`${id}-feedback`} className="inv-form__success" role="status" tabIndex={-1}>
          Ucapan terkirim dan menunggu persetujuan mempelai.
        </p>
      ) : null}

      <div className="inv-form__actions">
        <button className="inv-button inv-button--submit" type="submit" disabled={submitting}>
          {submitting ? "Mengirim…" : "Kirim ucapan"}
        </button>
      </div>
    </form>
  );
}
