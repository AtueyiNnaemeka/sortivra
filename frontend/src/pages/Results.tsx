import { Pencil, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useHealth, useRecommendations } from "../api/hooks";
import type { Filters } from "../api/types";
import { EMPTY_FILTERS } from "../api/types";
import { FilterPanel } from "../components/FilterPanel";
import { JobCard } from "../components/JobCard";
import { CardSkeletons, EmptyState, ErrorState } from "../components/States";
import { formatCount, ms } from "../lib/format";
import { hasSearchableDraft, loadDraft, loadFilters, profileOf, saveDraft, saveFilters } from "../state/profile";
import styles from "./Results.module.css";

const K_OPTIONS = [5, 10, 20, 50];

export function Results() {
  const [draft, setDraft] = useState(loadDraft);
  const [filters, setFilters] = useState<Filters>(loadFilters);
  const health = useHealth();
  const searchable = hasSearchableDraft(draft);
  const request = useMemo(
    () => (searchable ? { profile: profileOf(draft), k: draft.k, filters } : null),
    [draft, filters, searchable],
  );
  const query = useRecommendations(request);
  useEffect(() => saveFilters(filters), [filters]);
  useEffect(() => {
    document.title = query.data ? `Top ${query.data.returned} matches · Sortivra` : "Results · Sortivra";
  }, [query.data]);

  if (!searchable) return <Navigate to="/start" replace />;

  const data = query.data;
  const updating = query.isFetching && query.isPlaceholderData;
  const filtered = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);

  return (
    <div className={styles.results}>
      <section className={styles.band} aria-labelledby="results-title">
        <div className={`page ${styles.bandInner}`}>
          <div>
            <p className={styles.kicker}>Your ranked shortlist</p>
            <h1 id="results-title" aria-live="polite">
              {data ? (
                <>
                  Top {formatCount(data.returned)} of {formatCount(data.pool_size)} jobs checked
                  <span className={styles.time}> in {ms(data.timings_ms.total)}</span>
                </>
              ) : query.isError ? (
                "Results unavailable"
              ) : (
                "Ranking your matches…"
              )}
            </h1>
            <ul className={styles.profileChips} aria-label="Your profile">
              {draft.skills.slice(0, 8).map((s) => (
                <li key={s} className="chip chip-matched">
                  {s}
                </li>
              ))}
              {draft.skills.length > 8 && <li className="chip chip-more">+{draft.skills.length - 8} skills</li>}
              {draft.target_roles.map((r) => (
                <li key={r} className={styles.role}>
                  {r}
                </li>
              ))}
            </ul>
          </div>
          <div className={styles.bandActions}>
            <label className={styles.kSelect}>
              <span>Show</span>
              <select
                className="input"
                value={draft.k}
                onChange={(event) => {
                  const next = { ...draft, k: Number(event.target.value) };
                  saveDraft(next);
                  setDraft(next);
                }}
              >
                {K_OPTIONS.map((k) => (
                  <option key={k} value={k}>
                    Top {k}
                  </option>
                ))}
              </select>
            </label>
            <Link to="/start" className="btn btn-ghost-dark">
              <Pencil size={16} aria-hidden="true" /> Edit profile
            </Link>
          </div>
        </div>
      </section>

      <div className={`page ${styles.layout}`}>
        <FilterPanel filters={filters} onChange={setFilters} />
        <section className={styles.list} aria-busy={query.isFetching} aria-label="Ranked jobs">
          {query.isPending && <CardSkeletons count={Math.min(draft.k, 6)} />}
          {query.isError && !data && <ErrorState message={query.error.message} onRetry={() => query.refetch()} />}
          {data && data.returned === 0 && (
            <EmptyState
              title="No jobs matched your skills yet"
              action={
                <>
                  {filtered && (
                    <button type="button" className="btn btn-secondary" onClick={() => setFilters(EMPTY_FILTERS)}>
                      <RotateCcw size={16} aria-hidden="true" /> Clear filters
                    </button>
                  )}
                  <Link to="/start" className="btn">
                    Edit profile
                  </Link>
                </>
              }
            >
              {filtered ? "Remove a filter, or add a skill or target role to widen the search." : "Add a skill or a target role to widen the search."}
            </EmptyState>
          )}
          {data && data.returned > 0 && (
            <>
              {data.returned < draft.k && (
                <p className={styles.note} role="status">
                  Only {data.returned} job{data.returned === 1 ? "" : "s"} matched; showing all of them.
                </p>
              )}
              <ol className={styles.cards} data-updating={updating}>
                {data.results.map((result, index) => (
                  <li key={result.job_id}>
                    <JobCard result={result} runId={data.run_id} index={index} />
                  </li>
                ))}
              </ol>
              <p className={styles.footnote}>
                Scored with {data.scoring_version} on index {data.index_version}
                {health.data ? ` · semantic scoring ${health.data.semantic_enabled ? "on" : "off"}` : ""}. Saved jobs stay in this
                browser only.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
