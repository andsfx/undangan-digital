/**
 * Kompresi foto di browser sebelum dikirim ke Server Action.
 *
 * Foto kamera HP 5–12 MB tidak muat di batas body Vercel ~4,5 MB. Resize ke
 * sisi terpanjang 1600 px dan encode WebP quality 0.82 biasanya menghasilkan
 * 200–600 KB tanpa perbedaan yang terlihat di halaman undangan.
 *
 * QRIS memakai mode `lossless`: ukuran maksimal 1200 px dan PNG agar pola
 * modul QR tetap tajam saat dipindai aplikasi bank/e-wallet.
 */

export interface CompressImageOptions {
  /** Sisi terpanjang setelah resize. 0 berarti tanpa resize. */
  maxDimension: number;
  /** Kualitas WebP/JPEG awal (0–1). */
  quality?: number;
  /** Target ukuran akhir; bila masih lebih besar, kualitas diturunkan. */
  maxBytes?: number;
  /** QRIS: PNG (lossless) dan tanpa penurunan kualitas agresif. */
  lossless?: boolean;
}

export interface PreparedImage {
  file: File;
  width: number;
  height: number;
  originalBytes: number;
  compressed: boolean;
}

/** Dimensi proporsional setelah dibatasi sisi terpanjangnya. */
export function fitWithin(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number; scale: number } {
  const longest = Math.max(width, height);
  if (maxDimension <= 0 || longest <= maxDimension) {
    return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)), scale: 1 };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scale,
  };
}

async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      // Safari lama / format yang tidak didukung createImageBitmap.
    }
  }

  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Foto tidak bisa dibaca browser ini."));
    };
    image.src = url;
  });
}

function imageSize(image: ImageBitmap | HTMLImageElement): { width: number; height: number } {
  if (image instanceof HTMLImageElement) {
    return { width: image.naturalWidth, height: image.naturalHeight };
  }
  return { width: image.width, height: image.height };
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality));
}

function extensionForMime(type: string): string {
  if (type === "image/png") return "png";
  if (type === "image/jpeg") return "jpg";
  return "webp";
}

/**
 * Resize + encode foto. Mengembalikan file asli bila sudah cukup kecil dan
 * tidak perlu di-resize; angka dimensi tetap dikembalikan untuk `next/image`.
 */
export async function compressImageFile(
  file: File,
  options: CompressImageOptions,
): Promise<PreparedImage> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Format foto harus JPG, PNG, atau WebP.");
  }

  const targetBytes = options.maxBytes ?? 1024 * 1024;
  const decoded = await decodeImage(file);
  const original = imageSize(decoded);
  if (original.width <= 0 || original.height <= 0) {
    if (typeof ImageBitmap !== "undefined" && decoded instanceof ImageBitmap) decoded.close();
    throw new Error("Foto tidak memiliki dimensi yang valid.");
  }

  const initial = fitWithin(original.width, original.height, options.maxDimension);
  const needsResize = initial.scale < 1;
  const needsShrink = file.size > targetBytes;
  if (!needsResize && !needsShrink) {
    if (typeof ImageBitmap !== "undefined" && decoded instanceof ImageBitmap) decoded.close();
    return {
      file,
      width: original.width,
      height: original.height,
      originalBytes: file.size,
      compressed: false,
    };
  }

  const canvas = document.createElement("canvas");
  let width = initial.width;
  let height = initial.height;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    if (typeof ImageBitmap !== "undefined" && decoded instanceof ImageBitmap) decoded.close();
    throw new Error("Browser ini tidak mendukung kompresi foto.");
  }

  const draw = () => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(decoded, 0, 0, canvas.width, canvas.height);
  };

  draw();
  if (typeof ImageBitmap !== "undefined" && decoded instanceof ImageBitmap) decoded.close();

  const preferredType = options.lossless ? "image/png" : "image/webp";
  let quality = options.quality ?? 0.82;
  let blob = await encodeCanvas(canvas, preferredType, quality);

  if (!blob && preferredType === "image/webp") {
    // Browser lama tidak bisa encode WebP: JPEG tetap jauh lebih kecil dari foto asli.
    blob = await encodeCanvas(canvas, "image/jpeg", quality);
  }
  if (!blob) {
    throw new Error("Kompresi foto gagal di browser ini. Coba unggah foto lain.");
  }

  if (!options.lossless) {
    while (blob.size > targetBytes && quality > 0.55) {
      quality = Math.max(0.55, quality - 0.1);
      const next = await encodeCanvas(canvas, blob.type, quality);
      if (!next) break;
      blob = next;
    }

    // Foto sangat besar tetap bisa > target pada kualitas minimum: perkecil.
    let shrinkScale = 1;
    while (blob.size > targetBytes && Math.max(width, height) * shrinkScale > 640) {
      shrinkScale *= 0.8;
      canvas.width = Math.max(1, Math.round(width * shrinkScale));
      canvas.height = Math.max(1, Math.round(height * shrinkScale));
      draw();
      const next = await encodeCanvas(canvas, blob.type, quality);
      if (!next) break;
      blob = next;
    }
    width = canvas.width;
    height = canvas.height;
  } else if (blob.size > targetBytes && blob.type === "image/png") {
    // PNG kebesaran untuk QRIS: WebP kualitas tinggi masih mempertahankan tepi modul.
    const next = await encodeCanvas(canvas, "image/webp", 0.95);
    if (next) blob = next;
  }

  // Hanya kembalikan file asli bila memang tidak perlu di-resize. Foto
  // 4000 px yang sudah kecil tetap harus dipotong ke batas 1600/1200 px.
  if (!needsResize && blob.size >= file.size && file.size <= targetBytes) {
    return {
      file,
      width: original.width,
      height: original.height,
      originalBytes: file.size,
      compressed: false,
    };
  }

  const base = file.name.replace(/\.[^.]+$/, "") || "foto";
  const compressedFile = new File([blob], `${base}.${extensionForMime(blob.type)}`, {
    type: blob.type,
    lastModified: Date.now(),
  });

  return {
    file: compressedFile,
    width,
    height,
    originalBytes: file.size,
    compressed: true,
  };
}

export const PHOTO_UPLOAD_OPTIONS: CompressImageOptions = {
  maxDimension: 1600,
  quality: 0.82,
  maxBytes: 1024 * 1024,
};

export const QRIS_UPLOAD_OPTIONS: CompressImageOptions = {
  maxDimension: 1200,
  quality: 0.95,
  maxBytes: 2 * 1024 * 1024,
  lossless: true,
};
