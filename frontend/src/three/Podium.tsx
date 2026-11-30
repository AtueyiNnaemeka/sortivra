import { RoundedBox } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { bus, type CardSpec } from "./bus";
import { CARD_H, CARD_W, layoutFor, slot, type PodiumLayout } from "./layout";
import { clamp01, easeInOut, easeOutBack } from "./timeline";


function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = word;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.join(" ") !== lines.join(" ")) {
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  return lines.slice(0, maxLines);
}

function drawFace(card: CardSpec): THREE.CanvasTexture {
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = 440 * scale;
  canvas.height = 272 * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  // a faint sage pane so the face reads on any background behind the glass
  ctx.fillStyle = "rgba(22, 74, 65, 0.55)";
  ctx.strokeStyle = card.rank === 1 ? "rgba(241, 178, 74, 0.95)" : "rgba(157, 200, 141, 0.7)";
  ctx.lineWidth = card.rank === 1 ? 4 : 2;
  ctx.beginPath();
  ctx.roundRect(4, 4, 432, 264, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#F1B24A";
  ctx.font = '800 34px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.fillText(`#${card.rank}`, 26, 56);
  ctx.textAlign = "right";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 72px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.fillText(`${Math.round(card.score * 100)}`, 382, 76);
  ctx.font = '700 26px "DM Sans", system-ui, sans-serif';
  ctx.fillStyle = "#9DC88D";
  ctx.fillText("%", 414, 74);
  ctx.textAlign = "left";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '700 38px "Bricolage Grotesque", system-ui, sans-serif';
  wrap(ctx, card.title, 390, 2).forEach((line, i) => ctx.fillText(line, 26, 140 + i * 42));
  ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
  ctx.fillStyle = "#9DC88D";
  ctx.fillText(card.matched === 1 ? "1 skill matched" : `${card.matched} skills matched`, 26, 244);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function useFaces(cards: CardSpec[]) {
  const [faces, setFaces] = useState<THREE.CanvasTexture[]>([]);
  useEffect(() => {
    let cancelled = false;
    let made: THREE.CanvasTexture[] = [];
    const fonts = [
      '700 38px "Bricolage Grotesque"',
      '800 72px "Bricolage Grotesque"',
      '600 22px "DM Sans"',
    ].map((font) => document.fonts?.load(font).catch(() => undefined));
    Promise.race([Promise.all(fonts), new Promise((resolve) => setTimeout(resolve, 1200))]).then(() => {
      if (cancelled) return;
      made = cards.map(drawFace);
      setFaces(made);
      bus.invalidate();
    });
    return () => {
      cancelled = true;
      made.forEach((texture) => texture.dispose());
    };
  }, [cards]);
  return faces;
}

/** Step heights follow the score, stretched over the shown range so small score gaps still read as steps. */
function heightsFor(cards: CardSpec[], layout: PodiumLayout): number[] {
  const scores = cards.map((c) => c.score);
  const hi = Math.max(...scores);
  const lo = Math.min(...scores);
  return cards.map((card, index) => {
    const norm = hi - lo > 1e-6 ? (card.score - lo) / (hi - lo) : 1;
    const { row } = slot(index, layout);
    return 0.35 + norm * 1.1 + (layout.rows - 1 - row) * 1.5;
  });
}

export function Podium({ cards, transmission }: { cards: CardSpec[]; transmission: boolean }) {
  const size = useThree((state) => state.size);
  const layout = useMemo(() => layoutFor(cards.length, size.width / Math.max(1, size.height)), [cards.length, size.width, size.height]);
  const heights = useMemo(() => heightsFor(cards, layout), [cards, layout]);
  const group = useRef<THREE.Group>(null);
  const items = useRef<(THREE.Group | null)[]>([]);
  const steps = useRef<(THREE.Mesh | null)[]>([]);
  const faces = useFaces(cards);

  const glass = useMemo(
    () =>
      transmission
        ? new THREE.MeshPhysicalMaterial({
            color: new THREE.Color("#FFFFFF"),
            transmission: 1,
            thickness: 0.35,
            roughness: 0.18,
            ior: 1.32,
            metalness: 0,
            clearcoat: 1,
            clearcoatRoughness: 0.2,
            attenuationColor: new THREE.Color("#9DC88D"),
            attenuationDistance: 2.4,
            envMapIntensity: 0.9,
          })
        : new THREE.MeshStandardMaterial({
            color: new THREE.Color("#4D774E"),
            roughness: 0.35,
            metalness: 0.1,
            transparent: true,
            opacity: 0.55,
          }),
    [transmission],
  );
  const stepMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: new THREE.Color("#4D774E"), roughness: 0.85, metalness: 0.05 }),
    [],
  );
  const baseMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: new THREE.Color("#164A41"), roughness: 0.95, emissive: new THREE.Color("#4D774E"), emissiveIntensity: 0.25 }),
    [],
  );
  const topMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: new THREE.Color("#9DC88D"), roughness: 0.6, emissive: new THREE.Color("#9DC88D"), emissiveIntensity: 0.12 }),
    [],
  );
  useEffect(() => () => [glass, stepMaterial, topMaterial, baseMaterial].forEach((m) => m.dispose()), [glass, stepMaterial, topMaterial, baseMaterial]);

  useFrame(() => {
    const timeline = bus.timeline;
    if (!group.current) return;
    if (!timeline || bus.mode !== "matching") {
      group.current.visible = false;
      return;
    }
    const now = performance.now();
    const riseStart = timeline.stages.rank.start;
    const platform = easeInOut(clamp01((now - timeline.stages.score.start) / 900));
    group.current.visible = platform > 0.001;
    group.current.position.y = -3.2 + platform * 3.2 - 1.2;
    cards.forEach((_, index) => {
      const step = steps.current[index];
      const item = items.current[index];
      if (!step || !item) return;
      const t = clamp01((now - riseStart - index * timeline.stagger) / 750);
      const height = heights[index];
      const grown = easeInOut(clamp01(t * 1.6));
      step.scale.y = Math.max(0.001, grown);
      step.position.y = (height * grown) / 2;
      const rise = easeOutBack(t);
      item.visible = t > 0;
      item.position.y = height * grown + CARD_H / 2 + 0.08 - (1 - rise) * 2.4;
      item.rotation.x = -0.08 * rise;
    });
  });

  return (
    <group ref={group} visible={false}>
      <mesh position={[0, -0.12, -2.4 + (layout.rows - 1) * 1.7]} scale={[1, 1, 0.42 + layout.rows * 0.12]} material={baseMaterial}>
        <cylinderGeometry args={[layout.halfWidth + 0.6, layout.halfWidth + 1.2, 0.24, 64]} />
      </mesh>
      {cards.map((card, index) => {
        const { x, z } = slot(index, layout);
        return (
          <group key={card.rank} position={[x, 0, z]}>
            <mesh ref={(node) => (steps.current[index] = node)} material={stepMaterial}>
              <boxGeometry args={[CARD_W + 0.2, 1, 1.1]} />
            </mesh>
            <group ref={(node) => (items.current[index] = node)} visible={false}>
              <mesh position={[0, -CARD_H / 2 - 0.06, 0]} material={topMaterial}>
                <boxGeometry args={[CARD_W + 0.24, 0.04, 1.14]} />
              </mesh>
              <RoundedBox args={[CARD_W, CARD_H, 0.09]} radius={0.06} smoothness={3} material={glass} />
              {faces[index] && (
                <mesh position={[0, 0, 0.052]}>
                  <planeGeometry args={[CARD_W * 0.97, CARD_H * 0.97]} />
                  <meshBasicMaterial map={faces[index]} transparent toneMapped={false} depthWrite={false} />
                </mesh>
              )}
            </group>
          </group>
        );
      })}
    </group>
  );
}
