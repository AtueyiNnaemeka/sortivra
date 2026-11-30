import { Check } from "lucide-react";
import { ms } from "../lib/format";
import { STAGES, type StageKey } from "../three/timeline";
import styles from "./StageProgress.module.css";

/** PRD 12.3 StageProgress: four stages that tick as the API reports them, each with its measured time. */
export function StageProgress({ done, timings }: { done: number; timings: Record<StageKey, number> | null }) {
  return (
    <ol className={styles.stages}>
      {STAGES.map((stage, index) => {
        const state = index < done ? "done" : index === done ? "active" : "todo";
        return (
          <li key={stage.key} className={styles.stage} data-state={state} aria-current={state === "active" ? "step" : undefined}>
            <span className={styles.dot} aria-hidden="true">
              {state === "done" ? <Check size={14} strokeWidth={3} /> : index + 1}
            </span>
            <span className={styles.text}>
              <span className={styles.label}>{stage.label}</span>
              <span className={styles.detail}>{stage.detail}</span>
            </span>
            <span className={styles.ms}>{state === "done" && timings ? ms(timings[stage.key]) : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}
