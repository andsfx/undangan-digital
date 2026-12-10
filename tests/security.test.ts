import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { safeNextPath } from "../lib/auth/next-path";
import { detectAudioFormat, detectImageFormat } from "../lib/http/file-signature";
import { getClientIp, hashIp } from "../lib/http/ip";
import { checkRateLimit, resetRateLimitBuckets } from "../lib/http/rate-limit";

function toArrayBuffer(bytes: number[]): ArrayBuffer {
  const arr = new Uint8Array(bytes);
  return arr.buffer;
}

describe("safeNextPath", () => {
  it("menerima path internal yang valid", () => {
    assert.equal(safeNextPath("/dashboard"), "/dashboard");
    assert.equal(safeNextPath("/dashboard/123?tab=rsvp"), "/dashboard/123?tab=rsvp");
  });

  it("menolak open redirect eksternal dan fallback ke /dashboard", () => {
    assert.equal(safeNextPath("https://evil.example"), "/dashboard");
    assert.equal(safeNextPath("//evil.example"), "/dashboard");
    assert.equal(safeNextPath("/\\evil.example"), "/dashboard");
    assert.equal(safeNextPath("javascript:alert(1)"), "/dashboard");
    assert.equal(safeNextPath(null), "/dashboard");
  });
});

describe("detectImageFormat", () => {
  it("mengenali JPEG, PNG, dan WebP asli", () => {
    assert.deepEqual(detectImageFormat(toArrayBuffer([0xff, 0xd8, 0xff, 0xe0, 0x00])), {
      ext: "jpg",
      mime: "image/jpeg",
    });
    assert.deepEqual(
      detectImageFormat(toArrayBuffer([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])),
      { ext: "png", mime: "image/png" },
    );
    const webp = Array.from(Buffer.from("RIFF\x00\x00\x00\x00WEBP"));
    assert.deepEqual(detectImageFormat(toArrayBuffer(webp)), {
      ext: "webp",
      mime: "image/webp",
    });
  });

  it("menolak file HTML/SVG yang menyamar sebagai gambar", () => {
    const svg = Array.from(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"));
    assert.equal(detectImageFormat(toArrayBuffer(svg)), null);
    const html = Array.from(Buffer.from("<!DOCTYPE html><script>alert(1)</script>"));
    assert.equal(detectImageFormat(toArrayBuffer(html)), null);
  });
});

describe("detectAudioFormat", () => {
  it("mengenali MP3 (ID3 & sync), OGG, WAV, M4A, dan WebM", () => {
    assert.deepEqual(detectAudioFormat(toArrayBuffer(Array.from(Buffer.from("ID3\x04\x00")))), {
      ext: "mp3",
      mime: "audio/mpeg",
    });
    assert.deepEqual(detectAudioFormat(toArrayBuffer([0xff, 0xfb, 0x90, 0x00])), {
      ext: "mp3",
      mime: "audio/mpeg",
    });
    assert.deepEqual(detectAudioFormat(toArrayBuffer(Array.from(Buffer.from("OggS\x00\x02")))), {
      ext: "ogg",
      mime: "audio/ogg",
    });
    assert.deepEqual(
      detectAudioFormat(toArrayBuffer(Array.from(Buffer.from("RIFF\x00\x00\x00\x00WAVE")))),
      { ext: "wav", mime: "audio/wav" },
    );
    assert.deepEqual(
      detectAudioFormat(toArrayBuffer(Array.from(Buffer.from("\x00\x00\x00\x20ftypM4A ")))),
      { ext: "m4a", mime: "audio/mp4" },
    );
    assert.deepEqual(detectAudioFormat(toArrayBuffer([0x1a, 0x45, 0xdf, 0xa3, 0x01])), {
      ext: "webm",
      mime: "audio/webm",
    });
  });

  it("menolak konten non-audio", () => {
    assert.equal(detectAudioFormat(toArrayBuffer(Array.from(Buffer.from("console.log(1)")))), null);
  });
});

describe("getClientIp & hashIp", () => {
  it("memprioritaskan x-vercel-forwarded-for di atas x-forwarded-for", () => {
    const fakeRequest = {
      headers: new Headers({
        "x-forwarded-for": "1.2.3.4",
        "x-vercel-forwarded-for": "203.0.113.9, 10.0.0.1",
      }),
    } as Parameters<typeof getClientIp>[0];

    assert.equal(getClientIp(fakeRequest), "203.0.113.9");
  });

  it("menghasilkan hash SHA-256 deterministik dengan salt", () => {
    const a = hashIp("203.0.113.9", "secret-salt-value");
    const b = hashIp("203.0.113.9", "secret-salt-value");
    const c = hashIp("203.0.113.9", "other-salt-value");
    assert.equal(a.length, 64);
    assert.equal(a, b);
    assert.notEqual(a, c);
  });
});

describe("checkRateLimit", () => {
  it("memblokir setelah mencapai batas pada jendela aktif", () => {
    resetRateLimitBuckets();
    const first = checkRateLimit({ key: "test:1", limit: 2, windowMs: 60_000 });
    const second = checkRateLimit({ key: "test:1", limit: 2, windowMs: 60_000 });
    const third = checkRateLimit({ key: "test:1", limit: 2, windowMs: 60_000 });

    assert.equal(first.allowed, true);
    assert.equal(first.remaining, 1);
    assert.equal(second.allowed, true);
    assert.equal(second.remaining, 0);
    assert.equal(third.allowed, false);
    assert.ok(third.retryAfterMs > 0);
  });
});
