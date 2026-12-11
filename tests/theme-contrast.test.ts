import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { themeContrastIssues } from "../lib/invitation/contrast";
import { THEME_PRESETS, themePreset } from "../lib/invitation/themes";
import { defaultDesignTokens, designTokensSchema } from "../lib/invitation/types";

describe("kontras preset yang disimpan editor", () => {
  for (const preset of THEME_PRESETS) {
    it(`${preset.label} dapat disimpan tanpa mengubah warna`, () => {
      assert.deepEqual(themeContrastIssues(preset.colors), []);
    });
  }

  it("fallback token Paper Teal lolos validasi untuk pengaturan tanpa warna kustom", () => {
    for (const raw of [{}, { colors: {} }, null]) {
      const colors = designTokensSchema.parse(raw).colors;
      assert.deepEqual(colors, themePreset("editorial-ivory").colors);
      assert.deepEqual(themeContrastIssues(colors), []);
    }
    assert.deepEqual(themeContrastIssues(defaultDesignTokens.colors), []);
  });

  it("tetap menolak teks sekunder kustom yang kurang kontras", () => {
    const issues = themeContrastIssues({ ...themePreset("editorial-ivory").colors, muted: "#7d827e" });
    assert.equal(issues.length, 2);
    assert.ok(issues.every((issue) => issue.field === "muted" && issue.ratio < 4.5));
  });
});
