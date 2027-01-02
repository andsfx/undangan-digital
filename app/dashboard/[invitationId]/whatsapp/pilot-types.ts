export interface PilotSession {
  id: string;
  state: string;
  queue_state: string;
  connection: string;
  phone: string | null;
  verified_phone: string | null;
  offline_ready: boolean;
  unresolved_stop: boolean;
  qr: string | null;
  qr_expires_at: string | null;
  heartbeat_at: string | null;
  revoked_at: string | null;
  logout_at: string | null;
  no_device_at?: string | null;
  cleanup_at: string | null;
  command_version: number;
}

export interface PilotGuest {
  id: string;
  name: string;
  phone: string | null;
  canonical_phone: string | null;
  consent: boolean;
  consent_state: "unknown" | "granted" | "revoked";
  consent_source: string | null;
  consent_at: string | null;
  conflict: boolean;
  selected: boolean;
  legacy: boolean;
  first_opened_at: string | null;
  text: string | null;
  fingerprint: string | null;
  blockers: string[];
  send_prior_job_id?: string | null;
  requires_history_approval?: boolean;
  history_version?: string;
}

export interface PilotAttempt {
  id: string;
  status: string;
  session_id?: string;
  sender_phone?: string | null;
  message_id: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  confirmed_at: string | null;
}

export interface PilotJob {
  id: string;
  guest_id: string | null;
  phone: string;
  session_id: string;
  state: string;
  reason: string | null;
  text: string;
  prior_job_id: string | null;
  created_at: string;
  reviewed_at?: string | null;
  reviewed_history_version?: string | null;
  confirmed_at: string | null;
  explicit_resend: boolean;
  attempts: PilotAttempt[];
}

export interface PilotStatus {
  ok: true;
  site_url_available: boolean;
  blockers: string[];
  invitation?: { id: string; status: string };
  session: PilotSession | null;
  sessions: PilotSession[];
  guests: PilotGuest[];
  jobs: PilotJob[];
  unresolved_stops: { identity: string; created_at: string }[];
}

export type OwnerAction =
  | "connect" | "verify_sender" | "consent" | "revoke"
  | "resolve_conflict" | "send" | "enqueue" | "review" | "confirm"
  | "resend" | "pause" | "resume" | "cancel"
  | "disconnect" | "end" | "cancel_unused_session";

export type MutatePilot = (action: OwnerAction, input?: Record<string, unknown>) => Promise<boolean>;
export type CommandOutcome = "success" | "rejected" | "uncertain" | "busy";

export function sessionCleanupPending(session: PilotSession): boolean {
  return Boolean(session.revoked_at && (!(session.logout_at || session.no_device_at) || !session.cleanup_at));
}

export function commandFailureOutcome(httpStatus: number): CommandOutcome {
  return httpStatus >= 500 ? "uncertain" : "rejected";
}

const LABELS: Record<string, string> = {
  waiting: "Menunggu", held: "Ditahan untuk ditinjau", dispatching: "Sedang dikirim",
  unknown: "Hasil pengiriman belum diketahui", sent: "Terkirim",
  failed: "Gagal kirim", cancelled: "Dibatalkan", confirmed: "Dikonfirmasi pemilik",
  running: "Berjalan", paused: "Dijeda", ended: "Pilot diakhiri",
  active: "Aktif", revoked: "Wewenang dicabut",
  open: "Terhubung", connected: "Terhubung", connecting: "Menghubungkan",
  closed: "Terputus", disconnected: "Terputus", restricted: "Perlu pemeriksaan",
  invalid: "Sesi tidak valid", pairing: "Menunggu pemindaian QR",
};

export function pilotLabel(value: string | null | undefined): string {
  return value ? LABELS[value] ?? value.replaceAll("_", " ") : "Belum ada";
}

const REASONS: Record<string, string> = {
  invalid_phone: "Nomor perlu diperbaiki", consent_required: "Persetujuan belum tercatat",
  consent_missing: "Persetujuan belum tercatat", consent_revoked: "Persetujuan dicabut",
  suppressed: "Nomor telah mencabut persetujuan", conflict: "Pilih satu tamu untuk nomor ini",
  phone_conflict: "Pilih satu tamu untuk nomor ini", legacy_history: "Riwayat manual atau tautan dibuka perlu ditinjau",
  data_changed: "Data pembentuk pesan atau tautan berubah", snapshot_changed: "Isi atau tautan berubah",
  session_changed: "Sesi pengirim berubah", session_revoked: "Wewenang pengirim dicabut",
  sender_changed: "Pengirim perlu ditinjau ulang", manual_delivery: "Ada penandaan manual baru",
  invitation_inactive: "Undangan belum aktif", guest_deleted: "Tamu telah dihapus",
  duplicate: "Nomor sudah memiliki antrean atau riwayat", already_reserved: "Nomor sudah dicadangkan",
  already_queued: "Nomor sudah memiliki pekerjaan yang belum selesai",
  history_requires_resend: "Riwayat pengiriman memerlukan permintaan kirim ulang",
  history_changed: "Riwayat pengiriman berubah dan perlu ditinjau kembali",
  history_approval_required: "Riwayat penerima memerlukan persetujuan kirim ulang",
  explicit_resend_required: "Minta kirim ulang secara eksplisit setelah memeriksa riwayat terbaru",
  legacy_review: "Riwayat manual atau tautan dibuka memerlukan permintaan kirim ulang",
  input_changed: "Data pembentuk pesan atau tautan berubah",
  session_unavailable: "Sesi pengirim belum tersedia",
  owner_changed: "Pemilik undangan berubah",
  owner_cancelled: "Dibatalkan pemilik",
  explicit_resend_requested: "Digantikan permintaan kirim ulang",
  site_url_unavailable: "Alamat situs belum tersedia atau belum valid",
};

export function reasonLabel(value: string): string {
  return REASONS[value] ?? value.replaceAll("_", " ");
}

export function timestamp(value: string | null | undefined): string {
  if (!value) return "Belum tercatat";
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) return "Waktu tidak tersedia";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
