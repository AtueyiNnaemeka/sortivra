// Locale-aware formatting. Every function takes the locale explicitly so it can be unit tested.

export const formatCount = (value: number, locale: string) => new Intl.NumberFormat(locale).format(value);

export const percent = (score: number) => Math.round(Math.max(0, Math.min(1, score)) * 100);

/** "0.03 ms", "8.4 ms", "84 ms": locale decimal mark, with the unit symbol (Intl would spell it "mili giây" in Vietnamese). */
export function formatMs(value: number, locale: string): string {
  const digits = value < 1 ? 2 : value < 10 ? 1 : 0;
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  return `${number}\u00a0ms`;
}

/** Million-VND amounts as a bare number: 7.5 -> "7.5" (en) / "7,5" (vi). */
export function formatMillions(vnd: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(vnd / 1_000_000);
}

export function formatDateTime(iso: string, locale: string): string {
  const date = new Date(iso.includes("T") || iso.endsWith("Z") ? iso : `${iso.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? iso : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export type SalaryRange = { min: number; max: number | null };

/** The API sends salary as text such as "30.0 - 40.0 triệu" or "Not stated". Returns the numbers (in million VND) or null. */
export function parseSalary(raw: string): SalaryRange | null {
  const match = /^\s*([\d.,]+)\s*(?:[-–]\s*([\d.,]+))?\s*triệu\s*$/i.exec(raw);
  if (!match) return null;
  const min = Number.parseFloat(match[1].replace(",", "."));
  const max = match[2] ? Number.parseFloat(match[2].replace(",", ".")) : null;
  return Number.isFinite(min) ? { min, max: max !== null && Number.isFinite(max) ? max : null } : null;
}
