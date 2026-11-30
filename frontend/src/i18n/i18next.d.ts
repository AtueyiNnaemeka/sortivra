import "i18next";
import type common from "./locales/en/common.json";
import type errors from "./locales/en/errors.json";
import type filters from "./locales/en/filters.json";
import type howItWorks from "./locales/en/howItWorks.json";
import type insights from "./locales/en/insights.json";
import type job from "./locales/en/job.json";
import type landing from "./locales/en/landing.json";
import type results from "./locales/en/results.json";
import type start from "./locales/en/start.json";
import type states from "./locales/en/states.json";

// A missing or misspelled key is now a TypeScript error: English is the source of truth for key types.
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    returnNull: false;
    resources: {
      common: typeof common;
      landing: typeof landing;
      start: typeof start;
      results: typeof results;
      job: typeof job;
      insights: typeof insights;
      howItWorks: typeof howItWorks;
      filters: typeof filters;
      errors: typeof errors;
      states: typeof states;
    };
  }
}
