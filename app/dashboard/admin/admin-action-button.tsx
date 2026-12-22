"use client";

import { useActionState } from "react";
import { adminSetInvitationStatus, adminSetSuperadmin } from "@/lib/dashboard/actions/admin";
import { FormAlert } from "@/components/dashboard/form-ui";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";

const BUTTON_CLASS =
  "bp-button bp-button--ghost min-h-11 disabled:cursor-wait disabled:opacity-60";

export function AdminInvitationButton({
  invitationId,
  action,
  label,
  pendingLabel,
}: {
  invitationId: string;
  action:
    | "activate"
    | "draft"
    | "archive"
    | "restore"
    | "delete"
    | "undelete"
    | "activate_package"
    | "deactivate_package";
  label: string;
  pendingLabel: string;
}) {
  const [state, formAction, pending] = useActionState(adminSetInvitationStatus, INITIAL_ACTION_STATE);
  return (
    <form action={formAction} className="inline-flex flex-col items-start gap-1" aria-busy={pending}>
      <input type="hidden" name="invitationId" value={invitationId} />
      <input type="hidden" name="action" value={action} />
      <button type="submit" disabled={pending} className={BUTTON_CLASS}>
        {pending ? pendingLabel : label}
      </button>
      {state.message ? <FormAlert state={state} /> : null}
    </form>
  );
}

export function AdminSuperadminButton({
  userId,
  make,
  label,
  pendingLabel,
  ariaLabel,
}: {
  userId: string;
  make: boolean;
  label: string;
  pendingLabel: string;
  ariaLabel: string;
}) {
  const [state, formAction, pending] = useActionState(adminSetSuperadmin, INITIAL_ACTION_STATE);
  return (
    <form action={formAction} className="inline-flex flex-col items-start gap-1" aria-busy={pending}>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="make" value={make ? "true" : "false"} />
      <button type="submit" disabled={pending} className={BUTTON_CLASS} aria-label={ariaLabel}>
        {pending ? pendingLabel : label}
      </button>
      {state.message ? <FormAlert state={state} /> : null}
    </form>
  );
}
