import { describe, expect, it } from "vitest";
import type { Recommendation } from "../api/types";
import { label, millions, ms, percent, titleCase } from "../lib/format";
import { buildTimeline, progress, STAGES } from "../three/timeline";
import { layoutFor, slot } from "../three/layout";

const response = (timings: Partial<Recommendation["timings_ms"]>, pool = 240): Recommendation => ({
  run_id: "r",
  scoring_version: "v1.0",
  index_version: "jobs-4990",
  pool_size: pool,
  returned: 10,
  timings_ms: { embed: 20, retrieve: 0.1, score: 10, topk: 0.03, assemble: 0.2, total: 30.3, ...timings },
  results: [],
});

describe("buildTimeline", () => {
  it("runs the four stages back to back, in PRD order", () => {
    const t = buildTimeline(response({}), 4990, 1000, 0, 10);
    const spans = STAGES.map(({ key }) => t.stages[key]);
    expect(spans[0].start).toBe(1000);
    spans.slice(1).forEach((span, i) => expect(span.start).toBeCloseTo(spans[i].end));
    expect(t.settled).toBeGreaterThan(t.stages.rank.start);
  });

  it("gives slower stages more screen time, mirroring timings_ms", () => {
    const t = buildTimeline(response({ embed: 1, score: 100 }), 4990, 0, 0, 10);
    const len = (k: "read" | "score") => t.stages[k].end - t.stages[k].start;
    expect(len("score")).toBeGreaterThan(len("read"));
    expect(t.stages.score.ms).toBe(100);
  });

  it("keeps the real pool fraction, with a visible floor", () => {
    expect(buildTimeline(response({}, 499), 4990, 0, 0, 10).keep).toBeCloseTo(0.1);
    expect(buildTimeline(response({}, 1), 4990, 0, 0, 10).keep).toBe(0.004);
  });

  it("collapses stages the waiting timer already ticked", () => {
    const t = buildTimeline(response({}), 4990, 0, 2, 10);
    expect(t.stages.read.end - t.stages.read.start).toBe(160);
    expect(t.stages.find.end - t.stages.find.start).toBe(160);
  });

  it("progress is clamped to [0, 1]", () => {
    expect(progress(-5, { start: 0, end: 10 })).toBe(0);
    expect(progress(5, { start: 0, end: 10 })).toBe(0.5);
    expect(progress(50, { start: 0, end: 10 })).toBe(1);
  });
});

describe("podium layout", () => {
  it("puts rank 1 in the centre of the back tier and later rows nearer the camera", () => {
    const layout = layoutFor(10, 1.6);
    expect(layout).toMatchObject({ perRow: 5, rows: 2 });
    expect(slot(0, layout)).toMatchObject({ x: 0, row: 0 });
    expect(slot(1, layout).x).toBeLessThan(0);
    expect(slot(2, layout).x).toBeGreaterThan(0);
    expect(slot(5, layout).z).toBeGreaterThan(slot(0, layout).z);
  });

  it("uses three per row in portrait", () => {
    expect(layoutFor(5, 0.46)).toMatchObject({ perRow: 3, rows: 2 });
  });
});

describe("format", () => {
  it("turns facet slugs into labels", () => {
    expect(label("công_nghệ_thông_tin")).toBe("Công nghệ thông tin");
    expect(titleCase("hà nội, việt nam")).toBe("Hà Nội, Việt Nam");
  });
  it("formats numbers for people", () => {
    expect(percent(0.876)).toBe(88);
    expect(percent(1.4)).toBe(100);
    expect(millions(25_000_000)).toBe("25M");
    expect(millions(7_500_000)).toBe("7.5M");
    expect(ms(0.034)).toBe("0.03 ms");
    expect(ms(84.2)).toBe("84 ms");
  });
});
