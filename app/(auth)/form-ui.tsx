import type { ReactNode } from "react";

const FIELD_CLASS = "bp-field mt-1";

export function FormMessage({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "rounded-lg border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]"
          : "rounded-lg border border-[var(--bp-deep)] bg-[var(--bp-paper)] px-3 py-2 text-sm text-[var(--bp-deep)]"
      }
    >
      {children}
    </p>
  );
}

export function Field({
  id,
  label,
  type,
  autoComplete,
  minLength,
}: {
  id: string;
  label: string;
  type: "email" | "password";
  autoComplete: string;
  minLength?: number;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-[var(--bp-ink)]">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        autoComplete={autoComplete}
        autoCapitalize={type === "email" ? "none" : undefined}
        autoCorrect={type === "email" ? "off" : undefined}
        spellCheck={type === "email" ? false : undefined}
        required
        minLength={minLength}
        className={FIELD_CLASS}
      />
    </div>
  );
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={pending} className="bp-button w-full">
      {pending ? "Memproses…" : children}
    </button>
  );
}
