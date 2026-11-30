import type { Recommendation, Timings } from "../api/types";

export type StageKey = "read" | "find" | "score" | "rank";

export const STAGES: { key: StageKey; label: string; detail: string }[] = [
  { key: "read", label: "Reading your profile", detail: "embedding your skills and summary" },
  { key: "find", label: "Finding candidate jobs", detail: "inverted index + facet filters" },
  { key: "score", label: "Scoring", detail: "five weighted components per job" },
  { key: "rank", label: "Ranking the best", detail: "bounded min-heap Top-K" },
];

export function stageMs(t: Timings): Record<StageKey, number> {
  return { read: t.embed, find: t.retrieve, score: t.score, rank: t.topk + t.assemble };
}

export type Timeline = {
  start: number;
  stages: Record<StageKey, { start: number; end: number; ms: number }>;
  /** cards begin rising at stages.rank.start and finish by `settled` */
  settled: number;
  keep: number;
  cardCount: number;
  stagger: number;
};

/**
 * The backend answers in tens of milliseconds, far too fast to watch. Each stage gets a fixed
 * minimum plus a share of a time budget proportional to its real cost, so the animation's pacing
 * mirrors the measured timings_ms. Stages already ticked while waiting collapse to a short beat.
 */
export function buildTimeline(
  response: Recommendation,
  jobsIndexed: number,
  start: number,
  alreadyTicked: number,
  cardCount: number,
): Timeline {
  const real = stageMs(response.timings_ms);
  const total = Math.max(0.001, Object.values(real).reduce((a, b) => a + b, 0));
  let cursor = start;
  const stages = {} as Timeline["stages"];
  STAGES.forEach(({ key }, index) => {
    const duration = index < alreadyTicked ? 160 : 420 + 1300 * (real[key] / total);
    stages[key] = { start: cursor, end: cursor + duration, ms: real[key] };
    cursor += duration;
  });
  const stagger = cardCount > 0 ? Math.min(170, 1100 / cardCount) : 0;
  const keep = jobsIndexed > 0 ? Math.min(1, Math.max(0.004, response.pool_size / jobsIndexed)) : 1;
  return { start, stages, settled: stages.rank.start + stagger * cardCount + 900, keep, cardCount, stagger };
}

export const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);
export const progress = (now: number, span: { start: number; end: number }) =>
  clamp01((now - span.start) / Math.max(1, span.end - span.start));
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t: number) => {
  const c1 = 1.4;
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
