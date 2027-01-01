import { isShortMapsUrl, parseGoogleMapsUrl, resolveEventLocation } from "@/lib/invitation/maps";

const RESOLVE_ERROR = "Tautan pendek Google Maps belum bisa dibaca. Buka tautannya, lalu salin URL lengkap dari browser.";

/** Only fetch Google Maps short URLs, checking every redirect before following it. */
export async function resolveMapsUrl(raw: string) {
  const parsedUrl = parseGoogleMapsUrl(raw);
  if (!parsedUrl) throw new Error("Gunakan tautan Google Maps yang valid.");
  let url: URL = parsedUrl;

  if (isShortMapsUrl(url)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      for (let hop = 0; hop < 5; hop += 1) {
        const response = await fetch(url, {
          method: "GET", redirect: "manual", cache: "no-store", signal: controller.signal,
        });
        await response.body?.cancel();
        if (![301, 302, 303, 307, 308].includes(response.status)) throw new Error(RESOLVE_ERROR);
        const location = response.headers.get("location");
        const next = location ? parseGoogleMapsUrl(new URL(location, url).href) : null;
        if (!next) throw new Error(RESOLVE_ERROR);
        url = next;
        if (!isShortMapsUrl(url)) break;
      }
      if (isShortMapsUrl(url)) throw new Error(RESOLVE_ERROR);
    } catch {
      throw new Error(RESOLVE_ERROR);
    } finally {
      clearTimeout(timer);
    }
  }

  const location = resolveEventLocation({ mapsUrl: url.href });
  return { url: url.href, coordinates: location.coordinates };
}

export async function resolveEventMapFields(rawUrl: string, rawLat: string, rawLng: string) {
  const mapsUrl = rawUrl.trim();
  const fieldErrors: Record<string, string> = {};
  let mapsLat: number | null = null;
  let mapsLng: number | null = null;
  if (mapsUrl) {
    try {
      const resolved = await resolveMapsUrl(mapsUrl);
      return { mapsUrl: resolved.url, mapsLat: resolved.coordinates?.lat ?? null, mapsLng: resolved.coordinates?.lng ?? null, fieldErrors };
    } catch (error) {
      fieldErrors.maps_url = error instanceof Error ? error.message : RESOLVE_ERROR;
    }
  } else {
    const lat = rawLat.trim();
    const lng = rawLng.trim();
    if (lat) {
      mapsLat = Number(lat);
      if (!Number.isFinite(mapsLat) || Math.abs(mapsLat) > 90) fieldErrors.maps_lat = "Lintang harus antara -90 dan 90.";
    }
    if (lng) {
      mapsLng = Number(lng);
      if (!Number.isFinite(mapsLng) || Math.abs(mapsLng) > 180) fieldErrors.maps_lng = "Bujur harus antara -180 dan 180.";
    }
    if (Boolean(lat) !== Boolean(lng)) fieldErrors.maps_lng = "Isi lintang dan bujur sekaligus.";
  }
  return { mapsUrl: mapsUrl || null, mapsLat, mapsLng, fieldErrors };
}
