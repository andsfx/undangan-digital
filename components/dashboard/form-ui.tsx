import type { ReactNode } from "react";
import type { ActionState } from "@/lib/dashboard/form-state";

export const INPUT_CLASS =
  "mt-1 block w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10 read-only:bg-neutral-100 read-only:text-neutral-500";

export function FormAlert({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={
        state.ok
          ? "rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
          : "rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
      }
    >
      {state.message}
    </p>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={`${id}-error`} className="mt-1 text-xs text-red-700">
      {message}
    </p>
  );
}

export function TextField({
  id,
  label,
  defaultValue,
  error,
  hint,
  type = "text",
  readOnly,
  required,
  placeholder,
  step,
}: {
  id: string;
  label: string;
  defaultValue?: string | null;
  error?: string;
  hint?: ReactNode;
  type?: "text" | "url" | "number" | "datetime-local" | "email";
  readOnly?: boolean;
  required?: boolean;
  placeholder?: string;
  step?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-neutral-800">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        step={step}
        defaultValue={defaultValue ?? ""}
        readOnly={readOnly}
        required={required}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={INPUT_CLASS}
      />
      {hint ? <p className="mt-1 text-xs text-neutral-500">{hint}</p> : null}
      <FieldError id={id} message={error} />
    </div>
  );
}

export function TextAreaField({
  id,
  label,
  defaultValue,
  error,
  hint,
  rows = 3,
}: {
  id: string;
  label: string;
  defaultValue?: string | null;
  error?: string;
  hint?: ReactNode;
  rows?: number;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-neutral-800">
        {label}
      </label>
      <textarea
        id={id}
        name={id}
        rows={rows}
        defaultValue={defaultValue ?? ""}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={INPUT_CLASS}
      />
      {hint ? <p className="mt-1 text-xs text-neutral-500">{hint}</p> : null}
      <FieldError id={id} message={error} />
    </div>
  );
}