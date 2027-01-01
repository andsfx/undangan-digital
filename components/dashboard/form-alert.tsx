"use client";

import { useEffect, useRef, useState } from "react";
import type { ActionState } from "@/lib/dashboard/form-state";

export function FormAlert({ state }: { state: ActionState }) {
  const alertRef = useRef<HTMLParagraphElement>(null);
  const focusedResponse = useRef<string | null>(null);
  const [dismissedState, setDismissedState] = useState<ActionState | null>(null);
  const hasErrors = Object.values(state.fieldErrors ?? {}).some(Boolean);
  const message = state.message || (hasErrors ? "Periksa kolom yang ditandai, lalu simpan kembali." : undefined);
  const visible = Boolean(message) && dismissedState !== state;

  useEffect(() => {
    if (!visible) return;
    const alert = alertRef.current;
    const form = alert?.closest("form");
    const response = JSON.stringify([state.ok, message, state.fieldErrors]);
    if (!state.ok && alert && form && focusedResponse.current !== response) {
      focusedResponse.current = response;
      const invalid = form?.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled):not([type="hidden"])');
      const fieldTarget = Object.keys(state.fieldErrors ?? {}).map((id) => document.getElementById(id))
        .find((field) => field && form.contains(field) && !field.matches(':disabled, [type="hidden"]'));
      const target = invalid ?? fieldTarget ?? alert;
      let ancestor = target.parentElement;
      while (ancestor && ancestor !== form) {
        if (ancestor instanceof HTMLDetailsElement) ancestor.open = true;
        ancestor = ancestor.parentElement;
      }
      target.focus({ preventScroll: true });
      const bounds = target.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > window.innerHeight - 140) {
        target.scrollIntoView({ behavior: "instant", block: "center" });
      }
    }
    if (!form) return;
    const resetFocus = () => { focusedResponse.current = null; };
    form.addEventListener("submit", resetFocus);
    const dismiss = () => setDismissedState(state);
    if (state.ok) {
      form.addEventListener("input", dismiss);
      form.addEventListener("change", dismiss);
      form.addEventListener("reset", dismiss);
    }
    return () => {
      form.removeEventListener("submit", resetFocus);
      form.removeEventListener("input", dismiss);
      form.removeEventListener("change", dismiss);
      form.removeEventListener("reset", dismiss);
    };
  }, [state, visible, message]);

  if (!visible) return null;
  return (
    <p
      ref={alertRef}
      tabIndex={-1}
      role={state.ok ? "status" : "alert"}
      className={
        state.ok
          ? "rounded-[10px] border border-[rgba(184,150,90,0.55)] bg-[var(--bp-gold-soft)] px-3 py-2 text-sm text-[var(--bp-ink)]"
          : "rounded-[10px] border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]"
      }
    >
      {message}
    </p>
  );
}
