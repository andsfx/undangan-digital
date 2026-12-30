import Link from "next/link";
import { THEME_PRESETS } from "@/lib/invitation/themes";

export function DemoThemeBar() {
  const preset = THEME_PRESETS[0];

  return (
    <aside className="inv-demo-bar" aria-label="Banner contoh undangan">
      <span className="inv-demo-bar__tag">Demo undangan · {preset.label}</span>
      <Link href="/register" className="inv-demo-bar__cta">
        Pakai tema ini
      </Link>
    </aside>
  );
}
