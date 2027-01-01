import { isShortMapsUrl, parseGoogleMapsUrl, resolveEventLocation } from "./maps";

export const MAPS_RESOLVE_ERROR = "Tautan pendek Google Maps belum bisa dibaca. Buka tautannya, lalu salin URL lengkap dari browser.";

/** Server-side only: validate every short-link redirect before following it. */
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
        if (![301, 302, 303, 307, 308].includes(response.status)) throw new Error(MAPS_RESOLVE_ERROR);
        const location = response.headers.get("location");
        const next = location ? parseGoogleMapsUrl(new URL(location, url).href) : null;
        if (!next) throw new Error(MAPS_RESOLVE_ERROR);
        url = next;
        if (!isShortMapsUrl(url)) break;
      }
      if (isShortMapsUrl(url)) throw new Error(MAPS_RESOLVE_ERROR);
    } catch {
      throw new Error(MAPS_RESOLVE_ERROR);
    } finally {
      clearTimeout(timer);
    }
  }

  const location = resolveEventLocation({ mapsUrl: url.href });
  return { url: url.href, coordinates: location.coordinates };
}

/** Resolve legacy stored links without requiring a save or making a page fail. */
export async function resolveStoredMapsUrls(urls: (string | null)[]): Promise<(string | null)[]> {
  const pending = new Map<string, Promise<string | null>>();
  return Promise.all(urls.map(async (raw) => {
    const parsed = raw ? parseGoogleMapsUrl(raw.trim()) : null;
    if (!parsed || !isShortMapsUrl(parsed)) return raw;

    let resolution = pending.get(parsed.href);
    if (!resolution) {
      resolution = resolveMapsUrl(parsed.href).then((result) => result.url).catch(() => null);
      pending.set(parsed.href, resolution);
    }
    // Keep the original button usable during a temporary Google/network failure.
    return (await resolution) ?? raw;
  }));
}
