import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // I10/I11 architecture gate (S02-T09): presentation never touches Dexie.
    // Components consume IExpenseRepository via StorageProvider context, or
    // the reactive hooks from services/storage/live.ts — nothing else.
    files: ["src/components/**", "src/app/**"],
    ignores: [
      // Composition root (S03-T01) + component-test fixtures, which seed the
      // real engine directly by design.
      "src/components/providers/StorageProvider.tsx",
      "src/components/**/*.test.ts",
      "src/components/**/*.test.tsx",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "dexie",
                "dexie-react-hooks",
                "@/services/storage/DexieDatabase",
                "@/services/storage/DexieRepository",
              ],
              message:
                "I10/I11: UI consumes the repository contract (StorageProvider) or services/storage/live.ts hooks — never Dexie internals.",
            },
          ],
        },
      ],
    },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "public/**",
      "next-env.d.ts",
      ".size-limit-work/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
];

export default eslintConfig;
