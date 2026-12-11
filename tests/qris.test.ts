import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isInvitationQrisPath, MAX_QRIS_BYTES, qrisExtensionForMime, qrisFileError } from "../lib/invitation/qris";

const invitationId = "11111111-1111-1111-1111-111111111111";
const otherId = "22222222-2222-2222-2222-222222222222";
const objectId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

describe("scope objek QRIS", () => {
  it("hanya mengizinkan objek QRIS milik undangan yang dimuat", () => {
    for (const ext of ["jpg", "png", "webp"]) {
      assert.equal(isInvitationQrisPath(`${invitationId}/qris/${objectId}.${ext}`, invitationId), true);
    }
    for (const path of [
      null,
      `${otherId}/qris/${objectId}.png`,
      `${invitationId}/gallery/${objectId}.png`,
      `${invitationId}/qris/../${objectId}.png`,
      `${invitationId}/qris/%2e%2e/${objectId}.png`,
      `${invitationId}/qris/${objectId}.svg`,
      `${invitationId}/qris/${objectId}.png?download=1`,
      `${invitationId}/qris/${objectId}.png/extra`,
      `${invitationId}/qris/${objectId}.png\n`,
      `${invitationId}/qris/${objectId}.png\r\n`,
    ]) {
      assert.equal(isInvitationQrisPath(path, invitationId), false, String(path));
    }
  });
});

describe("validasi file QRIS", () => {
  it("menerima batas 2 MB tetapi menolak file kosong atau melebihi batas", () => {
    assert.equal(qrisFileError({ size: MAX_QRIS_BYTES, type: "image/png" }), null);
    assert.notEqual(qrisFileError({ size: MAX_QRIS_BYTES + 1, type: "image/png" }), null);
    assert.notEqual(qrisFileError({ size: 0, type: "image/png" }), null);
  });

  it("mempertahankan ekstensi format asli dan menolak MIME selain gambar yang diizinkan", () => {
    assert.equal(qrisExtensionForMime("image/jpeg"), "jpg");
    assert.equal(qrisExtensionForMime("image/png"), "png");
    assert.equal(qrisExtensionForMime("image/webp"), "webp");
    for (const type of ["image/svg+xml", "text/html", "application/octet-stream", "", "toString", "__proto__"]) {
      assert.equal(qrisExtensionForMime(type), null);
      assert.notEqual(qrisFileError({ size: 64, type }), null);
    }
  });
});
