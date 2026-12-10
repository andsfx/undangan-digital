/**
 * Validasi magic bytes untuk file unggahan gambar dan audio.
 *
 * Header `file.type` dari browser mudah dipalsukan; fungsi ini memeriksa
 * signature byte awal isi file agar hanya format yang diizinkan yang masuk
 * ke Supabase Storage.
 */

export interface DetectedFileFormat {
  ext: string;
  mime: string;
}

function startsWithBytes(bytes: Uint8Array, prefix: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + prefix.length) return false;
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[offset + i] !== prefix[i]) return false;
  }
  return true;
}

function matchesAscii(bytes: Uint8Array, text: string, offset = 0): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

/**
 * Mendeteksi format gambar yang didukung (JPEG, PNG, WebP) dari magic bytes.
 * Mengembalikan `null` jika signature tidak cocok.
 */
export function detectImageFormat(buffer: ArrayBuffer): DetectedFileFormat | null {
  const bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 16));

  // JPEG: FF D8 FF
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return { ext: "jpg", mime: "image/jpeg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { ext: "png", mime: "image/png" };
  }

  // WebP: "RIFF" .... "WEBP"
  if (matchesAscii(bytes, "RIFF", 0) && matchesAscii(bytes, "WEBP", 8)) {
    return { ext: "webp", mime: "image/webp" };
  }

  return null;
}

/**
 * Mendeteksi format audio yang didukung (MP3, M4A/MP4, OGG, WAV, WebM) dari
 * magic bytes. Mengembalikan `null` jika signature tidak cocok.
 */
export function detectAudioFormat(buffer: ArrayBuffer): DetectedFileFormat | null {
  const bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 16));

  // MP3 dengan tag ID3
  if (matchesAscii(bytes, "ID3", 0)) {
    return { ext: "mp3", mime: "audio/mpeg" };
  }

  // MP3 frame sync (MPEG1/2 Layer III: FF FB, FF F3, FF F2, FF E3)
  if (
    bytes.length >= 2 &&
    bytes[0] === 0xff &&
    (bytes[1] === 0xfb || bytes[1] === 0xf3 || bytes[1] === 0xf2 || bytes[1] === 0xe3)
  ) {
    return { ext: "mp3", mime: "audio/mpeg" };
  }

  // OGG: "OggS"
  if (matchesAscii(bytes, "OggS", 0)) {
    return { ext: "ogg", mime: "audio/ogg" };
  }

  // WAV: "RIFF" .... "WAVE"
  if (matchesAscii(bytes, "RIFF", 0) && matchesAscii(bytes, "WAVE", 8)) {
    return { ext: "wav", mime: "audio/wav" };
  }

  // M4A / MP4 audio: "ftyp" pada offset 4
  if (matchesAscii(bytes, "ftyp", 4)) {
    return { ext: "m4a", mime: "audio/mp4" };
  }

  // WebM / Matroska audio: 1A 45 DF A3
  if (startsWithBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    return { ext: "webm", mime: "audio/webm" };
  }

  return null;
}
