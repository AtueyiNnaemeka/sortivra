import { useMemo } from "react";
import styles from "./StaticField.module.css";

/** A still picture of the index: the reduced-motion and no-WebGL stand-in. Also the backdrop while the 3D chunk loads. */
export function StaticField() {
  const dots = useMemo(() => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    return Array.from({ length: 420 }, (_, i) => {
      const depth = random();
      return {
        x: random() * 1600,
        y: random() * 900,
        r: 0.6 + depth * depth * 2.6,
        o: 0.18 + depth * 0.7,
        amber: i % 23 === 0,
      };
    });
  }, []);
  return (
    <svg className={styles.field} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="sf-glow" cx="68%" cy="38%" r="60%">
          <stop offset="0" stopColor="#4D774E" stopOpacity="0.75" />
          <stop offset="1" stopColor="#164A41" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sf-amber" cx="80%" cy="70%" r="30%">
          <stop offset="0" stopColor="#F1B24A" stopOpacity="0.16" />
          <stop offset="1" stopColor="#F1B24A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="#164A41" />
      <rect width="1600" height="900" fill="url(#sf-glow)" />
      <rect width="1600" height="900" fill="url(#sf-amber)" />
      {dots.map((dot, i) => (
        <circle key={i} cx={dot.x} cy={dot.y} r={dot.r} fill={dot.amber ? "#F1B24A" : "#9DC88D"} opacity={dot.o} />
      ))}
    </svg>
  );
}
