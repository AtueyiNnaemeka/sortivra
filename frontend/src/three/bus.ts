import type { Timeline } from "./timeline";

export type SceneMode = "landing" | "matching" | "hidden";

/** `matched` is the already-translated "N skills matched" line drawn on the card face. */
export type CardSpec = { rank: number; title: string; company: string; score: number; matched: string };

/**
 * Plain mutable state shared by the HTML pages and the WebGL scene. Pages write here; the scene
 * reads it inside useFrame. Nothing in here is React state, so per-frame values never re-render.
 */
export const bus = {
  mode: "hidden" as SceneMode,
  /** landing scroll progress, 0 at the top of the page and 1 at the bottom */
  scroll: 0,
  pointer: { x: 0, y: 0 },
  /** matching: when the request started (performance.now), and the timeline once the response is in */
  waitingSince: 0,
  timeline: null as Timeline | null,
  /** 0..1, lowered by PerformanceMonitor when frames drop */
  quality: 1,
  /** set by the canvas; wakes the demand frameloop */
  invalidate: () => {},
  debug: typeof window !== "undefined" && new URLSearchParams(window.location.search).has("fps"),
};

export function wake() {
  bus.invalidate();
}
