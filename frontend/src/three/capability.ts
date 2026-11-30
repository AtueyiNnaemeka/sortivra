import { useEffect, useState } from "react";

/**
 * full   desktop: ~35k points, glass with transmission
 * lite   phones / coarse pointers: 5k points, no transmission material
 * static prefers-reduced-motion, or no WebGL: a still CSS field, no canvas at all
 */
export type Tier = "full" | "lite" | "static";

let webglCache: boolean | null = null;
export function hasWebGL(): boolean {
  if (webglCache !== null) return webglCache;
  try {
    if (new URLSearchParams(window.location.search).has("nowebgl")) return (webglCache = false);
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    webglCache = Boolean(gl);
    (gl as WebGLRenderingContext | null)?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webglCache = false;
  }
  return webglCache;
}

const REDUCED = "(prefers-reduced-motion: reduce)";
const SMALL = "(max-width: 767px), (pointer: coarse)";

function compute(): Tier {
  if (typeof window === "undefined") return "static";
  // ?tier=full|lite|static forces a tier, for demos and for measuring each tier on one machine
  const forced = new URLSearchParams(window.location.search).get("tier");
  if (forced === "full" || forced === "lite" || forced === "static") return forced === "static" || hasWebGL() ? forced : "static";
  if (window.matchMedia(REDUCED).matches || !hasWebGL()) return "static";
  return window.matchMedia(SMALL).matches ? "lite" : "full";
}

// A WebGL failure anywhere (context lost, shader error) drops the whole app to the static tier.
let failed = false;
const failureListeners = new Set<() => void>();
export function reportSceneFailure() {
  if (failed) return;
  failed = true;
  failureListeners.forEach((listener) => listener());
}

export function useTier(): [Tier, () => void] {
  const [tier, setTier] = useState<Tier>(compute);
  const [, setFailedTick] = useState(0);
  useEffect(() => {
    const queries = [window.matchMedia(REDUCED), window.matchMedia(SMALL)];
    const update = () => setTier(compute());
    const onFail = () => setFailedTick((n) => n + 1);
    queries.forEach((query) => query.addEventListener("change", update));
    failureListeners.add(onFail);
    return () => {
      queries.forEach((query) => query.removeEventListener("change", update));
      failureListeners.delete(onFail);
    };
  }, []);
  return [failed ? "static" : tier, reportSceneFailure];
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia(REDUCED).matches);
  useEffect(() => {
    const query = window.matchMedia(REDUCED);
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}
