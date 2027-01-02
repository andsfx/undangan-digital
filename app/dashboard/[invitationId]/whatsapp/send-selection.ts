import type { PilotGuest, PilotStatus } from "./pilot-types";

const REVIEWABLE_BLOCKERS = new Set(["already_queued", "legacy_review", "history_requires_resend"]);

export function sendSelection(status: PilotStatus, selectedIds: Set<string>) {
  const guests = status.guests.filter((guest) => selectedIds.has(guest.id));
  const selectedPhones = new Set(guests.map((guest) => guest.canonical_phone).filter(Boolean));
  const session = status.session;
  const pending = status.jobs.filter((job) => ["waiting", "held", "dispatching"].includes(job.state));
  const otherPending = pending.some((job) => !job.guest_id || !selectedIds.has(job.guest_id));
  const inFlight = pending.some((job) => job.state === "dispatching");
  const history = guests.filter((guest) => guest.requires_history_approval === true);
  const allowed = Boolean(status.site_url_available && guests.length && guests.length === selectedIds.size &&
    guests.length <= 500 && selectedPhones.size === guests.length && !otherPending && !inFlight &&
    guests.every((guest) => guest.fingerprint && guest.text && guest.canonical_phone && guest.consent_state === "granted" &&
      typeof guest.requires_history_approval === "boolean" && guest.send_prior_job_id !== undefined &&
      typeof guest.history_version === "string" && /^[a-f0-9]{32}$/.test(guest.history_version) &&
      guest.blockers.every((blocker) => REVIEWABLE_BLOCKERS.has(blocker))));
  const identity = JSON.stringify([session?.id, session?.phone, guests.map((guest) => [guest.id, guest.fingerprint]).sort()]);
  const signature = JSON.stringify([identity, guests.map((guest) => [guest.id, guest.requires_history_approval,
    guest.send_prior_job_id, guest.history_version, guest.blockers, guest.consent_state]).sort(), otherPending, inFlight]);
  return { guests, history, allowed, otherPending, inFlight, identity, signature };
}

export function retainExistingSelection(guests: PilotGuest[], selectedIds: Set<string>) {
  const existing = new Set(guests.map((guest) => guest.id));
  const next = new Set([...selectedIds].filter((id) => existing.has(id)));
  return next.size === selectedIds.size ? selectedIds : next;
}

export function canToggleGuest(guest: PilotGuest, selectedIds: Set<string>) {
  return selectedIds.has(guest.id) || Boolean(guest.canonical_phone && guest.consent_state !== "revoked");
}

export function historyApprovals(guests: PilotGuest[], reason: string) {
  return guests.filter((guest) => guest.requires_history_approval === true).map((guest) => ({
    guest_id: guest.id, prior_job_id: guest.send_prior_job_id ?? null, history_version: guest.history_version, reason: reason.trim(),
  }));
}

export function captureSendRequest(session: { id: string; phone: string }, guests: PilotGuest[], reason: string, requestId: string) {
  return {
    sender: session.phone,
    guests: guests.map((guest) => ({ id: guest.id, name: guest.name, phone: guest.canonical_phone, text: guest.text })),
    input: {
      session_id: session.id, sender_phone: session.phone, guest_ids: guests.map((guest) => guest.id),
      fingerprints: Object.fromEntries(guests.map((guest) => [guest.id, guest.fingerprint])),
      request_id: requestId, history_approvals: historyApprovals(guests, reason),
    },
  };
}
