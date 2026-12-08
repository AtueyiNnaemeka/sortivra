import { ExternalLink, GraduationCap } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { LearnNext as LearnNextRow } from "../api/types";
import { DataText } from "./DataText";
import { labelFor } from "../i18n/dataLabels";
import { useFormat } from "../i18n/useFormat";
import styles from "./LearnNext.module.css";

/**
 * The skill-gap insight: which missing skills the candidate's matching jobs ask for most, and how many ads each one
 * would turn into a full skill match. Computed on the server over the same filtered pool as the ranking.
 * Each skill links to a course search, using the English name so "tiếng anh" searches for "English".
 */
export function courseUrl(skill: string): string {
  return `https://www.coursera.org/search?query=${encodeURIComponent(labelFor("skill", skill, "en"))}`;
}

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
              <span className={`chip chip-missing ${styles.skill}`} translate="no">
                <DataText kind="skill" value={row.skill} />
              </span>
              <span className={styles.bar} aria-hidden="true">
                <span style={{ width: `${Math.max(4, (row.jobs / top) * 100)}%` }} />
              </span>
              <span className={styles.facts}>
                <span>{t("learn.jobs", { count: row.jobs, formatted: format.count(row.jobs) })}</span>
                {row.unlocks > 0 && <strong>{t("learn.unlocks", { count: row.unlocks })}</strong>}
              </span>
              <a className={`${styles.course} no-print`} href={courseUrl(row.skill)} target="_blank" rel="noopener noreferrer">
                <span>{t("learn.course")}</span>
                <span className="visually-hidden">
                  {" "}
                  {t("learn.courseFor", { skill: format.label("skill", row.skill) })}
                </span>
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
