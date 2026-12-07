import { useTranslation } from "react-i18next";
import { isMapped, machineLabel } from "../i18n/dataLabels";
import { detectLang } from "../i18n/text";
import { useFormat } from "../i18n/useFormat";

/**
 * A job title or skill name from the dataset, shown in the interface language when a label exists.
 * Machine-translated labels carry the original as a tooltip, and the lang attribute always matches the text shown.
 */
export function DataText({ kind, value, fallbackEn }: { kind: "title" | "skill"; value: string; fallbackEn?: string }) {
  const { t } = useTranslation("common");
  const format = useFormat();
  const label = format.lang === "en" && fallbackEn && !machineLabel(kind, value) ? fallbackEn : format.label(kind, value);
  const translated = label !== value.trim();
  const machine = translated && !(kind === "skill" && isMapped("skill", value));
  return (
    <span lang={translated ? format.lang : detectLang(value)} title={machine ? t("machineLabel", { original: value }) : undefined}>
      {label}
    </span>
  );
}
