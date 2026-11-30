import { ApiError } from "../api/client";
import i18n from "./index";

const CODES = ["VALIDATION_ERROR", "FILE_TOO_LARGE", "RATE_LIMITED", "INDEX_NOT_READY", "INTERNAL_ERROR", "NOT_FOUND", "BAD_REQUEST", "NETWORK", "TRANSLATION_UNAVAILABLE"] as const;
type KnownCode = (typeof CODES)[number];
const FIELDS = ["skills", "experience_years", "target_roles", "preferred_locations", "preferred_work_modes", "summary", "k", "filters", "body"] as const;
type KnownField = (typeof FIELDS)[number];

const isCode = (code: string): code is KnownCode => (CODES as readonly string[]).includes(code);
const fieldOf = (path: string): KnownField | null => {
  const segment = path.split(".").find((part) => (FIELDS as readonly string[]).includes(part));
  return (segment as KnownField | undefined) ?? null;
};

/**
 * Message for an API failure, chosen by the envelope's `code`. The backend's English `message` is never shown.
 * Validation errors add one translated "check this field" hint per offending field. Call it while rendering
 * (inside a component that uses useTranslation) so it follows the active language.
 */
export function errorMessage(error: unknown): string {
  const code = error instanceof ApiError ? error.code : "UNKNOWN";
  const base = isCode(code) ? i18n.t(`errors:codes.${code}`) : i18n.t("errors:codes.UNKNOWN");
  if (error instanceof ApiError && code === "VALIDATION_ERROR" && error.fields.length) {
    const hints = [...new Set(error.fields.map((issue) => fieldOf(issue.field)).filter((f): f is KnownField => f !== null))].map((field) =>
      i18n.t("errors:fieldIssue", { field: i18n.t(`errors:fields.${field}`) }),
    );
    return [base, ...hints].join(" ");
  }
  return base;
}

export const isNotFound = (error: unknown) => error instanceof ApiError && error.code === "NOT_FOUND";
