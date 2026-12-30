"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from "react";
import { FieldError } from "@/components/dashboard/form-ui";
import { formatFileSize } from "@/lib/dashboard/ui-utils";

interface PreviewItem {
  key: string;
  name: string;
  url: string;
}

/**
 * Pemilih berkas berbahasa Indonesia dengan zona klik + jatuhkan.
 *
 * Input aslinya `sr-only` agar teks native "Choose File / No file chosen"
 * tidak pernah muncul. Nilai tetap dibaca handler form lewat
 * `form.elements.namedItem(name)`, persis seperti input file biasa.
 *
 * `required` sengaja tidak dipasang sebagai atribut native: validasi bubble
 * browser berbahasa Inggris dan gagal pada kontrol tak terlihat. Handler form
 * sudah memvalidasi sendiri; di sini hanya `aria-required` untuk pembaca layar.
 */
export function FileDropzone({
  id,
  name,
  accept,
  multiple = false,
  required = false,
  disabled = false,
  label,
  hint,
  error,
  buttonLabel = "Pilih berkas",
  emptyLabel = "Klik untuk memilih atau tarik berkas ke sini",
  onFilesChange,
  resetKey,
}: {
  id: string;
  name: string;
  accept?: string;
  multiple?: boolean;
  required?: boolean;
  disabled?: boolean;
  label: string;
  hint?: ReactNode;
  error?: string;
  buttonLabel?: string;
  emptyLabel?: string;
  onFilesChange?: (files: File[]) => void;
  resetKey?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [previews, setPreviews] = useState<PreviewItem[]>([]);
  const lastResetRef = useRef(resetKey);

  useEffect(() => {
    if (resetKey === undefined || resetKey === lastResetRef.current) return;
    lastResetRef.current = resetKey;
    if (inputRef.current) inputRef.current.value = "";
    setFiles([]);
  }, [resetKey]);

  // Thumbnail hanya untuk gambar; object URL lama selalu dicabut di cleanup.
  useEffect(() => {
    const next = files
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, 4)
      .map((file, index) => ({
        key: `${file.name}-${file.size}-${index}`,
        name: file.name,
        url: URL.createObjectURL(file),
      }));
    setPreviews(next);
    return () => {
      for (const item of next) URL.revokeObjectURL(item.url);
    };
  }, [files]);

  function applyFiles(list: FileList | File[] | null) {
    const incoming = list ? Array.from(list) : [];
    const usable = incoming.filter((file) => file.size > 0);
    const next = multiple ? usable : usable.slice(0, 1);
    setFiles(next);
    onFilesChange?.(next);
  }

  function openPicker() {
    if (!disabled) inputRef.current?.click();
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    applyFiles(event.target.files);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;

    const dropped = event.dataTransfer?.files;
    if (!dropped || dropped.length === 0) return;

    const input = inputRef.current;
    if (input && typeof DataTransfer !== "undefined") {
      try {
        const transfer = new DataTransfer();
        const limit = multiple ? dropped.length : 1;
        for (let index = 0; index < limit; index += 1) {
          transfer.items.add(dropped[index]);
        }
        input.files = transfer.files;
        applyFiles(input.files);
        return;
      } catch {
        // Browser lama menolak penugasan DataTransfer; tampilkan saja berkasnya.
      }
    }
    applyFiles(dropped);
  }

  function clearFiles() {
    if (inputRef.current) inputRef.current.value = "";
    applyFiles(null);
  }

  const describedBy = [
    hint ? `${id}-hint` : null,
    error ? `${id}-error` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <span id={`${id}-label`} className="block text-sm font-medium text-[var(--bp-ink)]">
        {label}
      </span>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={[
          "mt-1 rounded-[12px] border border-dashed p-3 transition-colors duration-150 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--bp-deep)]",
          error
            ? "border-[var(--bp-danger)] bg-[var(--bp-danger-soft)]"
            : dragging
              ? "border-[var(--bp-gold-text)] bg-[var(--bp-gold-soft)]"
              : "border-[var(--bp-line-strong)] bg-[var(--bp-paper-bright)]",
          disabled ? "opacity-60" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={handleChange}
          aria-labelledby={`${id}-label`}
          aria-required={required ? true : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className="sr-only"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={disabled}
            onClick={(event) => {
              event.stopPropagation();
              openPicker();
            }}
            className="bp-button bp-button--ghost"
          >
            {buttonLabel}
          </button>
          <p className="min-w-0 flex-1 text-xs text-[var(--bp-muted)]">{emptyLabel}</p>
        </div>

        {previews.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {previews.map((preview) => (
              <li key={preview.key}>
                {/* eslint-disable-next-line @next/next/no-img-element -- object URL lokal, bukan aset situs */}
                <img
                  src={preview.url}
                  alt={`Pratinjau ${preview.name}`}
                  className="h-16 w-16 rounded-[10px] border border-[var(--bp-line)] object-cover"
                />
              </li>
            ))}
          </ul>
        ) : null}

        {files.length > 0 ? (
          <div className="mt-3 space-y-2">
            <ul className="space-y-1 text-xs text-[var(--bp-ink)]">
              {files.map((file, index) => (
                <li key={`${file.name}-${file.size}-${index}`} className="flex flex-wrap justify-between gap-2">
                  <span className="min-w-0 break-all">{file.name}</span>
                  <span className="text-[var(--bp-muted)]">{formatFileSize(file.size)}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={disabled}
                onClick={openPicker}
                className="bp-button bp-button--ghost min-h-11 px-3 text-xs"
              >
                Ganti
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={clearFiles}
                className="bp-button bp-button--ghost min-h-11 px-3 text-xs"
              >
                Kosongkan
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-[var(--bp-muted)]">
          {hint}
        </p>
      ) : null}
      <FieldError id={id} message={error} />
    </div>
  );
}
