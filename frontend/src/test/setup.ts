import "@testing-library/jest-dom/vitest";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { afterEach, beforeEach } from "vitest";
import { applyDocumentLanguage } from "../i18n";
import enCommon from "../i18n/locales/en/common.json";
import enErrors from "../i18n/locales/en/errors.json";
import enFilters from "../i18n/locales/en/filters.json";
import enHow from "../i18n/locales/en/howItWorks.json";
import enInsights from "../i18n/locales/en/insights.json";
import enJob from "../i18n/locales/en/job.json";
import enLanding from "../i18n/locales/en/landing.json";
import enResults from "../i18n/locales/en/results.json";
import enStart from "../i18n/locales/en/start.json";
import enStates from "../i18n/locales/en/states.json";
import viCommon from "../i18n/locales/vi/common.json";
import viErrors from "../i18n/locales/vi/errors.json";
import viFilters from "../i18n/locales/vi/filters.json";
import viHow from "../i18n/locales/vi/howItWorks.json";
import viInsights from "../i18n/locales/vi/insights.json";
import viJob from "../i18n/locales/vi/job.json";
import viLanding from "../i18n/locales/vi/landing.json";
import viResults from "../i18n/locales/vi/results.json";
import viStart from "../i18n/locales/vi/start.json";
import viStates from "../i18n/locales/vi/states.json";

// Newer Node versions ship an experimental global localStorage that shadows jsdom's; use a plain in-memory Storage.
class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  setItem(key: string, value: string) {
    this.data.set(key, String(value));
  }
}
Object.defineProperty(window, "localStorage", { value: new MemoryStorage(), configurable: true });
Object.defineProperty(window, "sessionStorage", { value: new MemoryStorage(), configurable: true });

// Tests run synchronously on bundled resources; the app itself lazy-loads each namespace per route.
void i18n.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "common",
  ns: ["common"],
  interpolation: { escapeValue: false },
  returnNull: false,
  resources: {
    en: { common: enCommon, errors: enErrors, filters: enFilters, howItWorks: enHow, insights: enInsights, job: enJob, landing: enLanding, results: enResults, start: enStart, states: enStates },
    vi: { common: viCommon, errors: viErrors, filters: viFilters, howItWorks: viHow, insights: viInsights, job: viJob, landing: viLanding, results: viResults, start: viStart, states: viStates },
  },
});

// the app registers this in initI18n(); mirror it here
i18n.on("languageChanged", (language) => applyDocumentLanguage(language));

beforeEach(async () => {
  window.localStorage.clear();
  await i18n.changeLanguage("en");
  applyDocumentLanguage("en");
});
afterEach(() => {
  document.documentElement.removeAttribute("lang");
});
