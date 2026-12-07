import { defineConfig, globalIgnores } from "eslint/config";
import expo from "eslint-config-expo/flat.js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["**/node_modules/", ".verify/", "**/dist/", "docs/adr/evidencia/", "apps/mobile/.expo/", "apps/mobile/android/", "apps/mobile/ios/"]),
  tseslint.configs.recommended,
  { files: ["apps/mobile/**"], extends: [expo] },
  { files: ["scripts/**/*.mjs", "e2e/**"], languageOptions: { globals: globals.node } },
  {
    files: ["apps/mobile/metro.config.js"],
    languageOptions: { sourceType: "commonjs", globals: globals.node },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
]);
