export interface MapCoordinates {
  lat: number;
  lng: number;
}

interface LocationInput {
  mapsUrl?: string | null;
  mapsLat?: number | null;
  mapsLng?: number | null;
  address?: string | null;
  venueName?: string | null;
}

export interface EventLocation {
  href: string | null;
  embedSrc: string | null;
  coordinates: MapCoordinates | null;
}

export const MAX_MAPS_URL_LENGTH = 4096;

// Exact domains keep short-link expansion confined to Google Maps.
const GOOGLE_DOMAINS = [
  "google.com", "google.co.id", "google.co.uk", "google.com.sg",
  "google.com.my", "google.co.in", "google.com.au", "google.co.jp",
  "google.de", "google.fr", "google.nl", "google.ca",
];
const MAP_HOSTS = new Set(GOOGLE_DOMAINS.flatMap((domain) => [domain, `www.${domain}`, `maps.${domain}`]));

export function isShortMapsUrl(url: URL): boolean {
  return url.hostname === "maps.app.goo.gl" || url.hostname === "goo.gl";
}

export function parseGoogleMapsUrl(raw: string): URL | null {
  if (raw.length > MAX_MAPS_URL_LENGTH || /[\u0000-\u0020\u007f\\]/.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return null;
    if (url.hostname === "maps.app.goo.gl") {
      if (!/^\/[^/]+\/?$/.test(url.pathname)) return null;
    } else if (url.hostname === "goo.gl") {
      if (!/^\/maps\/[^/]+\/?$/.test(url.pathname)) return null;
    } else if (!MAP_HOSTS.has(url.hostname)) {
      return null;
    } else if (!url.hostname.startsWith("maps.") && !/^\/maps(?:\/|$)/.test(url.pathname)) {
      return null;
    }
    url.protocol = "https:";
    return url;
  } catch {
    return null;
  }
}

function coordinates(lat: number | null | undefined, lng: number | null | undefined): MapCoordinates | null {
  return typeof lat === "number" && typeof lng === "number" &&
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng } : null;
}

function queryCoordinates(value: string): MapCoordinates | null {
  const match = value.match(/^\s*(?:loc:)?([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*$/i);
  return match ? coordinates(Number(match[1]), Number(match[2])) : null;
}

function decodePath(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    return value;
  }
}

function mapsQuery(query: string, href?: string): EventLocation {
  const pin = queryCoordinates(query);
  const target = pin ? `${pin.lat},${pin.lng}` : query;
  const params = new URLSearchParams({ q: target, output: "embed" });
  if (pin) params.set("z", "16");
  return {
    href: href ?? `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: target })}`,
    embedSrc: `https://maps.google.com/maps?${params}`,
    coordinates: pin,
  };
}

/** A supplied URL owns the destination; stale manual coordinates never override it. */
export function resolveEventLocation(input: LocationInput): EventLocation {
  const rawUrl = input.mapsUrl?.trim();
  if (rawUrl) {
    const url = parseGoogleMapsUrl(rawUrl);
    if (!url) return { href: null, embedSrc: null, coordinates: null };
    const href = url.href;
    if (isShortMapsUrl(url)) return { href, embedSrc: null, coordinates: null };

    // Shared embed URLs already encode their selected destination in `pb`.
    if (/^\/maps\/embed(?:\/|$)/.test(url.pathname)) {
      return { href, embedSrc: href, coordinates: null };
    }
    // Place IDs take precedence over fallback text or coordinates. Without a
    // resolved place, keep the exact link instead of embedding another location.
    if (["destination_place_id", "query_place_id"].some((key) => url.searchParams.get(key)?.trim())) {
      return { href, embedSrc: null, coordinates: null };
    }
    for (const key of ["destination", "daddr"]) {
      const query = url.searchParams.get(key)?.trim();
      if (query) return mapsQuery(query, href);
    }

    const path = decodePath(url.pathname);
    // Place pins follow !3d/!4d; @lat,lng is often only the camera position.
    const pins = [...path.matchAll(/!3d([+-]?\d+(?:\.\d+)?)!4d([+-]?\d+(?:\.\d+)?)/g)];
    const selected = pins.at(-1);
    if (selected) {
      const pin = coordinates(Number(selected[1]), Number(selected[2]));
      if (pin) return mapsQuery(`${pin.lat},${pin.lng}`, href);
    }
    for (const key of ["query", "q"]) {
      const query = url.searchParams.get(key)?.trim();
      if (query) return mapsQuery(query, href);
    }

    const parts = path.split("/");
    const action = parts[2];
    if (["place", "search", "dir"].includes(action)) {
      const destinations = parts.slice(3).filter((part) => part && !part.startsWith("@") && !part.startsWith("data="));
      const destination = action === "dir" ? destinations.at(-1) : destinations[0];
      if (destination) return mapsQuery(destination, href);
    }
    for (const key of ["ll", "center"]) {
      const pin = queryCoordinates(url.searchParams.get(key) ?? "");
      if (pin) return mapsQuery(`${pin.lat},${pin.lng}`, href);
    }
    const camera = path.match(/@([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)(?:,|$)/);
    if (camera) {
      const pin = coordinates(Number(camera[1]), Number(camera[2]));
      if (pin) return mapsQuery(`${pin.lat},${pin.lng}`, href);
    }
    return { href, embedSrc: null, coordinates: null };
  }

  const pin = coordinates(input.mapsLat, input.mapsLng);
  if (pin) return mapsQuery(`${pin.lat},${pin.lng}`);
  const query = input.address?.trim() || input.venueName?.trim();
  return query ? mapsQuery(query) : { href: null, embedSrc: null, coordinates: null };
}
