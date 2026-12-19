import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // eslint-config-next 16 mengaktifkan aturan React Compiler dari
    // eslint-plugin-react-hooks v7. Pola lama `setState` di dalam effect
    // (sinkronisasi useActionState ke state lokal, interval countdown,
    // IntersectionObserver) ditandai, padahal perilakunya benar dan refaktornya
    // di luar cakupan upgrade ini. Aturan lain tetap aktif.
    rules: {
      "react-hooks/set-state-in-effect": "off",
    },
  },
  globalIgnores([
    "node_modules/**",
    ".next/**",
    ".clone-ui/**",
    "out/**",
    "build/**",
    ".probe-page.js",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
