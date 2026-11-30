import { Bookmark, BookmarkCheck, Briefcase, MapPin, Wallet } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import type { Result } from "../api/types";
import { salaryText, titleCase } from "../lib/format";
import { toggleSaved, useSavedJobs } from "../state/profile";
import styles from "./JobCard.module.css";
import { ScoreRing } from "./ScoreRing";

export function SkillChips({ matched, missing, limit = 4 }: { matched: string[]; missing: string[]; limit?: number }) {
  // show `limit` chips in total, keeping at least one missing skill visible when there is one
  const shownMatched = matched.slice(0, missing.length ? limit - 1 : limit);
  const shownMissing = missing.slice(0, limit - shownMatched.length);
  const hidden = matched.length + missing.length - shownMatched.length - shownMissing.length;
  return (
    <ul className={styles.chips} aria-label="Skills">
      {shownMatched.map((skill) => (
        <li key={`m-${skill}`} className="chip chip-matched">
          <span className="visually-hidden">Matched: </span>
          {skill}
        </li>
      ))}
      {shownMissing.map((skill) => (
        <li key={`x-${skill}`} className="chip chip-missing">
          <span className="visually-hidden">Missing: </span>
          {skill}
        </li>
      ))}
      {hidden > 0 && <li className="chip chip-more">+{hidden}</li>}
    </ul>
  );
}

export function SaveButton({ job }: { job: Pick<Result, "job_id" | "title" | "company" | "location" | "salary"> }) {
  const saved = useSavedJobs().some((item) => item.job_id === job.job_id);
  return (
    <button
      type="button"
      className="icon-btn"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${job.title} from saved jobs` : `Save ${job.title}`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleSaved({ job_id: job.job_id, title: job.title, company: job.company, location: job.location, salary: job.salary });
      }}
    >
      {saved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
    </button>
  );
}

/** PRD 12.3 JobCard: rank, title, company, location, salary, score ring, matched/missing chips (4 then +N), save. */
export function JobCard({ result, runId, index = 0 }: { result: Result; runId: string; index?: number }) {
  const location = useLocation();
  return (
    <article className={`card ${styles.card}`} style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}>
      <span className={styles.rank} aria-label={`Rank ${result.rank}`}>
        #{result.rank}
      </span>
      <div className={styles.body}>
        <h3 className={styles.title}>
          <Link
            to={`/jobs/${encodeURIComponent(result.job_id)}?run=${runId}`}
            state={{ background: location }}
            className={styles.link}
          >
            {result.title}
          </Link>
        </h3>
        <p className={styles.company}>{result.company ?? "Company not named in the ad"}</p>
        <ul className={styles.meta}>
          {result.location && (
            <li>
              <MapPin size={15} aria-hidden="true" /> {titleCase(result.location)}
            </li>
          )}
          <li>
            <Wallet size={15} aria-hidden="true" /> {salaryText(result.salary)}
          </li>
          {result.employment_type && (
            <li>
              <Briefcase size={15} aria-hidden="true" /> {result.employment_type}
            </li>
          )}
        </ul>
        <SkillChips matched={result.matched_skills} missing={result.missing_skills} />
      </div>
      <div className={styles.side}>
        <ScoreRing score={result.total_score} />
        <SaveButton job={result} />
      </div>
    </article>
  );
}
