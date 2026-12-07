import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "./client";
import { registerMachineLabels } from "../i18n/dataLabels";
import type {
  Benchmarks,
  CvParse,
  FiltersMeta,
  Health,
  JobDetail,
  Profile,
  Recommendation,
  RecommendationRequest,
} from "./types";

export const recommendationKey = (request: RecommendationRequest) => ["recommendations", request] as const;

// Labels are registered before the data reaches any component, so the first render already shows them.
export const fetchRecommendations = (request: RecommendationRequest) =>
  api<Recommendation>("/recommendations", { method: "POST", json: request }).then((r) => (registerMachineLabels(r.labels_en), r));

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: () => api<Health>("/health"),
    retry: 1,
    staleTime: 60_000,
    refetchInterval: (query) => (query.state.status === "error" ? 5_000 : false),
  });
}

export function useFiltersMeta() {
  return useQuery({ queryKey: ["filters-meta"], queryFn: () => api<FiltersMeta>("/filters/meta"), staleTime: Infinity });
}

/** The matching screen fills this cache entry; the results screen reads it without a second request. */
export function useRecommendations(request: RecommendationRequest | null) {
  return useQuery({
    queryKey: request ? recommendationKey(request) : ["recommendations", "none"],
    queryFn: () => fetchRecommendations(request as RecommendationRequest),
    enabled: request !== null,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
}

export function useJob(jobId: string | undefined, runId: string | null) {
  return useQuery({
    queryKey: ["job", jobId, runId],
    queryFn: () =>
      api<JobDetail>(`/jobs/${encodeURIComponent(jobId!)}${runId ? `?run_id=${encodeURIComponent(runId)}` : ""}`).then(
        (d) => (registerMachineLabels(d.labels_en), d),
      ),
    enabled: Boolean(jobId),
    staleTime: 5 * 60_000,
  });
}

export function useBenchmarks() {
  return useQuery({
    queryKey: ["benchmarks"],
    queryFn: () => api<Benchmarks>("/benchmarks/latest"),
    retry: (count, error) => (error as { status?: number }).status !== 404 && count < 2,
    refetchInterval: (query) => (query.state.data?.status === "running" ? 3_000 : false),
  });
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

/** Autocomplete after two characters; the backend answers with a binary search over sorted aliases. */
export function useSuggest(kind: "skills" | "titles", text: string) {
  const q = useDebounced(text.trim(), 140);
  return useQuery({
    queryKey: ["suggest", kind, q.toLowerCase()],
    queryFn: async () => {
      const body = await api<{ items: unknown[] }>(`/${kind}/suggest?q=${encodeURIComponent(q)}&limit=8`);
      return body.items.map((item) =>
        typeof item === "string" ? item : (item as { canonical_name: string }).canonical_name,
      );
    },
    enabled: q.length >= 2,
    staleTime: 10 * 60_000,
    placeholderData: keepPreviousData,
  });
}

export function useParseCv() {
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api<CvParse>("/cv/parse", { method: "POST", body: form });
    },
  });
}

export function useStoreProfile() {
  return useMutation({
    mutationFn: (body: Profile & { consent_stored: boolean; candidate_id: string | null }) =>
      api<{ candidate_id: string; profile_version: number }>("/candidates/profile", { method: "POST", json: body }),
  });
}

export type AdTranslation = { job_id: string; field: "description" | "requirements"; text: string; cached: boolean; elapsed_ms: number };

/** On-demand vi->en translation of one ad field. Disabled until the visitor asks; the result stays in the query cache. */
export function useAdTranslation(jobId: string, field: AdTranslation["field"], enabled: boolean) {
  return useQuery({
    queryKey: ["translation", jobId, field],
    queryFn: () => api<AdTranslation>("/translate", { method: "POST", json: { job_id: jobId, field } }),
    enabled,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: false,
  });
}
