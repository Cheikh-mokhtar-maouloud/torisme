import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Generic CRUD helpers and the schema-driven admin forms work with dynamic documents
      "@typescript-eslint/no-explicit-any": "off",
      // Data loading on mount/when filters change is intentional in the dashboard
      "react-hooks/set-state-in-effect": "warn",
      // Full reload after login/logout is intended (resets the session state)
      "@next/next/no-location-assign-relative-destination": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
