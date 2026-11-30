import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { pseudo } from "./pseudo";
import { formatCount, formatDateTime, formatMillions, formatMs, parseSalary } from "../lib/format";
import { labelFor, type LabelKind } from "./dataLabels";
import { useLang } from "./useLang";

/** Locale-bound formatters and dataset labels. Re-computed when the language changes. */
export function useFormat() {
  const { t, i18n } = useTranslation("common");
  const inPseudo = i18n.language === "pseudo"; // dev-only ?lang=pseudo: dataset labels are transformed too, to prove they pass through here
  const { lang, locale } = useLang();
  return useMemo(() => {
    const decimal = (value: number, digits = 1) =>
      new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
    const number = (value: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
    return {
      lang,
      locale,
      count: (value: number) => formatCount(value, locale),
      ms: (value: number) => formatMs(value, locale),
      millions: (vnd: number) => formatMillions(vnd, locale),
      dateTime: (iso: string) => formatDateTime(iso, locale),
      decimal,
      /** "30.0 - 40.0 triệu" -> "30–40M VND" (en) or "30–40 triệu VND" (vi); missing salary -> translated "not stated" */
      salary: (raw: string | null | undefined) => {
        const parsed = raw ? parseSalary(raw) : null;
        if (!parsed) return !raw || raw === "Not stated" ? t("jobCard.salaryNotStated") : raw;
        return parsed.max !== null
          ? t("salary.range", { min: number(parsed.min), max: number(parsed.max) })
          : t("salary.single", { value: number(parsed.min) });
      },
      /** million-VND bound for the salary filter chip */
      bound: (vnd: number | null, side: "min" | "max") =>
        vnd === null ? null : side === "min" ? t("salary.from", { value: number(vnd / 1e6) }) : t("salary.upTo", { value: number(vnd / 1e6) }),
      label: (kind: LabelKind, raw: string | null | undefined) => (inPseudo ? pseudo(labelFor(kind, raw, lang)) : labelFor(kind, raw, lang)),
    };
  }, [lang, locale, t, inPseudo]);
}
