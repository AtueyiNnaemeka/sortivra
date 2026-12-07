// Mirrors backend/src/sortivra/api/schemas.py and docs/openapi.json.
import type { MachineLabels } from "../i18n/dataLabels";

export type WorkMode = "onsite" | "hybrid" | "remote";

export type Breakdown = { skill: number; semantic: number; experience: number; role: number; location: number };

export type Result = {
  rank: number;
  job_id: string;
  title: string;
  company: string | null;
  location: string | null;
  salary: string;
  employment_type: string | null;
  entry_level: boolean;
  total_score: number;
  breakdown: Breakdown;
  matched_skills: string[];
  missing_skills: string[];
  skills_missing: boolean;
};

export type Timings = { embed: number; retrieve: number; score: number; topk: number; assemble: number; learn?: number; total: number };

export type Recommendation = {
  run_id: string;
  scoring_version: string;
  index_version: string;
  pool_size: number;
  returned: number;
  timings_ms: Timings;
  results: Result[];
  learn_next: LearnNext[];
  labels_en?: MachineLabels;
};

/** A skill the candidate lacks: `jobs` pooled ads list it; for `unlocks` of them it is the only missing skill. */
export type LearnNext = { skill: string; jobs: number; unlocks: number; pool_size: number };

export type Profile = {
  skills: string[];
  experience_years: number | null;
  target_roles: string[];
  preferred_locations: string[];
  preferred_work_modes: WorkMode[];
  summary?: string | null;
};

export type Filters = {
  category: string[];
  location: string[];
  work_mode: string[];
  employment_type: string[];
  salary_min: number | null;
  salary_max: number | null;
  entry_level: boolean;
};

export type RecommendationRequest = { profile: Profile; k: number; filters: Filters };

export type Health = {
  status: string;
  jobs_indexed: number;
  index_version: string;
  embedding_model: string;
  semantic_enabled: boolean;
  translation_available?: boolean;
};

export type Facet = { value: string; count: number };
export type FiltersMeta = {
  categories: Facet[];
  locations: Facet[];
  employment_types: Facet[];
  work_modes: Facet[];
  entry_level_jobs?: number;
  salary_min: number | null;
  salary_max: number | null;
};

export type JobDetail = {
  job_id: string;
  title: string;
  company: string | null;
  location: string | null;
  description: string | null;
  requirements: string | null;
  skills: string[];
  category: string | null;
  employment_type: string | null;
  work_mode: string | null;
  salary: string;
  salary_min: number | null;
  salary_max: number | null;
  experience_min: number | null;
  entry_level?: boolean;
  total_score?: number;
  matched_skills?: string[];
  missing_skills?: string[];
  breakdown?: Breakdown;
  labels_en?: MachineLabels;
};

export type CvParse = { skills: string[]; years_estimate: number | null; text_chars: number };

export type BenchmarkRow = {
  algorithm: string;
  dataset_size: number;
  repetitions: number;
  median_ms: number | null;
  p95_ms: number | null;
  comparisons: number | null;
  records_examined: number | null;
  correctness_passed: boolean | null;
  note: string | null;
};

export type Benchmarks =
  | { run_id: string; status: "running" | "queued"; results: [] }
  | {
      run_id: string;
      status: "done";
      created_at: string;
      environment: Record<string, string>;
      seed: number;
      results: BenchmarkRow[];
    };

export const EMPTY_FILTERS: Filters = {
  category: [],
  location: [],
  work_mode: [],
  employment_type: [],
  salary_min: null,
  salary_max: null,
  entry_level: false,
};

/** Weights from config/scoring_v1.json. Labels and descriptions live in the locale files (common:components.*). */
export const WEIGHTS: { key: keyof Breakdown; weight: number }[] = [
  { key: "skill", weight: 0.45 },
  { key: "semantic", weight: 0.2 },
  { key: "experience", weight: 0.15 },
  { key: "role", weight: 0.1 },
  { key: "location", weight: 0.1 },
];
