import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildReadinessChecklist,
  isPreviewRecommendedPath,
  previewSectionForPath,
  type ReadinessInput,
} from "../lib/dashboard/workspace-utils";

const ID = "11111111-2222-3333-4444-555555555555";
const BASE = `/dashboard/${ID}`;

const COMPLETE: ReadinessInput = {
  groomNickname: "Rangga",
  brideNickname: "Ayu",
  groomFullName: "Rangga Pratama",
  brideFullName: "Ayu Lestari",
  groomParents: "Sutrisno|Ratna",
  brideParents: "Wirawan|Sari",
  coverPhotoPath: "cover.jpg",
  activeEventsCount: 1,
  mediaCount: 1,
  giftsCount: 0,
  themeConfigured: false,
  status: "active",
  activatedAt: "2026-01-01T00:00:00Z",
  guestCount: 3,
};

describe("isPreviewRecommendedPath", () => {
  it("membuka pratinjau untuk tab konten dan tampilan", () => {
    for (const segment of ["", "/edit", "/events", "/theme", "/media", "/gifts"]) {
      assert.equal(isPreviewRecommendedPath(`${BASE}${segment}`, ID), true, segment);
    }
  });

  it("menutup pratinjau untuk tab operasional lebar", () => {
    for (const segment of ["/guests", "/rsvp", "/wishes", "/team"]) {
      assert.equal(isPreviewRecommendedPath(`${BASE}${segment}`, ID), false, segment);
    }
  });

  it("mengabaikan garis miring di ujung dan path undangan lain", () => {
    assert.equal(isPreviewRecommendedPath(`${BASE}/events/`, ID), true);
    assert.equal(isPreviewRecommendedPath(`${BASE}/guests/`, ID), false);
    assert.equal(isPreviewRecommendedPath(`/dashboard/${ID}x`, ID), false);
    assert.equal(isPreviewRecommendedPath("/dashboard", ID), false);
    assert.equal(isPreviewRecommendedPath("/dashboard/vendors", ID), false);
  });
});

describe("previewSectionForPath", () => {
  it("memetakan tab ke section undangan yang relevan", () => {
    assert.deepEqual(previewSectionForPath(`${BASE}/events`, ID), {
      section: "events",
      skipCover: true,
    });
    assert.deepEqual(previewSectionForPath(`${BASE}/media`, ID), {
      section: "gallery",
      skipCover: true,
    });
    assert.deepEqual(previewSectionForPath(`${BASE}/gifts`, ID), {
      section: "gift",
      skipCover: true,
    });
    assert.deepEqual(previewSectionForPath(`${BASE}/theme`, ID), {
      section: "couple",
      skipCover: true,
    });
    assert.deepEqual(previewSectionForPath(`${BASE}/wishes`, ID), {
      section: "rsvp",
      skipCover: true,
    });
  });

  it("tidak melewati sampul untuk tab lain", () => {
    for (const segment of ["", "/edit", "/guests", "/rsvp", "/team"]) {
      assert.deepEqual(previewSectionForPath(`${BASE}${segment}`, ID), {
        skipCover: false,
      });
    }
  });
});

describe("buildReadinessChecklist", () => {
  it("selalu menghasilkan enam langkah dan persentase yang sesuai", () => {
    const empty = buildReadinessChecklist({
      ...COMPLETE,
      groomFullName: null,
      brideFullName: null,
      groomParents: null,
      brideParents: null,
      coverPhotoPath: null,
      activeEventsCount: 0,
      mediaCount: 0,
      giftsCount: 0,
      themeConfigured: false,
      status: "draft",
      activatedAt: null,
      guestCount: 0,
    });
    assert.equal(empty.totalCount, 6);
    assert.equal(empty.completedCount, 0);
    assert.equal(empty.percent, 0);
    assert.deepEqual(
      empty.items.map((item) => item.key),
      ["couple", "cover", "events", "appearance", "publish", "guests"],
    );
    assert.ok(empty.items.every((item) => !item.done));
  });

  it("menandai semua langkah selesai saat data lengkap dan aktif", () => {
    const done = buildReadinessChecklist(COMPLETE);
    assert.equal(done.completedCount, 6);
    assert.equal(done.percent, 100);
    assert.ok(done.items.every((item) => item.done));
  });

  it("menganggap tema, galeri, atau hadiah masing-masing memenuhi langkah tampilan", () => {
    const base = { ...COMPLETE, themeConfigured: false, mediaCount: 0, giftsCount: 0 };
    assert.equal(
      buildReadinessChecklist(base).items.find((i) => i.key === "appearance")?.done,
      false,
    );
    assert.equal(
      buildReadinessChecklist({ ...base, themeConfigured: true }).items.find(
        (i) => i.key === "appearance",
      )?.done,
      true,
    );
    assert.equal(
      buildReadinessChecklist({ ...base, mediaCount: 2 }).items.find(
        (i) => i.key === "appearance",
      )?.done,
      true,
    );
    assert.equal(
      buildReadinessChecklist({ ...base, giftsCount: 1 }).items.find(
        (i) => i.key === "appearance",
      )?.done,
      true,
    );
  });

  it("publikasi selesai berdasarkan status aktif, bukan activated_at", () => {
    const draft = buildReadinessChecklist({ ...COMPLETE, status: "draft" });
    assert.equal(draft.items.find((i) => i.key === "publish")?.done, false);
    const legacyActive = buildReadinessChecklist({ ...COMPLETE, activatedAt: null });
    assert.equal(legacyActive.items.find((i) => i.key === "publish")?.done, true);
    const half = buildReadinessChecklist({ ...COMPLETE, guestCount: 0 });
    assert.equal(half.completedCount, 5);
    assert.equal(half.percent, 83);
  });

  it("memberi href langsung ke bagian terkait", () => {
    const items = buildReadinessChecklist(COMPLETE).items;
    assert.equal(items.find((i) => i.key === "couple")?.href, "/edit");
    assert.equal(items.find((i) => i.key === "cover")?.href, "/edit#foto-sampul");
    assert.equal(items.find((i) => i.key === "publish")?.href, "/edit#publikasi");
    assert.equal(items.find((i) => i.key === "guests")?.href, "/guests");
  });
});
