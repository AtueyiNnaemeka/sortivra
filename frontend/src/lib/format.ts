const number = new Intl.NumberFormat("en-GB");

export const formatCount = (value: number) => number.format(value);

export const percent = (score: number) => Math.round(Math.max(0, Math.min(1, score)) * 100);

/** Facet values arrive as lowercase text or slugs ("công_nghệ_thông_tin_kỹ_thuật_số"); show them as readable labels. */
export function label(value: string | null | undefined): string {
  if (!value) return "";
  const text = value.replace(/_/g, " ").trim();
  return text.charAt(0).toLocaleUpperCase("vi") + text.slice(1);
}

export function titleCase(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .split(/(\s+|,\s*)/)
    .map((part) => (part.trim() ? part.charAt(0).toLocaleUpperCase("vi") + part.slice(1) : part))
    .join("");
}

/** VND amounts are shown in millions ("triệu"), as Vietnamese job ads do. */
export function millions(vnd: number | null | undefined): string {
  if (vnd == null) return "";
  const m = vnd / 1_000_000;
  return `${m >= 10 ? Math.round(m) : m.toFixed(1).replace(/\.0$/, "")}M`;
}

export function ms(value: number): string {
  if (value < 1) return `${value.toFixed(2)} ms`;
  if (value < 10) return `${value.toFixed(1)} ms`;
  return `${Math.round(value)} ms`;
}

export function salaryText(salary: string): string {
  return salary === "Not stated" ? "Salary not stated" : salary.replace("triệu", "M VND");
}
