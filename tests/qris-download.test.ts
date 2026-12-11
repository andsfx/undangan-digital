import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectImageFormat } from "../lib/http/file-signature";

// Simpan QR memakai signature, bukan ekstensi URL signed atau nama file unggahan.
describe("format asli unduhan QRIS", () => {
  it("memilih ekstensi JPEG, PNG, dan WebP dari byte file", () => {
    const images = [
      { bytes: [0xff, 0xd8, 0xff, 0xe0], mime: "image/jpeg", ext: "jpg" },
      { bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], mime: "image/png", ext: "png" },
      { bytes: [0x52, 0x49, 0x46, 0x46, 0x20, 0, 0, 0, 0x57, 0x45, 0x42, 0x50], mime: "image/webp", ext: "webp" },
    ];
    for (const { bytes, mime, ext } of images) {
      assert.deepEqual(detectImageFormat(new Uint8Array(bytes).buffer), { mime, ext });
    }
  });

  it("menolak halaman error atau SVG yang diterima sebagai respons gambar", () => {
    for (const text of ["<!doctype html>", "<svg xmlns='http://www.w3.org/2000/svg'>", ""]) {
      assert.equal(detectImageFormat(new TextEncoder().encode(text).buffer), null);
    }
  });
});
