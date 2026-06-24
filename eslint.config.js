import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
      // PR #9: Prevent Supabase runtime imports in src/ (type imports are allowed)
      "no-restricted-imports": ["error", {
        "paths": [{
          "name": "@/integrations/supabase/client",
          "importNames": ["supabase", "createClient"],
          "message": "PR #9: Supabase runtime usage is DISABLED. Use Laravel API instead. Type imports from '@/integrations/supabase/types' are allowed."
        }, {
          "name": "@supabase/supabase-js",
          "message": "PR #9: Supabase runtime usage is DISABLED. Use Laravel API instead."
        }],
        "patterns": [{
          "group": ["**/supabase/client"],
          "message": "PR #9: Supabase runtime usage is DISABLED. Use Laravel API instead. Type imports from '@/integrations/supabase/types' are allowed."
        }]
      }],
    },
  },
);
