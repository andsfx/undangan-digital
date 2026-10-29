import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/dashboard/guard";
import {
  VENDOR_CATEGORIES,
  VENDOR_CATEGORY_VALUES,
  VENDOR_PAGE_SIZE,
  VENDOR_STATUSES,
  VENDOR_STATUS_VALUES,
} from "@/lib/dashboard/vendor-utils";
import { createServerClient } from "@/lib/supabase/server";
import type { VendorContactRecord, VendorRecord } from "./vendors-manager";
import { VendorsManager } from "./vendors-manager";

const VENDOR_FIELDS =
  "id, name, category, city, address, phone, email, instagram, rating, review_count, description, price_note, status, source_url, vendor_contacts(id, channel, note, outcome, contacted_at)";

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
  status: string;
  source_url: string | null;
  vendor_contacts: VendorContactRecord[] | null;
}

interface VendorFilters {
  q: string;
  category: string;
  status: string;
  city: string;
  page: number;
}

function vendorHref(filters: VendorFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category !== "semua") params.set("category", filters.category);
  if (filters.status !== "semua") params.set("status", filters.status);
  if (filters.city) params.set("city", filters.city);
  if (filters.page > 1) params.set("page", String(filters.page));
  const query = params.toString();
  return `/dashboard/vendors${query ? `?${query}` : ""}`;
}

export default async function VendorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; status?: string; city?: string; page?: string }>;
}) {
  await requireUser("/dashboard/vendors");

  const search = await searchParams;
  const q = (search.q ?? "").trim().slice(0, 100);
  const category =
    search.category && VENDOR_CATEGORY_VALUES[search.category] ? search.category : "semua";
  const status =
    search.status && VENDOR_STATUS_VALUES[search.status] ? search.status : "semua";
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
  if (status !== "semua") query = query.eq("status", status);
  if (city) query = query.eq("city", city);

  const from = (page - 1) * VENDOR_PAGE_SIZE;
  const { data, count, error } = await query
    .order("name", { ascending: true })
    .order("id", { ascending: true })
    .order("contacted_at", { referencedTable: "vendor_contacts", ascending: false })
    .range(from, from + VENDOR_PAGE_SIZE - 1);

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / VENDOR_PAGE_SIZE));

  if (!error && page > totalPages && total > 0) {
    redirect(vendorHref({ q, category, status, city, page: totalPages }));
  }

  const vendors: VendorRecord[] = ((data ?? []) as unknown as RawVendor[]).map((row) => ({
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
    status: row.status,
    source_url: row.source_url,
    contacts: row.vendor_contacts ?? [],
  }));

  const { data: cityData } = await supabase
    .from("vendors")
    .select("city")
    .is("deleted_at", null)
    .not("city", "is", null);

  const cities = [...new Set(((cityData ?? []) as { city: string | null }[]).map((row) => row.city))]
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => a.localeCompare(b, "id-ID"));

  const filters: VendorFilters = { q, category, status, city, page };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Vendor</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Database vendor internal: {total} baris cocok.
        </p>
      </div>

      <p
        role="note"
        className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
      >
        Data vendor bersifat internal dan dibagi antar semua pengguna dashboard. Jangan
        menyimpan kredensial atau data sensitif di kolom bebas.
      </p>

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm"
      >
        <div className="min-w-[12rem] flex-1">
          <label htmlFor="vendor-q" className="block text-sm font-medium text-neutral-800">
            Cari nama / kota / Instagram
          </label>
          <input
            id="vendor-q"
            name="q"
            type="search"
            defaultValue={q}
            className="mt-1 block w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="vendor-category" className="block text-sm font-medium text-neutral-800">
            Kategori
          </label>
          <select
            id="vendor-category"
            name="category"
            defaultValue={category}
            className="mt-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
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
          <label htmlFor="vendor-status" className="block text-sm font-medium text-neutral-800">
            Status
          </label>
          <select
            id="vendor-status"
            name="status"
            defaultValue={status}
            className="mt-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
          >
            <option value="semua">Semua status</option>
            {VENDOR_STATUSES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="vendor-city" className="block text-sm font-medium text-neutral-800">
            Kota
          </label>
          <select
            id="vendor-city"
            name="city"
            defaultValue={city}
            className="mt-1 max-w-[12rem] rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Semua kota</option>
            {cities.map((cityName) => (
              <option key={cityName} value={cityName}>
                {cityName}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700"
        >
          Terapkan
        </button>
        <Link href="/dashboard/vendors" className="text-sm text-neutral-600 underline underline-offset-4">
          Reset
        </Link>
      </form>

      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          Gagal memuat vendor. Coba muat ulang halaman.
        </p>
      ) : null}

      <VendorsManager vendors={vendors} />

      <nav aria-label="Paginasi vendor" className="flex items-center justify-between gap-3 text-sm">
        <span className="text-neutral-600">
          Halaman {page} dari {totalPages}
        </span>
        <div className="flex gap-2">
          {page > 1 ? (
            <Link
              href={vendorHref({ ...filters, page: page - 1 })}
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-neutral-300 px-3 font-medium text-neutral-700 transition hover:bg-neutral-100"
            >
              Sebelumnya
            </Link>
          ) : (
            <span className="inline-flex min-h-11 items-center justify-center rounded-lg border border-neutral-200 px-3 text-neutral-500">
              Sebelumnya
            </span>
          )}
          {page < totalPages ? (
            <Link
              href={vendorHref({ ...filters, page: page + 1 })}
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-neutral-300 px-3 font-medium text-neutral-700 transition hover:bg-neutral-100"
            >
              Berikutnya
            </Link>
          ) : (
            <span className="inline-flex min-h-11 items-center justify-center rounded-lg border border-neutral-200 px-3 text-neutral-500">
              Berikutnya
            </span>
          )}
        </div>
      </nav>
    </div>
  );
}