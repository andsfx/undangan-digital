import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  defaultBody,
  defaultWhatsappTemplates,
  parseWhatsappTemplates,
  presetForCategory,
  renderTemplate,
} from "../lib/dashboard/whatsapp";

describe("renderTemplate", () => {
  it("mengisi semua placeholder yang dikenal", () => {
    assert.equal(
      renderTemplate("Halo {nama}, ke {acara} untuk {kursi}. {link}", {
        nama: "Budi",
        acara: "Resepsi",
        kursi: "2 orang",
        link: "https://contoh.id/u/budi",
      }),
      "Halo Budi, ke Resepsi untuk 2 orang. https://contoh.id/u/budi",
    );
  });

  it("membiarkan token tak dikenal apa adanya", () => {
    assert.equal(renderTemplate("Hai {nama} {salah}", { nama: "Budi" }), "Hai Budi {salah}");
  });

  it("tidak mengganti kurung kurawal yang bukan placeholder", () => {
    assert.equal(renderTemplate("undangan {Nama} {}", { nama: "Budi" }), "undangan {Nama} {}");
  });
});

describe("parseWhatsappTemplates", () => {
  it("memakai default untuk nilai kosong atau rusak", () => {
    assert.deepEqual(parseWhatsappTemplates(null), defaultWhatsappTemplates());
    assert.deepEqual(parseWhatsappTemplates([]), defaultWhatsappTemplates());
    assert.deepEqual(parseWhatsappTemplates("teks"), defaultWhatsappTemplates());
  });

  it("mempertahankan preset tersimpan dan melengkapi body yang hilang", () => {
    const parsed = parseWhatsappTemplates({
      preset: "santai-teman",
      bodies: { "santai-teman": "Hai {nama}, buka {link}" },
    });
    assert.equal(parsed.preset, "santai-teman");
    assert.equal(parsed.bodies["santai-teman"], "Hai {nama}, buka {link}");
    assert.equal(parsed.bodies["formal-keluarga"], defaultBody("formal-keluarga"));
  });

  it("mengabaikan preset tidak dikenal", () => {
    const parsed = parseWhatsappTemplates({ preset: "gaul", bodies: {} });
    assert.equal(parsed.preset, "formal-keluarga");
  });

  it("memotong body yang melebihi batas", () => {
    const long = "a".repeat(1500);
    const parsed = parseWhatsappTemplates({ bodies: { "formal-keluarga": long } });
    assert.equal(parsed.bodies["formal-keluarga"].length, 1000);
  });
});

describe("presetForCategory", () => {
  it("memilih nada bicara sesuai kategori tamu", () => {
    assert.equal(presetForCategory("keluarga", "santai-teman"), "formal-keluarga");
    assert.equal(presetForCategory("teman", "formal-keluarga"), "santai-teman");
    assert.equal(presetForCategory("kantor", "formal-keluarga"), "rekan-kantor");
  });

  it("memakai pilihan tersimpan untuk kategori lain", () => {
    for (const category of ["tetangga", "vip", "lainnya"]) {
      assert.equal(presetForCategory(category, "rekan-kantor"), "rekan-kantor");
    }
  });
});
