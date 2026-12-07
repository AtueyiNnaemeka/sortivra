import { GraduationCap } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { LearnNext as LearnNextRow } from "../api/types";
import { isMapped } from "../i18n/dataLabels";
import { detectLang } from "../i18n/text";
import { useFormat } from "../i18n/useFormat";
import styles from "./LearnNext.module.css";

/**
 * The skill-gap insight: which missing skills the candidate's matching jobs ask for most, and how many ads each one
 * would turn into a full skill match. Computed on the server over the same filtered pool as the ranking.
 */
export function LearnNext({ rows, pool }: { rows: LearnNextRow[]; pool: number }) {
  const { t } = useTranslation("results");
  const format = useFormat();
  const top = rows[0]?.jobs ?? 1;
  return (
    <section className={`card ${styles.card}`} aria-labelledby="learn-title">
      <div className={styles.head}>
        <GraduationCap size={20} aria-hidden="true" />
        <h2 id="learn-title">{t("learn.title")}</h2>
      </div>
      <p className={styles.lede}>{t("learn.lede", { pool: format.count(pool) })}</p>
      {rows.length === 0 ? (
        <p className="field-hint">{t("learn.none")}</p>
      ) : (
        <ol className={styles.rows} aria-label={t("learn.aria")}>
          {rows.map((row) => (
            <li key={row.skill} className={styles.row}>
              <span className={`chip chip-missing ${styles.skill}`} translate="no" lang={isMapped("skill", row.skill) ? undefined : detectLang(row.skill)}>
                {format.label("skill", row.skill)}
              </span>
              <span className={styles.bar} aria-hidden="true">
                <span style={{ width: `${Math.max(4, (row.jobs / top) * 100)}%` }} />
              </span>
              <span className={styles.facts}>
                <span>{t("learn.jobs", { count: row.jobs, formatted: format.count(row.jobs) })}</span>
                {row.unlocks > 0 && <strong>{t("learn.unlocks", { count: row.unlocks })}</strong>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
