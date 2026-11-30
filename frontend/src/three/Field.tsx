import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { bus } from "./bus";
import { clamp01, easeInOut, progress } from "./timeline";

const vertex = /* glsl */ `
  attribute vec4 aData; // x keep-seed, y phase, z size, w amber eligibility
  uniform float uTime;
  uniform float uNarrow;
  uniform float uKeep;
  uniform float uGather;
  uniform float uSettle;
  uniform vec3 uCenter;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec2 vUv;
  varying float vPulse;
  varying float vKept;
  varying float vFog;
  varying float vDim;

  void main() {
    vec3 base = instanceMatrix[3].xyz;
    float phase = aData.y * 6.2831853;
    vec3 drift = vec3(
      sin(uTime * 0.11 + phase) * 0.9,
      sin(uTime * 0.07 + phase * 1.7) * 0.55,
      cos(uTime * 0.09 + phase * 0.6) * 0.9
    );
    float keep = step(aData.x, uKeep);
    // kept points gather into a halo behind and above the podium, never between it and the camera
    vec3 dir = normalize(vec3(sin(phase * 3.1) * 1.7, cos(phase * 1.3) * 0.6 + 0.25, -abs(cos(phase * 2.3)) - 0.25));
    vec3 target = uCenter + dir * (4.0 + fract(aData.x * 97.13) * 7.0);
    vec3 p = mix(base + drift, target + drift * 0.25, uGather * keep);
    float fade = uNarrow * (1.0 - keep);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    // points right in front of the lens would become huge soft discs (and costly overdraw): shrink them away
    float near = smoothstep(1.5, 9.0, -mv.z);
    float size = aData.z * near * (1.0 - fade) * (1.0 + keep * uNarrow * 0.7) * (1.0 - uSettle * keep * 0.35);
    mv.xy += position.xy * size;
    gl_Position = projectionMatrix * mv;
    vUv = uv;
    float wave = sin(uTime * 0.55 + base.x * 0.09 - base.z * 0.05 + phase * 0.15);
    vPulse = pow(max(0.0, wave), 28.0) * aData.w;
    vKept = keep * uNarrow;
    vDim = fade;
    vFog = smoothstep(uFogNear, uFogFar, -mv.z);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uSage;
  uniform vec3 uAmber;
  uniform vec3 uWhite;
  uniform vec3 uFogColor;
  uniform float uGather;
  varying vec2 vUv;
  varying float vPulse;
  varying float vKept;
  varying float vFog;
  varying float vDim;

  void main() {
    float d = length(vUv - 0.5) * 2.0;
    if (d > 1.0) discard;
    float core = 1.0 - smoothstep(0.0, 1.0, d);
    vec3 color = mix(uSage * 0.78, uWhite, core * 0.38);
    color = mix(color, uWhite, vKept * 0.45);
    color = mix(color, uAmber, clamp(vPulse + vKept * uGather * 0.55, 0.0, 1.0));
    color = mix(color, uFogColor, clamp(vFog + vDim * 0.6, 0.0, 1.0));
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Deterministic PRNG so the field looks the same on every visit (mulberry32). */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Points cluster loosely like job categories, with a thin haze in between. */
function layout(count: number) {
  const random = rng(42);
  const gauss = () => {
    const u = Math.max(1e-6, random());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  };
  const centers = Array.from({ length: 16 }, () => [
    (random() - 0.5) * 70,
    (random() - 0.5) * 22,
    -random() * 80 + 6,
    2 + random() * 6,
  ]);
  const positions = new Float32Array(count * 3);
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    let x: number, y: number, z: number;
    if (random() < 0.72) {
      const [cx, cy, cz, spread] = centers[Math.floor(random() * centers.length)];
      x = cx + gauss() * spread * 1.4;
      y = cy + gauss() * spread * 0.55;
      z = cz + gauss() * spread * 1.4;
    } else {
      x = (random() - 0.5) * 90;
      y = (random() - 0.5) * 30;
      z = -random() * 95 + 10;
    }
    positions.set([x, y, z], i * 3);
    data.set([random(), random(), 0.045 + random() * random() * 0.13, random() > 0.86 ? 1 : 0], i * 4);
  }
  return { positions, data };
}

const PALETTE = {
  sage: new THREE.Color("#9DC88D"),
  amber: new THREE.Color("#F1B24A"),
  white: new THREE.Color("#FFFFFF"),
  forest: new THREE.Color("#164A41"),
};

export function Field({ count }: { count: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const clock = useRef(0);
  const { geometry, material } = useMemo(() => {
    const { positions, data } = layout(count);
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.setAttribute("aData", new THREE.InstancedBufferAttribute(data, 4));
    geo.userData.positions = positions;
    const mat = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      // "transparent" only to leave three's transmission pre-pass (opaque objects only): the glass cards
      // would otherwise redraw all 35k points into a full-size, 4x MSAA target every frame
      transparent: true,
      depthWrite: true,
      uniforms: {
        uTime: { value: 0 },
        uNarrow: { value: 0 },
        uKeep: { value: 1 },
        uGather: { value: 0 },
        uSettle: { value: 0 },
        uCenter: { value: new THREE.Vector3(0, 3.0, -4.5) },
        uFogNear: { value: 12 },
        uFogFar: { value: 78 },
        uSage: { value: PALETTE.sage },
        uAmber: { value: PALETTE.amber },
        uWhite: { value: PALETTE.white },
        uFogColor: { value: PALETTE.forest },
      },
    });
    return { geometry: geo, material: mat };
  }, [count]);

  useLayoutEffect(() => {
    const target = mesh.current;
    if (!target) return;
    const positions = geometry.userData.positions as Float32Array;
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      matrix.makeTranslation(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      target.setMatrixAt(i, matrix);
    }
    target.instanceMatrix.needsUpdate = true;
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [count, geometry, material]);

  useFrame((_, delta) => {
    const target = mesh.current;
    if (!target) return;
    clock.current += Math.min(delta, 0.05);
    const u = material.uniforms;
    u.uTime.value = clock.current;
    target.count = Math.max(1000, Math.floor(count * bus.quality));

    const timeline = bus.mode === "matching" ? bus.timeline : null;
    const damp = 1 - Math.exp(-Math.min(delta, 0.05) * 4);
    if (timeline) {
      const now = performance.now();
      u.uKeep.value = timeline.keep;
      u.uNarrow.value = easeInOut(progress(now, timeline.stages.find));
      u.uGather.value = 0.85 * easeInOut(progress(now, timeline.stages.score));
      u.uSettle.value = easeInOut(clamp01((now - timeline.stages.rank.start) / 1200));
    } else {
      // relax back to the open field (landing, or matching while waiting for the response)
      u.uNarrow.value += (0 - u.uNarrow.value) * damp;
      u.uGather.value += (0 - u.uGather.value) * damp;
      u.uSettle.value += (0 - u.uSettle.value) * damp;
      if (u.uNarrow.value < 0.002) u.uKeep.value = 1;
    }
  });

  return <instancedMesh ref={mesh} args={[geometry, material, count]} frustumCulled={false} />;
}
