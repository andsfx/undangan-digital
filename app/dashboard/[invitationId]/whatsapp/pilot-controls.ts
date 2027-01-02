import type { PilotGuest, PilotJob } from "./pilot-types";

const RESEND_BLOCKERS = ["legacy_review", "history_requires_resend"];

export function jobControls({ job, guest, hasSuccessor, otherPending }: {
  job: PilotJob; guest?: PilotGuest; hasSuccessor: boolean; otherPending: boolean;
}) {
  // A stored reason describes why the job was held. Current recipient blockers
  // decide which approval is needed after data or conflict resolution changes.
  const requiresResend = guest?.blockers.some((blocker) => RESEND_BLOCKERS.includes(blocker)) ?? false;
  const resendApproved = job.explicit_resend && job.phone === guest?.canonical_phone &&
    Boolean(guest?.history_version && job.reviewed_history_version === guest.history_version);
  const reviewable = job.state === "held" && job.attempts.length === 0 && (resendApproved || !requiresResend);
  const resendable = !hasSuccessor && (
    ["unknown", "sent", "confirmed", "failed"].includes(job.state) ||
    (job.state === "held" && requiresResend && !reviewable)
  );
  const currentAllowed = Boolean(guest?.fingerprint && guest.history_version && /^[a-f0-9]{32}$/.test(guest.history_version) &&
    guest.consent_state === "granted" && !otherPending && guest.blockers.every((blocker) =>
      blocker === "already_queued" || ((resendable || resendApproved) && RESEND_BLOCKERS.includes(blocker))));

  return { reviewable, resendable, currentAllowed };
}
