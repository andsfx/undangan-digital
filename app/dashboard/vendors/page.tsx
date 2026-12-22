import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/dashboard/guard";
import {
  VENDOR_CATEGORIES,
  VENDOR_CATEGORY_VALUES,
  VENDOR_PAGE_SIZE,
} from "@/lib/dashboard/vendor-utils";
import { createServerClient } from "@/lib/supabase/server";

const VENDOR_FIELDS =
  "id, name, category, city, address, phone, email, instagram, rating, review_count, description, price_note, source_url, created_by";

interface RawVendor {
  id: string;
  name: string;
  category: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  rating: number | string | null;
  review_count: number;
  description: string | null;
  price_note: string | null;
  source_url: string | null;
  created_by: string | null;
}

interface PreviewVendor {
  id: string;
  name: string;
  category: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  rating: number | null;
  review_count: number;
  description: string | null;
  price_note: string | null;
  source_url: string | null;
  isCatalog: boolean;
}

interface VendorFilters {
  q: string;
  category: string;
  city: string;
  page: number;
}

function vendorHref(filters: VendorFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category !== "semua") params.set("category", filters.category);
  if (filters.city) params.set("city", filters.city);
  if (filters.page > 1) params.set("page", String(filters.page));
  const query = params.toString();
  return `/dashboard/vendors${query ? `?${query}` : ""}`;
}

function categoryLabel(value: string): string {
  return VENDOR_CATEGORIES.find((category) => category.value === value)?.label ?? value;
}

export default async function VendorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; city?: string; page?: string }>;
}) {
  await requireUser("/dashboard/vendors");

  const search = await searchParams;
  const q = (search.q ?? "").trim().slice(0, 100);
  const category =
    search.category && VENDOR_CATEGORY_VALUES[search.category] ? search.category : "semua";
  const city = (search.city ?? "").trim().slice(0, 100);
  const requestedPage = Number(search.page ?? "1");
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const supabase = await createServerClient();

  let query = supabase
    .from("vendors")
    .select(VENDOR_FIELDS, { count: "exact" })
    .is("deleted_at", null);

  if (q) {
    // Buang karakter yang bermakna khusus di sintaks filter PostgREST.
    const term = q.replace(/[%_,()\\]/g, " ").trim();
    if (term) {
      query = query.or(`name.ilike.%${term}%,city.ilike.%${term}%,instagram.ilike.%${term}%`);
    }
  }
  if (category !== "semua") query = query.eq("category", category);
  if (city) query = query.eq("city", city);

  const from = (page - 1) * VENDOR_PAGE_SIZE;
  const [{ data, count, error }, cityResult] = await Promise.all([
    query
      .order("name", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + VENDOR_PAGE_SIZE - 1),
    supabase.rpc("get_vendor_cities"),
  ]);

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / VENDOR_PAGE_SIZE));

  if (!error && page > totalPages && total > 0) {
    redirect(vendorHref({ q, category, city, page: totalPages }));
  }

  const vendors: PreviewVendor[] = ((data ?? []) as unknown as RawVendor[]).map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    city: row.city,
    address: row.address,
    phone: row.phone,
    email: row.email,
    instagram: row.instagram,
    rating: row.rating === null ? null : Number(row.rating),
    review_count: row.review_count,
    description: row.description,
    price_note: row.price_note,
    source_url: row.source_url,
    isCatalog: row.created_by === null,
  }));

  const cities = ((cityResult.data ?? []) as { city: string | null }[])
    .map((row) => row.city)
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => a.localeCompare(b, "id-ID"));

  const filters: VendorFilters = { q, category, city, page };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-[-0.03em]">
          Vendor
        </h1>
        <span className="rounded-full border border-[var(--bp-line-strong)] px-2 py-0.5 font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.08em] text-[var(--bp-muted)]">
          Pratinjau
        </span>
      </div>
      <p className="mt-1 text-sm text-[var(--bp-muted)]">
        Pratinjau database vendor internal: {total} baris cocok.
      </p>

      <p
        role="note"
        className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
      >
        <strong className="font-medium">Mode pratinjau.</strong> Database vendor masih dalam
        pengembangan. Saat ini Anda hanya dapat melihat katalog; fitur pengelolaan vendor akan
        tersedia nanti.
      </p>

      <form method="get" className="bp-panel flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[12rem] flex-1">
          <label htmlFor="vendor-q" className="bp-label block">
            Cari nama / kota / Instagram
          </label>
          <input
            id="vendor-q"
            name="q"
            type="search"
            defaultValue={q}
            className="bp-field mt-1 block w-full"
          />
        </div>
        <div>
          <label htmlFor="vendor-category" className="bp-label block">
            Kategori
          </label>
          <select
            id="vendor-category"
            name="category"
            defaultValue={category}
            className="bp-field mt-1"
          >
            <option value="semua">Semua kategori</option>
            {VENDOR_CATEGORIES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="vendor-city" className="bp-label block">
            Kota
          </label>
          <select
            id="vendor-city"
            name="city"
            defaultValue={city}
            className="bp-field mt-1 max-w-[12rem]"
          >
            <option value="">Semua kota</option>
            {cities.map((cityName) => (
              <option key={cityName} value={cityName}>
                {cityName}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="bp-button">
          Terapkan
        </button>
        <Link
          href="/dashboard/vendors"
          className="inline-flex min-h-11 items-center text-sm text-[var(--bp-muted)] underline underline-offset-4"
        >
          Reset
        </Link>
      </form>

      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          Gagal memuat vendor. Coba muat ulang halaman.
        </p>
      ) : null}

      {vendors.length === 0 ? (
        <p className="bp-panel border-dashed p-6 text-sm text-[var(--bp-muted)]">
          Belum ada vendor yang cocok dengan filter ini.
        </p>
      ) : (
        <ul className="space-y-3">
          {vendors.map((vendor) => {
            const ratingLabel =
              vendor.rating !== null
                ? `Rating ${vendor.rating}${
                    vendor.review_count > 0 ? ` · ${vendor.review_count} ulasan` : ""
                  }`
                : vendor.review_count > 0
                  ? `${vendor.review_count} ulasan`
                  : null;
            const contactLine =
              [vendor.phone, vendor.email, vendor.instagram].filter(Boolean).join(" · ") ||
              "Kontak belum tersedia";
            const sourceUrl =
              vendor.source_url && /^https?:\/\//i.test(vendor.source_url)
                ? vendor.source_url
                : null;

            return (
              <li key={vendor.id} className="bp-panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {vendor.name}
                      {vendor.isCatalog ? (
                        <span className="ml-2 rounded-full border border-[var(--bp-line-strong)] px-2 py-0.5 font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.08em] text-[var(--bp-muted)]">
                          Katalog
                        </span>
                      ) : null}
                    </p>
                    <p className="text-sm text-[var(--bp-muted)]">
                      {categoryLabel(vendor.category)}
                      {vendor.city ? ` · ${vendor.city}` : ""}
                    </p>
                  </div>
                  {ratingLabel ? (
                    <p className="font-[family-name:var(--font-code)] text-xs text-[var(--bp-muted)]">
                      {ratingLabel}
                    </p>
                  ) : null}
                </div>

                {vendor.description ? (
                  <p className="mt-2 text-sm leading-relaxed">{vendor.description}</p>
                ) : null}

                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--bp-muted)]">
                  {vendor.address ? <span>{vendor.address}</span> : null}
                  {vendor.price_note ? <span>Harga: {vendor.price_note}</span> : null}
                </div>

                <p className="mt-2 break-words text-sm text-[var(--bp-muted)]">{contactLine}</p>

                {sourceUrl ? (
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-[var(--bp-teal)] underline underline-offset-4"
                  >
                    Lihat sumber
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <nav aria-label="Paginasi vendor" className="flex items-center justify-between gap-3 text-sm">
        <span className="text-[var(--bp-muted)]">
          Halaman {page} dari {totalPages}
        </span>
        <div className="flex gap-2">
          {page > 1 ? (
            <Link
              href={vendorHref({ ...filters, page: page - 1 })}
              className="bp-button bp-button--ghost"
            >
              Sebelumnya
            </Link>
          ) : (
            <span className="bp-button bp-button--ghost opacity-50">
              Sebelumnya
            </span>
          )}
          {page < totalPages ? (
            <Link
              href={vendorHref({ ...filters, page: page + 1 })}
              className="bp-button bp-button--ghost"
            >
              Berikutnya
            </Link>
          ) : (
            <span className="bp-button bp-button--ghost opacity-50">
              Berikutnya
            </span>
          )}
        </div>
      </nav>
    </div>
  );
}
