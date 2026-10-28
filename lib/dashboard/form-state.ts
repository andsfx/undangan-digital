/** State server action dashboard untuk `useActionState`. */
export interface ActionState {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
}

export const INITIAL_ACTION_STATE: ActionState = { ok: false };

export interface GuestImportRowError {
  line: number;
  message: string;
}

/** `importGuestsCsv` mengembalikan error per baris di samping state standar. */
export interface GuestImportState extends ActionState {
  rowErrors?: GuestImportRowError[];
  importedCount?: number;
}

export const INITIAL_GUEST_IMPORT_STATE: GuestImportState = { ok: false };