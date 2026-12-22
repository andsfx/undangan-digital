"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { FormAlert } from "@/components/dashboard/form-ui";
import type { ActionState } from "@/lib/dashboard/form-state";

const AdminActionFeedbackContext = createContext<((state: ActionState) => void) | null>(null);

/**
 * Area feedback bersama untuk aksi admin. Alert dirender di luar form per
 * tombol agar pesan tidak menempel ke aksi berikutnya saat baris dirender
 * ulang, dan agar lebar alert tidak mengubah layout sel aksi.
 */
export function AdminActionFeedbackRegion({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<ActionState | null>(null);
  const report = useCallback((state: ActionState) => {
    if (state.message) setNotice(state);
  }, []);

  return (
    <AdminActionFeedbackContext.Provider value={report}>
      {notice ? <FormAlert state={notice} /> : null}
      {children}
    </AdminActionFeedbackContext.Provider>
  );
}

export function useAdminActionFeedback() {
  return useContext(AdminActionFeedbackContext);
}
