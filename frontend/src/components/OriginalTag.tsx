import { useTranslation } from "react-i18next";
import { detectLang } from "../i18n/text";
import { useLang } from "../i18n/useLang";
import styles from "./OriginalTag.module.css";

/** Small tag shown when the ad text is in a different language from the interface ("Original ad in Vietnamese"). */
export function OriginalTag({ text }: { text: string | null | undefined }) {
  const { t } = useTranslation("common");
  const { lang } = useLang();
  const original = detectLang(text);
  if (!text || original === lang) return null;
  return <span className={styles.tag}>{t("originalAd", { language: t(`langName.${original}`) })}</span>;
}
