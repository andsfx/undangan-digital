"use client";

import Link from "next/link";
import { useState } from "react";
import {
  accentFillColor,
  fieldBorderColor,
  readableAccent,
  themeShell,
} from "@/lib/invitation/contrast";
import { THEME_PRESETS, type ThemePreset } from "@/lib/invitation/themes";

function applyPresetToRoot(preset: ThemePreset): void {
  const root = document.querySelector<HTMLElement>(".inv-root");
  if (!root) return;
  const { colors } = preset;
  root.style.setProperty("--c-bg", colors.bg);
  root.style.setProperty("--c-shell", themeShell(preset.key, colors));
  root.style.setProperty("--c-surface", colors.surface);
  root.style.setProperty("--c-text", colors.text);
  root.style.setProperty("--c-muted", colors.muted);
  root.style.setProperty("--c-accent", colors.accent);
  root.style.setProperty("--c-accent-text", readableAccent(colors));
  root.style.setProperty("--c-accent-fill", accentFillColor(colors));
  root.style.setProperty("--c-field-border", fieldBorderColor(colors));
}

export function DemoThemeBar({ initialThemeKey }: { initialThemeKey: string }) {
  const [activeKey, setActiveKey] = useState(initialThemeKey);

  function handleSelect(preset: ThemePreset) {
    setActiveKey(preset.key);
    applyPresetToRoot(preset);
  }

  return (
    <aside className="inv-demo-bar" aria-label="Coba preset tema demo">
      <span className="inv-demo-bar__tag">Demo tema</span>
      <div className="inv-demo-bar__swatches" role="group" aria-label="Pilih preset warna">
        {THEME_PRESETS.map((preset) => {
          const isActive = preset.key === activeKey;
          return (
            <button
              key={preset.key}
              type="button"
              className={`inv-demo-bar__chip${isActive ? " is-active" : ""}`}
              onClick={() => handleSelect(preset)}
              aria-pressed={isActive}
              title={preset.label}
            >
              <span
                className="inv-demo-bar__dot"
                style={{ backgroundColor: preset.colors.accent, borderColor: preset.colors.bg }}
                aria-hidden="true"
              />
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>
      <Link href="/register" className="inv-demo-bar__cta">
        Pakai tema ini
      </Link>
    </aside>
  );
}
