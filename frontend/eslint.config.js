import i18next from "eslint-plugin-i18next";
import tseslint from "typescript-eslint";

// The only lint rule here is the i18n one: no user-visible string literals in JSX (text or accessible attributes).
export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**", "e2e/**", "scripts/**", "src/test/**", "src/**/*.test.*", "src/i18n/locales/**"] },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { i18next },
    rules: {
      "i18next/no-literal-string": [
        "error",
        {
          mode: "jsx-only",
          "jsx-attributes": {
            include: ["aria-label", "aria-description", "aria-placeholder", "aria-roledescription", "aria-valuetext", "placeholder", "title", "alt", "label"],
          },
          // symbols, numbers and separators are not translatable text
          words: { exclude: ["^[\\s0-9!-/:-@\\[-`{-~·–—…×→+]*$"] },
          // calls whose string arguments are data keys, not UI text
          callees: { exclude: ["i18n(ext)?", "t", "register", "format\\..*", "join", "getElementById", "require", "useTranslation", "Trans"] },
        },
      ],
    },
  },
);
