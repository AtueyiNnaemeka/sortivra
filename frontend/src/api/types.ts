// Mirrors backend/src/sortivra/api/schemas.py and docs/openapi.json.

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
  total_score: number;
  breakdown: Breakdown;
  matched_skills: string[];
  missing_skills: string[];
  skills_missing: boolean;
};

export type Timings = { embed: number; retrieve: number; score: number; topk: number; assemble: number; total: number };

export type Recommendation = {
  run_id: string;
  scoring_version: string;
  index_version: string;
  pool_size: number;
  returned: number;
  timings_ms: Timings;
  results: Result[];
};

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
};

export type RecommendationRequest = { profile: Profile; k: number; filters: Filters };

export type Health = {
  status: string;
  jobs_indexed: number;
  index_version: string;
  embedding_model: string;
  semantic_enabled: boolean;
};

export type Facet = { value: string; count: number };
export type FiltersMeta = {
  categories: Facet[];
  locations: Facet[];
  employment_types: Facet[];
  work_modes: Facet[];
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
  total_score?: number;
  matched_skills?: string[];
  missing_skills?: string[];
  breakdown?: Breakdown;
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
};

export const WEIGHTS: { key: keyof Breakdown; label: string; weight: number; blurb: string }[] = [
  { key: "skill", label: "Skills", weight: 0.45, blurb: "Share of the job's skills you already have." },
  { key: "semantic", label: "Meaning", weight: 0.2, blurb: "How close your profile reads to the ad, using a multilingual embedding." },
  { key: "experience", label: "Experience", weight: 0.15, blurb: "Your years against the years the ad asks for." },
  { key: "role", label: "Role", weight: 0.1, blurb: "Overlap between your target roles and the job title." },
  { key: "location", label: "Location", weight: 0.1, blurb: "Whether the city and work mode suit you." },
];
