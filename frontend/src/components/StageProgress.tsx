import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useFormat } from "../i18n/useFormat";
import { STAGES, type StageKey } from "../three/timeline";
import styles from "./StageProgress.module.css";

const stageState = (index: number, done: number) => (index < done ? "done" : index === done ? "active" : "todo");

/** PRD 12.3 StageProgress: four stages that tick as the API reports them, each with its measured time. */
export function StageProgress({ done, timings }: { done: number; timings: Record<StageKey, number> | null }) {
  const { t } = useTranslation("results");
  const format = useFormat();
  return (
    <ol className={styles.stages}>
      {STAGES.map((stage, index) => {
        const state = stageState(index, done);
        return (
          <li key={stage.key} className={styles.stage} data-state={state} aria-current={state === "active" ? "step" : undefined}>
            <span className={styles.dot} aria-hidden="true">
              {state === "done" ? <Check size={14} strokeWidth={3} /> : index + 1}
            </span>
            <span className={styles.text}>
              <span className={styles.label}>{t(`stages.${stage.key}.label`)}</span>
              <span className={styles.detail}>{t(`stages.${stage.key}.detail`)}</span>
            </span>
            <span className={styles.ms}>{state === "done" && timings ? format.ms(timings[stage.key]) : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}
