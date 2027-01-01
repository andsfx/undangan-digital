import { MAPS_RESOLVE_ERROR as RESOLVE_ERROR, resolveMapsUrl } from "@/lib/invitation/resolve-maps-url";

export { resolveMapsUrl } from "@/lib/invitation/resolve-maps-url";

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
