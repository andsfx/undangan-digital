import type { ChangeEventHandler, ReactNode } from "react";
import type { ActionState } from "@/lib/dashboard/form-state";

export const INPUT_CLASS =
  "bp-field mt-1 read-only:bg-[var(--bp-stub)] read-only:text-[var(--bp-muted)]";

export function FormAlert({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={
        state.ok
          ? "rounded-[10px] border border-[rgba(184,150,90,0.55)] bg-[var(--bp-gold-soft)] px-3 py-2 text-sm text-[var(--bp-ink)]"
          : "rounded-[10px] border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]"
      }
    >
      {state.message}
    </p>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={`${id}-error`} className="mt-1 text-xs font-medium text-[var(--bp-danger-strong)]">
      {message}
    </p>
  );
}

export function TextField({
  id,
  label,
  defaultValue,
  value,
  onChange,
  error,
  hint,
  type = "text",
  readOnly,
  required,
  placeholder,
  maxLength,
  step,
}: {
  id: string;
  label: string;
  defaultValue?: string | null;
  value?: string;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  error?: string;
  hint?: ReactNode;
  type?: "text" | "url" | "number" | "datetime-local" | "email";
  readOnly?: boolean;
  required?: boolean;
  placeholder?: string;
  maxLength?: number;
  step?: string;
}) {
  const valueProps = value !== undefined ? { value, onChange } : { defaultValue: defaultValue ?? "" };

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-[var(--bp-ink)]">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        step={step}
        {...valueProps}
        readOnly={readOnly}
        required={required}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={INPUT_CLASS}
      />
      {hint ? <p className="mt-1 text-xs text-[var(--bp-muted)]">{hint}</p> : null}
      <FieldError id={id} message={error} />
    </div>
  );
}

export function TextAreaField({
  id,
  label,
  defaultValue,
  value,
  onChange,
  error,
  hint,
  placeholder,
  maxLength,
  rows = 3,
  readOnly,
}: {
  id: string;
  label: string;
  defaultValue?: string | null;
  value?: string;
  onChange?: ChangeEventHandler<HTMLTextAreaElement>;
  error?: string;
  hint?: ReactNode;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  readOnly?: boolean;
}) {
  const valueProps = value !== undefined ? { value, onChange } : { defaultValue: defaultValue ?? "" };

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-[var(--bp-ink)]">
        {label}
      </label>
      <textarea
        id={id}
        name={id}
        rows={rows}
        {...valueProps}
        readOnly={readOnly}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={INPUT_CLASS}
      />
      {hint ? <p className="mt-1 text-xs text-[var(--bp-muted)]">{hint}</p> : null}
      <FieldError id={id} message={error} />
    </div>
  );
}