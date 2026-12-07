import { useSyncExternalStore } from "react";
import type { Filters, Profile } from "../api/types";
import { EMPTY_FILTERS } from "../api/types";

/** The search draft lives in sessionStorage (per tab, gone when the tab closes); saved jobs live in localStorage. */
export type Draft = Profile & { k: number; consent: boolean; candidate_id: string | null };

const DRAFT_KEY = "sortivra-draft";
const FILTERS_KEY = "sortivra-filters";
const SAVED_KEY = "sortivra-saved";

export const initialDraft: Draft = {
  skills: [],
  experience_years: 2,
  target_roles: [],
  preferred_locations: [],
  preferred_work_modes: [],
  summary: "",
  k: 10,
  consent: false,
  candidate_id: null,
};

function read<T>(storage: () => Storage, key: string, fallback: T): T {
  try {
    const raw = storage().getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function write(storage: () => Storage, key: string, value: unknown) {
  try {
    storage().setItem(key, JSON.stringify(value));
  } catch {
    /* private mode or blocked storage: the app still works for this page view */
  }
}

let memoryDraft: Draft | null = null;
export function loadDraft(): Draft {
  return memoryDraft ?? (memoryDraft = read(() => sessionStorage, DRAFT_KEY, initialDraft));
}
export function saveDraft(draft: Draft) {
  memoryDraft = draft;
  write(() => sessionStorage, DRAFT_KEY, draft);
}
export function hasSearchableDraft(draft: Draft) {
  return draft.skills.length > 0 || draft.target_roles.length > 0;
}
export function profileOf(draft: Draft): Profile {
  return {
    skills: draft.skills,
    experience_years: draft.experience_years,
    target_roles: draft.target_roles,
    preferred_locations: draft.preferred_locations,
    preferred_work_modes: draft.preferred_work_modes,
    summary: draft.summary?.trim() || null,
  };
}

let memoryFilters: Filters | null = null;
export function loadFilters(): Filters {
  // spread over EMPTY_FILTERS so filters saved before a new field existed (e.g. entry_level) stay complete
  return memoryFilters ?? (memoryFilters = { ...EMPTY_FILTERS, ...read(() => sessionStorage, FILTERS_KEY, EMPTY_FILTERS) });
}
export function saveFilters(filters: Filters) {
  memoryFilters = filters;
  write(() => sessionStorage, FILTERS_KEY, filters);
}

// Saved jobs: a tiny external store so every Save button stays in sync.
type SavedJob = { job_id: string; title: string; title_en?: string; company: string | null; location: string | null; salary: string };
let saved: SavedJob[] = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((item) => item && typeof item.job_id === "string") : [];
  } catch {
    return [];
  }
})();
const listeners = new Set<() => void>();

export function toggleSaved(job: SavedJob) {
  saved = saved.some((item) => item.job_id === job.job_id)
    ? saved.filter((item) => item.job_id !== job.job_id)
    : [...saved, job];
  write(() => localStorage, SAVED_KEY, saved);
  listeners.forEach((listener) => listener());
}

export function useSavedJobs(): SavedJob[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => saved,
  );
}
