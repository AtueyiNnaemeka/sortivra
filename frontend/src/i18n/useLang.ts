import { useTranslation } from "react-i18next";
import { documentLang, localeFor, type Lang } from "./index";

/** Active UI language plus its BCP 47 locale, for Intl formatting. Re-renders on language change. */
export function useLang(): { lang: Lang; locale: string } {
  const { i18n } = useTranslation();
  const lang = documentLang(i18n.resolvedLanguage ?? i18n.language);
  return { lang, locale: localeFor(lang) };
}
