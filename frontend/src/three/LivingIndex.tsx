import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { bus, type CardSpec } from "./bus";
import type { Tier } from "./capability";
import { Field } from "./Field";
import { layoutFor } from "./layout";
import { Podium } from "./Podium";
import { clamp01, easeInOut } from "./timeline";

/**
 * frameloop="demand": nothing renders unless asked. The Driver asks for the next frame only while
 * the scene is on screen and the tab is visible, so a hidden or backgrounded scene costs no GPU time.
 */
function Driver({ active }: { active: boolean }) {
  const invalidate = useThree((state) => state.invalidate);
  const running = useRef(active);
  useEffect(() => {
    bus.invalidate = () => invalidate();
    const visibility = () => {
      running.current = active && document.visibilityState === "visible";
      if (running.current) invalidate();
    };
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      bus.invalidate = () => {};
    };
  }, [active, invalidate]);
  useFrame(() => {
    if (running.current) invalidate();
  });
  return null;
}

const tmp = new THREE.Vector3();
const look = new THREE.Vector3(0, 0, -12);
const lookTarget = new THREE.Vector3();

/** Landing: scroll flies the camera into the field. Matching: frame the podium, dolly in as cards rise. */
function CameraRig({ cardCount }: { cardCount: number }) {
  const { camera, size } = useThree();
  useFrame((_, delta) => {
    const k = 1 - Math.exp(-Math.min(delta, 0.05) * 2.6);
    const aspect = size.width / Math.max(1, size.height);
    const px = bus.pointer.x;
    const py = bus.pointer.y;
    if (bus.mode === "matching") {
      const timeline = bus.timeline;
      const rise = timeline ? easeInOut(clamp01((performance.now() - timeline.stages.rank.start) / 1600)) : 0;
      const layout = layoutFor(Math.max(1, cardCount), aspect);
      const tanH = Math.tan(THREE.MathUtils.degToRad(22)) * aspect;
      if (aspect >= 1.15) {
        // wide: the HTML panel covers the left ~30%, so frame the podium in the remaining width
        const dist = Math.max(10, (layout.halfWidth + 0.6) / (tanH * 0.62));
        const shift = -dist * tanH * 0.3;
        tmp.set(shift + px * 0.6, 4.4 - rise * 0.5 + py * 0.25, dist * (1.08 - rise * 0.08));
        lookTarget.set(shift, 1.9, -1.5);
      } else {
        // tall: the panel sits at the bottom, so lift the podium into the upper half
        const dist = Math.max(12, (layout.halfWidth + 0.4) / (tanH * 0.92));
        tmp.set(px * 0.4, 5.5 - rise * 0.4, dist * (1.06 - rise * 0.06));
        lookTarget.set(0, -dist * 0.22, -1.5);
      }
    } else {
      const p = easeInOut(clamp01(bus.scroll));
      tmp.set(Math.sin(p * 1.7) * 7 + px * 1.2, 2.5 - p * 4.5 + py * 0.7, 26 - p * 46);
      lookTarget.set(-p * 6, -p * 2.5, -14 - p * 40);
    }
    camera.position.lerp(tmp, k);
    look.lerp(lookTarget, k);
    camera.lookAt(look);
  });
  return null;
}

function AmberPulse() {
  const light = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (!light.current) return;
    const t = clock.elapsedTime;
    light.current.intensity = 18 + Math.pow(Math.max(0, Math.sin(t * 1.3)), 6) * 40;
    light.current.position.set(Math.sin(t * 0.25) * 6, 5.5, 3 + Math.cos(t * 0.25) * 2);
  });
  return <pointLight ref={light} color="#F1B24A" distance={30} decay={1.6} />;
}

function FpsMeter() {
  const frames = useRef(0);
  const since = useRef(performance.now());
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    const el = document.createElement("output");
    el.id = "fps-meter";
    el.setAttribute("aria-hidden", "true");
    el.style.cssText =
      "position:fixed;right:12px;bottom:12px;z-index:9999;font:600 12px/1.3 'DM Sans',monospace;background:#164A41;color:#fff;padding:6px 10px;border-radius:8px;border:1px solid #9DC88D;pointer-events:none";
    document.body.append(el);
    return () => el.remove();
  }, []);
  useFrame(() => {
    frames.current += 1;
    const now = performance.now();
    if (now - since.current >= 1000) {
      const fps = (frames.current * 1000) / (now - since.current);
      const el = document.getElementById("fps-meter");
      if (el) {
        el.textContent = `${fps.toFixed(0)} fps · ${gl.info.render.calls} calls · ${Math.round(gl.info.render.triangles / 1000)}k tris · dpr ${gl.getPixelRatio().toFixed(2)} · q ${bus.quality.toFixed(2)}`;
        el.dataset.fps = fps.toFixed(1);
      }
      frames.current = 0;
      since.current = now;
    }
  });
  return null;
}

export type LivingIndexProps = {
  tier: Exclude<Tier, "static">;
  active: boolean;
  cards: CardSpec[];
  onFailure: () => void;
};

const DPR_FLOOR = 0.75;

export default function LivingIndex({ tier, active, cards, onFailure }: LivingIndexProps) {
  // Normal range is [1, 1.75] (capped by the screen). PerformanceMonitor steps down 0.25 at a time while
  // frames drop; only if 1.0 still cannot hold the frame rate does it take a last step to 0.75, which on a
  // fill-rate-bound integrated GPU is the difference between ~45 and 60 fps. ?dpr=<n> pins it for testing.
  const forcedDpr = Number(new URLSearchParams(window.location.search).get("dpr")) || null;
  const ceiling = Math.max(1, Math.min(window.devicePixelRatio || 1, tier === "full" ? 1.75 : 1.5));
  const [dpr, setDpr] = useState(forcedDpr ?? ceiling);
  const step = (direction: 1 | -1) =>
    setDpr((current) => (forcedDpr ? current : Math.min(ceiling, Math.max(DPR_FLOOR, current + direction * 0.25))));
  const count = tier === "full" ? 35_000 : 5_000;
  const transmission = tier === "full";
  const shown = cards.slice(0, tier === "full" ? 10 : 5);
  return (
    <Canvas
      frameloop="demand"
      dpr={dpr}
      camera={{ fov: 44, near: 0.1, far: 140, position: [0, 2.5, 26] }}
      gl={{ antialias: new URLSearchParams(window.location.search).has("aa"), powerPreference: "high-performance", alpha: false, stencil: false }}
      onCreated={({ gl }) => {
        gl.domElement.setAttribute("aria-hidden", "true");
        gl.domElement.tabIndex = -1;
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          onFailure();
        });
      }}
    >
      <color attach="background" args={["#164A41"]} />
      <fogExp2 attach="fog" args={["#164A41", 0.028]} />
      <PerformanceMonitor
        // drei's default only declines below 40 fps; aim for the display's own rate instead
        bounds={(refresh) => [refresh * 0.85, refresh * 0.97]}
        flipflops={3}
        onDecline={() => {
          step(-1);
          if (tier === "lite") bus.quality = Math.max(0.6, bus.quality - 0.2);
        }}
        onIncline={() => {
          step(1);
          bus.quality = Math.min(1, bus.quality + 0.2);
        }}
        onFallback={() => {
          if (!forcedDpr) setDpr(DPR_FLOOR);
        }}
      />
      <Driver active={active} />
      <CameraRig cardCount={shown.length} />
      <ambientLight intensity={0.55} color="#9DC88D" />
      <directionalLight position={[4, 10, 8]} intensity={1.6} color="#FFFFFF" />
      <AmberPulse />
      <Field count={count} />
      {shown.length > 0 && <Podium cards={shown} transmission={transmission} />}
      {transmission && (
        <Environment resolution={64} frames={1}>
          <Lightformer form="rect" intensity={2.2} color="#FFFFFF" position={[0, 6, 4]} scale={[10, 3, 1]} />
          <Lightformer form="rect" intensity={1.4} color="#9DC88D" position={[-8, 1, 2]} scale={[4, 6, 1]} rotation-y={Math.PI / 2} />
          <Lightformer form="ring" intensity={2.4} color="#F1B24A" position={[7, 3, -2]} scale={2.4} />
        </Environment>
      )}
      {bus.debug && <FpsMeter />}
    </Canvas>
  );
}
