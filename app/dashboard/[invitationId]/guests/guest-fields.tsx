import { GUEST_CATEGORIES, GUEST_TITLES } from "@/lib/dashboard/guest-utils";
import { FieldError, INPUT_CLASS } from "@/components/dashboard/form-ui";

export interface EventOption {
  id: string;
  kind: string;
  title: string;
}

export interface GuestDefaults {
  name: string;
  title: string;
  phone: string | null;
  category: string;
  seats: number;
  eventIds: string[];
}

/** Fieldset dipakai form tambah dan form ubah; `prefix` mencegah id DOM bentrok. */
export function GuestFieldset({
  prefix,
  guest,
  defaultTitle = "tanpa_gelar",
  events,
  errors,
  draft,
}: {
  prefix: string;
  guest?: GuestDefaults;
  /** `guest_title_default` dari pengaturan undangan (form tambah). */
  defaultTitle?: string;
  events: EventOption[];
  errors: Record<string, string>;
  /** Isian terakhir saat submit gagal; React 19 me-reset form uncontrolled. */
  draft?: FormData | null;
}) {
  const selected = guest?.eventIds ?? [];
  const draftText = (name: string, fallback: string): string => {
    if (!draft) return fallback;
    const value = draft.get(name);
    return typeof value === "string" ? value : fallback;
  };
  const draftEvents = draft ? draft.getAll("event_ids").filter((value): value is string => typeof value === "string") : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${prefix}-name`} className="block text-sm font-medium text-neutral-800">
            Nama tamu
          </label>
          <input
            id={`${prefix}-name`}
            name="name"
            type="text"
            required
            defaultValue={draftText("name", guest?.name ?? "")}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${prefix}-name-error` : undefined}
            className={INPUT_CLASS}
          />
          <FieldError id={`${prefix}-name`} message={errors.name} />
        </div>

        <div>
          <label htmlFor={`${prefix}-title`} className="block text-sm font-medium text-neutral-800">
            Gelar
          </label>
          <select
            id={`${prefix}-title`}
            name="title"
            defaultValue={draftText("title", guest?.title ?? defaultTitle)}
            className={INPUT_CLASS}
          >
            {GUEST_TITLES.map((title) => (
              <option key={title.value} value={title.value}>
                {title.label}
              </option>
            ))}
          </select>
          <FieldError id={`${prefix}-title`} message={errors.title} />
        </div>

        <div>
          <label htmlFor={`${prefix}-phone`} className="block text-sm font-medium text-neutral-800">
            Telepon / WhatsApp
          </label>
          <input
            id={`${prefix}-phone`}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            defaultValue={draftText("phone", guest?.phone ?? "")}
            placeholder="0812…"
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={errors.phone ? `${prefix}-phone-error` : undefined}
            className={INPUT_CLASS}
          />
          <FieldError id={`${prefix}-phone`} message={errors.phone} />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-category`}
            className="block text-sm font-medium text-neutral-800"
          >
            Kategori
          </label>
          <select
            id={`${prefix}-category`}
            name="category"
            defaultValue={draftText("category", guest?.category ?? "lainnya")}
            className={INPUT_CLASS}
          >
            {GUEST_CATEGORIES.map((category) => (
              <option key={category.value} value={category.value}>
                {category.label}
              </option>
            ))}
          </select>
          <FieldError id={`${prefix}-category`} message={errors.category} />
        </div>

        <div>
          <label htmlFor={`${prefix}-seats`} className="block text-sm font-medium text-neutral-800">
            Jumlah kursi
          </label>
          <input
            id={`${prefix}-seats`}
            name="seats"
            type="number"
            inputMode="numeric"
            min={1}
            max={20}
            step={1}
            defaultValue={draftText("seats", String(guest?.seats ?? 1))}
            aria-invalid={errors.seats ? true : undefined}
            aria-describedby={errors.seats ? `${prefix}-seats-error` : undefined}
            className={INPUT_CLASS}
          />
          <FieldError id={`${prefix}-seats`} message={errors.seats} />
        </div>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-neutral-800">Acara yang diundang</legend>
        {events.length === 0 ? (
          <p className="mt-1 text-sm text-neutral-500">
            Belum ada acara. Tamu otomatis terkait semua acara yang ada.
          </p>
        ) : (
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {events.map((event) => (
              <label key={event.id} className="flex items-center gap-2 text-sm text-neutral-800">
                <input
                  type="checkbox"
                  name="event_ids"
                  value={event.id}
                  defaultChecked={
                    draftEvents ? draftEvents.includes(event.id) : selected.includes(event.id)
                  }
                  className="h-4 w-4 rounded border-neutral-300"
                />
                {event.title}
              </label>
            ))}
          </div>
        )}
        <p className="mt-1 text-xs text-neutral-500">
          Tidak memilih acara berarti tamu diundang ke semua acara.
        </p>
        <FieldError id={`${prefix}-event_ids`} message={errors.event_ids} />
      </fieldset>
    </div>
  );
}