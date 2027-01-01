"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEventHandler,
  type ReactNode,
  type Ref,
} from "react";
import type { AuthFormState } from "@/lib/auth/form-state";

const FIELD_CLASS = "bp-field mt-1";

export function FormMessage({ tone, children, id, ref }: {
  tone: "error" | "success";
  children: ReactNode;
  id?: string;
  ref?: Ref<HTMLParagraphElement>;
}) {
  return (
    <p
      id={id}
      ref={ref}
      tabIndex={-1}
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "auth-feedback rounded-lg border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]"
          : "auth-feedback rounded-lg border border-[var(--bp-deep)] bg-[var(--bp-paper)] px-3 py-2 text-sm text-[var(--bp-deep)]"
      }
    >
      {children}
    </p>
  );
}

export function AuthForm({ action, state, pending, children }: {
  action: (formData: FormData) => void;
  state: AuthFormState;
  pending: boolean;
  children: ReactNode;
}) {
  const feedbackId = useId();
  const feedbackRef = useRef<HTMLParagraphElement>(null);
  const [dismissedState, setDismissedState] = useState<AuthFormState | null>(null);
  const showFeedback = !pending && state !== dismissedState && Boolean(state.error || state.message);

  useEffect(() => {
    if (!showFeedback) return;
    feedbackRef.current?.focus({ preventScroll: true });
    feedbackRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [state, showFeedback]);

  return (
    <form
      action={action}
      aria-busy={pending}
      aria-describedby={showFeedback ? feedbackId : undefined}
      onChange={() => setDismissedState(state)}
      className="space-y-4"
    >
      {showFeedback ? (
        <FormMessage id={feedbackId} ref={feedbackRef} tone={state.error ? "error" : "success"}>
          {state.error ?? state.message}
        </FormMessage>
      ) : null}
      {children}
    </form>
  );
}

export function Field({
  id,
  label,
  type,
  autoComplete,
  minLength,
  maxLength,
  value,
  onChange,
  readOnly,
  hint,
}: {
  id: string;
  label: string;
  type: "email" | "password";
  autoComplete: string;
  minLength?: number;
  maxLength?: number;
  value: string;
  onChange: ChangeEventHandler<HTMLInputElement>;
  readOnly?: boolean;
  hint?: string;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-[var(--bp-ink)]">
        {label}
      </label>
      <div className={isPassword ? "auth-password-field" : undefined}>
        <input
          id={id}
          name={id}
          type={isPassword && showPassword ? "text" : type}
          value={value}
          onChange={onChange}
          readOnly={readOnly}
          autoComplete={autoComplete}
          autoCapitalize={type === "email" ? "none" : undefined}
          autoCorrect={type === "email" ? "off" : undefined}
          spellCheck={type === "email" ? false : undefined}
          required
          minLength={minLength}
          maxLength={maxLength}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={FIELD_CLASS}
        />
        {isPassword ? (
          <button
            type="button"
            aria-label={showPassword ? `Sembunyikan ${label.toLowerCase()}` : `Tampilkan ${label.toLowerCase()}`}
            aria-controls={id}
            disabled={readOnly}
            onClick={() => setShowPassword((visible) => !visible)}
            className="auth-password-toggle"
          >
            {showPassword ? "Sembunyikan" : "Tampilkan"}
          </button>
        ) : null}
      </div>
      {hint ? <p id={`${id}-hint`} className="mt-1 text-xs text-[var(--bp-muted)]">{hint}</p> : null}
    </div>
  );
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={pending} className="bp-button relative w-full">
      <span className={pending ? "invisible" : undefined}>{children}</span>
      {pending ? <span className="absolute inset-0 flex items-center justify-center">Memproses…</span> : null}
    </button>
  );
}
