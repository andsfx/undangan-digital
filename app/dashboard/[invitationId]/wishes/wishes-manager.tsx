"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { moderateWish } from "@/lib/dashboard/actions";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/dashboard/form-state";
import { formatJakartaDateTime, WISH_STATUS_LABELS } from "@/lib/dashboard/rsvp-utils";
import { FormAlert } from "@/components/dashboard/form-ui";

export interface WishRecord {
  id: string;
  name: string;
  message: string;
  status: string;
  created_at: string;
}

interface WishAction {
  status: string;
  label: string;
}

function actionsFor(status: string): WishAction[] {
  if (status === "approved") {
    return [
      { status: "hidden", label: "Sembunyikan" },
      { status: "pending", label: "Kembalikan ke pending" },
    ];
  }
  if (status === "hidden") {
    return [
      { status: "approved", label: "Setujui" },
      { status: "pending", label: "Kembalikan ke pending" },
    ];
  }
  return [
    { status: "approved", label: "Setujui" },
    { status: "hidden", label: "Sembunyikan" },
  ];
}

export function WishesManager({
  invitationId,
  wishes,
}: {
  invitationId: string;
  wishes: WishRecord[];
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<ActionState | null>(null);
  const [state, action, pending] = useActionState(moderateWish, INITIAL_ACTION_STATE);

  useEffect(() => {
    if (!state.message) return;
    setNotice(state);
    if (state.ok) router.refresh();
  }, [state, router]);

  return (
    <div className="space-y-4">
      {notice ? <FormAlert state={notice} /> : null}

      {wishes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-neutral-300 bg-white p-6 text-sm text-neutral-600">
          Belum ada ucapan pada filter ini.
        </p>
      ) : (
        <ul className="space-y-3">
          {wishes.map((wish) => (
            <li
              key={wish.id}
              className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{wish.name}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-neutral-700">
                    {wish.message}
                  </p>
                  <p className="mt-2 text-xs text-neutral-500">
                    {formatJakartaDateTime(wish.created_at)} ·{" "}
                    {WISH_STATUS_LABELS[wish.status] ?? wish.status}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {actionsFor(wish.status).map((wishAction) => (
                    <form key={wishAction.status} action={action}>
                      <input type="hidden" name="invitationId" value={invitationId} />
                      <input type="hidden" name="wish_id" value={wish.id} />
                      <input type="hidden" name="status" value={wishAction.status} />
                      <button
                        type="submit"
                        disabled={pending}
                        className={
                          wishAction.status === "approved"
                            ? "rounded-lg border border-emerald-300 px-3 py-1.5 text-sm font-medium text-emerald-800 transition hover:bg-emerald-50 disabled:opacity-60"
                            : wishAction.status === "hidden"
                              ? "rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                              : "rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-60"
                        }
                      >
                        {wishAction.label}
                      </button>
                    </form>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}