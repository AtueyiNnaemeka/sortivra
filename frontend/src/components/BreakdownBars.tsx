import { WEIGHTS, type Breakdown } from "../api/types";
import { percent } from "../lib/format";
import styles from "./BreakdownBars.module.css";

/** PRD 12.3: five horizontal bars with weights. Each bar shows the component score; the label shows its share of the total. */
export function BreakdownBars({ breakdown }: { breakdown: Breakdown }) {
  return (
    <dl className={styles.bars}>
      {WEIGHTS.map(({ key, label, weight }) => {
        const value = breakdown[key];
        return (
          <div key={key} className={styles.row}>
            <dt>
              <span className={styles.name}>{label}</span>
              <span className={styles.weight}>× {weight.toFixed(2)}</span>
            </dt>
            <dd>
              <div
                className={styles.track}
                role="meter"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent(value)}
                aria-label={`${label} score`}
              >
                <div className={styles.fill} style={{ width: `${percent(value)}%` }} />
              </div>
              <span className={styles.value}>
                {percent(value)}
                <small> → +{(value * weight * 100).toFixed(1)}</small>
              </span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
