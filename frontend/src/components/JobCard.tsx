import { GraduationCap, Bookmark, BookmarkCheck, Briefcase, MapPin, Wallet } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import type { Result } from "../api/types";
import { useFormat } from "../i18n/useFormat";
import { toggleSaved, useSavedJobs } from "../state/profile";
import styles from "./JobCard.module.css";
import { machineLabel } from "../i18n/dataLabels";
import { DataText } from "./DataText";
import { MatchFeedback } from "./MatchFeedback";
import { ScoreRing } from "./ScoreRing";

/** Skill names come from the backend as canonical names. Tool names (python, sql) are never translated; Vietnamese skill names get an English label. */
export function SkillChips({ matched, missing, limit = 4 }: { matched: string[]; missing: string[]; limit?: number }) {
  const { t } = useTranslation();
  // show `limit` chips in total, keeping at least one missing skill visible when there is one
  const shownMatched = matched.slice(0, missing.length ? limit - 1 : limit);
  const shownMissing = missing.slice(0, limit - shownMatched.length);
  const hidden = matched.length + missing.length - shownMatched.length - shownMissing.length;
  return (
    <ul className={styles.chips} aria-label={t("jobCard.skills")}>
      {shownMatched.map((skill) => (
        <li key={`m-${skill}`} className="chip chip-matched" translate="no">
          <span className="visually-hidden" translate="yes">{t("jobCard.matched")}</span>
          <DataText kind="skill" value={skill} />
        </li>
      ))}
      {shownMissing.map((skill) => (
        <li key={`x-${skill}`} className="chip chip-missing" translate="no">
          <span className="visually-hidden" translate="yes">{t("jobCard.missing")}</span>
          <DataText kind="skill" value={skill} />
        </li>
      ))}
      {hidden > 0 && <li className="chip chip-more">{t("jobCard.more", { count: hidden })}</li>}
    </ul>
  );
}

export function SaveButton({ job }: { job: Pick<Result, "job_id" | "title" | "company" | "location" | "salary"> & { title_en?: string } }) {
  const { t } = useTranslation();
  const saved = useSavedJobs().some((item) => item.job_id === job.job_id);
  return (
    <button
      type="button"
      className="icon-btn"
      aria-pressed={saved}
      aria-label={saved ? t("actions.unsave", { title: job.title }) : t("actions.save", { title: job.title })}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleSaved({
          job_id: job.job_id,
          title: job.title,
          title_en: job.title_en ?? machineLabel("title", job.title),
          company: job.company,
          location: job.location,
          salary: job.salary,
        });
      }}
    >
      {saved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
    </button>
  );
}

/**
 * PRD 12.3 JobCard: rank, title, company, location, salary, score ring, matched/missing chips (4 then +N), save,
 * and a "useful match?" vote.
 * The dataset has no company for any job, so the line is omitted instead of repeating "company not named" on every card;
 * the job detail states it once.
 */
export function JobCard({ result, runId, index = 0 }: { result: Result; runId: string; index?: number }) {
  const { t } = useTranslation();
  const format = useFormat();
  const location = useLocation();
  return (
    <article className={`card ${styles.card}`} style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}>
      <span className={styles.rank} aria-label={t("jobCard.rank", { rank: result.rank })}>
        #{result.rank}
      </span>
      <div className={styles.body}>
        <h3 className={styles.title}>
          <Link
            to={`/jobs/${encodeURIComponent(result.job_id)}?run=${runId}`}
            state={{ background: location }}
            className={styles.link}
          >
            <DataText kind="title" value={result.title} />
          </Link>
        </h3>
        {result.company && <p className={styles.company}>{result.company}</p>}
        <ul className={styles.meta}>
          {result.location && (
            <li>
              <MapPin size={15} aria-hidden="true" /> <span>{format.label("location", result.location)}</span>
            </li>
          )}
          <li>
            <Wallet size={15} aria-hidden="true" /> <span>{format.salary(result.salary)}</span>
          </li>
          {result.employment_type && (
            <li>
              <Briefcase size={15} aria-hidden="true" /> <span>{format.label("employment_type", result.employment_type)}</span>
            </li>
          )}
          {result.entry_level && (
            <li>
              <span className={styles.graduate}>
                <GraduationCap size={15} aria-hidden="true" /> {t("jobCard.graduate")}
              </span>
            </li>
          )}
        </ul>
        <SkillChips matched={result.matched_skills} missing={result.missing_skills} />
        <MatchFeedback runId={runId} jobId={result.job_id} />
      </div>
      <div className={styles.side}>
        <ScoreRing score={result.total_score} />
        <SaveButton job={result} />
      </div>
    </article>
  );
}
