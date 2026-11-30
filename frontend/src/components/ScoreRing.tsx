import { motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { percent } from "../lib/format";

/** PRD 12.3: SVG ring, sage track, amber arc, number in the centre. */
export function ScoreRing({ score, size = 64, onDark = false }: { score: number; size?: number; onDark?: boolean }) {
  const { t } = useTranslation();
  const value = percent(score);
  const reduce = useReducedMotion();
  const stroke = Math.max(4, size * 0.1);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <div
      role="img"
      aria-label={t("score.aria", { value })}
      style={{ position: "relative", width: size, height: size, flex: "none" }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={onDark ? "color-mix(in srgb, #9DC88D 35%, transparent)" : "#9DC88D"}
          strokeWidth={stroke}
          opacity={onDark ? 1 : 0.55}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#F1B24A"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          initial={{ strokeDashoffset: reduce ? circumference * (1 - value / 100) : circumference }}
          animate={{ strokeDashoffset: circumference * (1 - value / 100) }}
          transition={{ duration: reduce ? 0 : 0.9, ease: [0.2, 0.8, 0.2, 1] }}
        />
      </svg>
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          display: "grid",
          placeItems: "center",
          fontFamily: "var(--font-display)",
          fontWeight: 800,
          fontSize: size * 0.3,
          letterSpacing: "-0.03em",
          color: onDark ? "var(--color-white)" : "var(--color-forest)",
        }}
      >
        {value}
      </span>
    </div>
  );
}
