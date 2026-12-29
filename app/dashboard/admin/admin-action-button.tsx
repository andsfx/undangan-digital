"use client";

import { useActionState, useEffect } from "react";
import { adminSetInvitationStatus, adminSetSuperadmin } from "@/lib/dashboard/actions/admin";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import { ConfirmSubmit } from "@/components/dashboard/confirm-submit";
import { useAdminActionFeedback } from "./admin-action-feedback";

type AdminButtonVariant = "primary" | "default" | "danger";

const VARIANT_CLASS: Record<AdminButtonVariant, string> = {
  primary: "bp-button bp-button--sm",
  default: "bp-button bp-button--ghost bp-button--sm",
  danger: "bp-button bp-button--danger bp-button--sm",
};

function buttonClass(variant: AdminButtonVariant): string {
  return `${VARIANT_CLASS[variant]} disabled:cursor-wait disabled:opacity-60`;
}

interface AdminConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: "danger" | "default";
}

export function AdminInvitationButton({
  invitationId,
  action,
  label,
  pendingLabel,
  confirm,
  variant = "default",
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
  confirm?: AdminConfirm;
  variant?: AdminButtonVariant;
}) {
  const [state, formAction, pending] = useActionState(adminSetInvitationStatus, INITIAL_ACTION_STATE);
  const report = useAdminActionFeedback();

  useEffect(() => {
    if (state.message) report?.(state);
  }, [state, report]);

  const className = buttonClass(variant);

  return (
    <form action={formAction} className="inline-flex" aria-busy={pending}>
      <input type="hidden" name="invitationId" value={invitationId} />
      <input type="hidden" name="action" value={action} />
      {confirm ? (
        <ConfirmSubmit
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.confirmLabel}
          tone={confirm.tone}
          disabled={pending}
          className={className}
        >
          {pending ? pendingLabel : label}
        </ConfirmSubmit>
      ) : (
        <button type="submit" disabled={pending} className={className}>
          {pending ? pendingLabel : label}
        </button>
      )}
    </form>
  );
}

export function AdminSuperadminButton({
  userId,
  make,
  label,
  pendingLabel,
  ariaLabel,
  confirm,
  variant = "default",
}: {
  userId: string;
  make: boolean;
  label: string;
  pendingLabel: string;
  ariaLabel: string;
  confirm?: AdminConfirm;
  variant?: AdminButtonVariant;
}) {
  const [state, formAction, pending] = useActionState(adminSetSuperadmin, INITIAL_ACTION_STATE);
  const report = useAdminActionFeedback();

  useEffect(() => {
    if (state.message) report?.(state);
  }, [state, report]);

  const className = buttonClass(variant);

  return (
    <form action={formAction} className="inline-flex" aria-busy={pending}>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="make" value={make ? "true" : "false"} />
      {confirm ? (
        <ConfirmSubmit
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.confirmLabel}
          tone={confirm.tone}
          disabled={pending}
          ariaLabel={ariaLabel}
          className={className}
        >
          {pending ? pendingLabel : label}
        </ConfirmSubmit>
      ) : (
        <button type="submit" disabled={pending} className={className} aria-label={ariaLabel}>
          {pending ? pendingLabel : label}
        </button>
      )}
    </form>
  );
}
