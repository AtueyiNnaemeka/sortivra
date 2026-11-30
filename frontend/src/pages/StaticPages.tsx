import { ArrowRight, Bookmark } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { WEIGHTS } from "../api/types";
import { SaveButton } from "../components/JobCard";
import { EmptyState } from "../components/States";
import { salaryText, titleCase } from "../lib/format";
import { useSavedJobs } from "../state/profile";
import styles from "./StaticPages.module.css";

export function HowItWorks() {
  return (
    <div className={styles.wrap}>
      <section className={styles.band}>
        <div className="page">
          <p className={styles.kicker}>How it works</p>
          <h1>One score, five parts, fixed weights.</h1>
          <p className={styles.lede}>
            Every job that shares at least one skill (or a title word, if you only gave roles) is scored the same way. The highest K
            scores win. Nothing is learned from you and nothing is hidden.
          </p>
        </div>
      </section>
      <div className={`page ${styles.body}`}>
        <div className={`card ${styles.formula}`} aria-label="Score formula">
          <span className={styles.term}>score</span> =
          {WEIGHTS.map((w, i) => (
            <span key={w.key}>
              {i > 0 && " + "}
              <strong>{w.weight.toFixed(2)}</strong>·<span className={styles.term}>{w.label.toLowerCase()}</span>
            </span>
          ))}
        </div>
        <ol className={styles.parts}>
          {WEIGHTS.map((w) => (
            <li key={w.key} className="card">
              <div className={styles.partHead}>
                <h2>{w.label}</h2>
                <span className={styles.weight}>{Math.round(w.weight * 100)}%</span>
              </div>
              <div className={styles.weightBar} aria-hidden="true">
                <span style={{ width: `${(w.weight / 0.45) * 100}%` }} />
              </div>
              <p>{w.blurb}</p>
            </li>
          ))}
        </ol>
        <section className={styles.prose}>
          <h2>When data is missing</h2>
          <p>
            If an ad lists no skills, the skill weight moves to the meaning (semantic) part. If semantic scoring is switched off, its
            weight moves to skills. When an ad gives no experience requirement, or you leave cities, work modes or roles empty, that part
            scores a neutral 0.5. Ties are broken by job ID, so the same profile always gives the same order.
          </p>
          <h2>The path of one search</h2>
          <ol>
            <li>Your skills are normalised against an alias dictionary (for example “py” becomes “python”).</li>
            <li>The inverted index returns only jobs that share a skill with you, and facet sets and the AVL salary tree apply filters.</li>
            <li>Each pooled job gets its five component scores; cosine similarity runs in NumPy over the pooled embeddings.</li>
            <li>A bounded min-heap of size K keeps the best scores in O(m log K) time.</li>
            <li>The run is stored with its breakdown so the job detail can explain every rank.</li>
          </ol>
          <Link to="/start" className="btn">
            Try it with your skills <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}

export function Saved() {
  const saved = useSavedJobs();
  const location = useLocation();
  return (
    <div className={styles.wrap}>
      <section className={styles.band}>
        <div className="page">
          <p className={styles.kicker}>Saved jobs</p>
          <h1>{saved.length ? `${saved.length} saved job${saved.length === 1 ? "" : "s"}` : "Nothing saved yet"}</h1>
          <p className={styles.lede}>Saved jobs live in this browser only. Clearing site data removes them.</p>
        </div>
      </section>
      <div className={`page ${styles.body}`}>
        {saved.length === 0 ? (
          <EmptyState
            title="Save jobs from your results"
            action={
              <Link to="/start" className="btn">
                Start a search
              </Link>
            }
          >
            Use the <Bookmark size={14} aria-label="bookmark" style={{ verticalAlign: "-2px" }} /> button on any result card.
          </EmptyState>
        ) : (
          <ul className={styles.savedList}>
            {saved.map((job) => (
              <li key={job.job_id} className={`card ${styles.saved}`}>
                <div>
                  <h2>
                    <Link to={`/jobs/${encodeURIComponent(job.job_id)}`} state={{ background: location }}>
                      {job.title}
                    </Link>
                  </h2>
                  <p>
                    {[job.company, titleCase(job.location), salaryText(job.salary)].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <SaveButton job={job} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function NotFound() {
  return (
    <div className={`page ${styles.body}`} style={{ paddingTop: 64 }}>
      <EmptyState
        title="This page is not in the index"
        action={
          <Link to="/" className="btn">
            Back to the start
          </Link>
        }
      >
        The link may be old, or mistyped.
      </EmptyState>
    </div>
  );
}
