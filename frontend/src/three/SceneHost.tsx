import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { bus, type CardSpec, type SceneMode } from "./bus";
import { useTier, type Tier } from "./capability";
import styles from "./SceneHost.module.css";
import { StaticField } from "./StaticField";

// The only import of three / R3F in the app. Vite splits it into its own chunk, fetched on demand.
const LivingIndex = lazy(() => import("./LivingIndex"));

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("3D scene unavailable, showing the static field instead", error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function useSceneTier(): Tier {
  return useTier()[0];
}

/**
 * Mounted once at the app root so the WebGL context survives moving between the landing and the
 * matching screen. On other routes it is hidden and its frameloop stops.
 */
export function SceneHost({ mode, cards }: { mode: SceneMode; cards: CardSpec[] }) {
  const [tier, fail] = useTier();
  const [mounted, setMounted] = useState(mode !== "hidden");
  const visible = mode !== "hidden";
  useEffect(() => {
    bus.mode = mode;
    if (visible) setMounted(true);
    bus.invalidate();
  }, [mode, visible]);

  useEffect(() => {
    if (!visible || tier === "static") return;
    const onPointer = (event: PointerEvent) => {
      bus.pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      bus.pointer.y = -((event.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => window.removeEventListener("pointermove", onPointer);
  }, [visible, tier]);

  return (
    <div className={styles.host} data-visible={visible} data-tier={tier} aria-hidden="true">
      <StaticField />
      {tier !== "static" && mounted && (
        <SceneBoundary onError={fail}>
          <Suspense fallback={null}>
            <div className={styles.canvas}>
              <LivingIndex tier={tier} active={visible} cards={cards} onFailure={fail} />
            </div>
          </Suspense>
        </SceneBoundary>
      )}
    </div>
  );
}
