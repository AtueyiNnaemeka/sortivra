import { useTranslation } from "react-i18next";
import { WEIGHTS, type Breakdown } from "../api/types";
import { useFormat } from "../i18n/useFormat";
import { percent } from "../lib/format";
import styles from "./BreakdownBars.module.css";

/** PRD 12.3: five horizontal bars with weights. Each bar shows the component score; the label shows its share of the total. */
export function BreakdownBars({ breakdown }: { breakdown: Breakdown }) {
  const { t } = useTranslation(["common", "job"]);
  const format = useFormat();
  return (
    <dl className={styles.bars}>
      {WEIGHTS.map(({ key, weight }) => {
        const value = breakdown[key];
        const name = t(`common:components.${key}.label`);
        return (
          <div key={key} className={styles.row}>
            <dt>
              <span className={styles.name}>{name}</span>
              <span className={styles.weight}>× {format.decimal(weight, 2)}</span>
            </dt>
            <dd>
              <div
                className={styles.track}
                role="meter"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent(value)}
                aria-label={t("job:scoreOf", { name })}
              >
                <div className={styles.fill} style={{ width: `${percent(value)}%` }} />
              </div>
              <span className={styles.value}>
                {percent(value)}
                <small> → +{format.decimal(value * weight * 100, 1)}</small>
              </span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
