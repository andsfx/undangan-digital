"use client";

import { useId, useState, type SyntheticEvent } from "react";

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

  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(formEvent: SyntheticEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (preview || submitting) return;

    const trimmedMessage = message.trim();
    const trimmedName = name.trim();
    if (trimmedMessage.length === 0 || (!isGuest && trimmedName.length === 0)) {
      setSuccess(false);
      setError("Periksa kembali nama dan ucapan Anda.");
      return;
    }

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
        setError(errorMessageFor(readErrorCode(body)));
      }
    } catch {
      setSuccess(false);
      setError("Ucapan belum terkirim. Periksa koneksi lalu coba lagi.");
    } finally {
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
            onChange={(changeEvent) => setName(changeEvent.target.value)}
          />
        )}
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
          onChange={(changeEvent) => {
            setMessage(changeEvent.target.value);
            setSuccess(false);
          }}
        />
        <span className="inv-form__counter">{message.length}/500</span>
      </label>
    </>
  );

  if (preview) return <div className="inv-rsvp-form">{fields}</div>;

  return (
    <form className="inv-rsvp-form" aria-label="Kirim ucapan" onSubmit={onSubmit}>
      {fields}
      {error ? (
        <p className="inv-form__error" role="alert">
          {error}
        </p>
      ) : null}

      {success ? (
        <p className="inv-form__success" role="status">
          Ucapan terkirim dan menunggu persetujuan mempelai.
        </p>
      ) : null}

      <div className="inv-form__actions">
        <button className="inv-button" type="submit" disabled={submitting}>
          {submitting ? "Mengirim…" : "Kirim ucapan"}
        </button>
      </div>
    </form>
  );
}