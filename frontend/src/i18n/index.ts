import i18n from "i18next";
import resourcesToBackend from "i18next-resources-to-backend";
import { initReactI18next } from "react-i18next";
import { pseudo } from "./pseudo";

export const LANGS = ["en", "vi"] as const;
export type Lang = (typeof LANGS)[number];
export const STORAGE_KEY = "sortivra.lang";
export const NAMESPACES = [
  "common", "landing", "start", "results", "job", "insights", "howItWorks", "filters", "errors", "states",
] as const;
export type Namespace = (typeof NAMESPACES)[number];

const isLang = (value: unknown): value is Lang => value === "en" || value === "vi";
const PSEUDO = "pseudo";

export type Detection = { lang: Lang | typeof PSEUDO; fromUrl: boolean };

function readStored(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // storage can be blocked (private mode, site settings)
  }
}
function writeStored(lang: Lang) {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignore: the choice still applies for this page view */
  }
}

/** Precedence: ?lang=vi|en, then the stored choice, then the browser language, then English. */
export function detectLanguage(
  search: string = window.location.search,
  stored: string | null = readStored(),
  browser: string = navigator.language ?? "",
): Detection {
  const param = new URLSearchParams(search).get("lang");
  if (isLang(param)) return { lang: param, fromUrl: true };
  if (import.meta.env.DEV && param === PSEUDO) return { lang: PSEUDO, fromUrl: true };
  if (isLang(stored)) return { lang: stored, fromUrl: false };
  return { lang: browser.toLowerCase().startsWith("vi") ? "vi" : "en", fromUrl: false };
}

/** Which namespaces each route needs, so the first load fetches only those. */
const ROUTES: [RegExp, Namespace[]][] = [
  [/^\/$/, ["landing"]],
  [/^\/start/, ["start", "filters", "errors", "states"]],
  [/^\/(matching|results)/, ["results", "filters", "job", "errors", "states"]],
  [/^\/jobs\//, ["job", "errors", "states"]],
  [/^\/insights/, ["insights", "errors", "states"]],
  [/^\/how-it-works/, ["howItWorks"]],
  [/^\/saved/, ["states"]],
];
export function namespacesForPath(path: string): Namespace[] {
  const extra = ROUTES.find(([pattern]) => pattern.test(path))?.[1] ?? ["states"];
  return ["common", ...extra];
}

let arrivedWithParam = false;

/** The visible language code: pseudo (dev only) behaves like English for formatting and <html lang>. */
export function documentLang(language: string): Lang {
  return language === "vi" ? "vi" : "en";
}

export function applyDocumentLanguage(language: string) {
  const lang = documentLang(language);
  document.documentElement.lang = lang;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "description";
    document.head.append(meta);
  }
  meta.content = i18n.t("common:meta.description");
  // Vietnamese tone-mark letters are missing from DM Sans, so Vietnamese gets a companion body face (see base.css)
  document.documentElement.dataset.script = lang;
}

export async function initI18n(path: string = window.location.pathname): Promise<void> {
  const detected = detectLanguage();
  arrivedWithParam = detected.fromUrl;
  await i18n
    .use(initReactI18next)
    .use({ type: "postProcessor", name: "pseudo", process: (value: string) => pseudo(value) })
    .use(
      resourcesToBackend((language: string, namespace: string) => {
        const dir = language === "vi" ? "vi" : "en"; // pseudo reads English and post-processes it
        return import(`./locales/${dir}/${namespace}.json`);
      }),
    )
    .init({
      lng: detected.lang,
      fallbackLng: "en",
      supportedLngs: [...LANGS, PSEUDO],
      ns: namespacesForPath(path),
      defaultNS: "common",
      interpolation: { escapeValue: false },
      returnNull: false,
      postProcess: detected.lang === PSEUDO ? ["pseudo"] : false,
      react: { useSuspense: true },
    });
  applyDocumentLanguage(i18n.language);
  i18n.on("languageChanged", (language) => applyDocumentLanguage(language));
}

/** Switch language without reload or refetch: load every namespace already in use first, so nothing suspends. */
export async function setLanguage(lang: Lang): Promise<void> {
  if (documentLang(i18n.language) === lang && i18n.language !== PSEUDO) return;
  writeStored(lang);
  await i18n.loadLanguages(lang);
  await i18n.changeLanguage(lang);
  i18n.options.postProcess = false;
  if (arrivedWithParam) {
    const url = new URL(window.location.href);
    url.searchParams.set("lang", lang);
    window.history.replaceState(window.history.state, "", url);
  }
  const root = document.documentElement;
  root.classList.remove("lang-switch");
  void root.offsetWidth; // restart the 150 ms fade
  root.classList.add("lang-switch");
}

export const localeFor = (lang: Lang) => (lang === "vi" ? "vi-VN" : "en-US");

export default i18n;
