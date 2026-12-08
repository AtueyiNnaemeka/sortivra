import { Pencil, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link, Navigate } from "react-router-dom";
import { useHealth, useRecommendations } from "../api/hooks";
import type { Filters } from "../api/types";
import { EMPTY_FILTERS } from "../api/types";
import { FilterPanel } from "../components/FilterPanel";
import { JobCard } from "../components/JobCard";
import { LearnNext } from "../components/LearnNext";
import { ShareBar } from "../components/ShareBar";
import { CardSkeletons, EmptyState, ErrorState } from "../components/States";
import { errorMessage } from "../i18n/errors";
import { useFormat } from "../i18n/useFormat";
import { hasSearchableDraft, loadDraft, loadFilters, profileOf, saveDraft, saveFilters } from "../state/profile";
import styles from "./Results.module.css";

const K_OPTIONS = [5, 10, 20, 50];

export function Results() {
  const { t } = useTranslation(["results", "common", "states"]);
  const format = useFormat();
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
    document.title = query.data ? t("common:titles.resultsCount", { count: query.data.returned }) : t("common:titles.results");
  }, [query.data, t]);

  if (!searchable) return <Navigate to="/start" replace />;

  const data = query.data;
  const updating = query.isFetching && query.isPlaceholderData;
  const filtered = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);

  return (
    <div className={styles.results}>
      <section className={styles.band} aria-labelledby="results-title">
        <div className={`page ${styles.bandInner}`}>
          <div>
            <p className={styles.kicker}>{t("hero.kicker")}</p>
            <h1 id="results-title" aria-live="polite">
              {data ? (
                <Trans
                  t={t}
                  i18nKey="hero.title"
                  values={{ count: data.returned, pool: format.count(data.pool_size), ms: format.ms(data.timings_ms.total) }}
                  components={{ time: <span className={styles.time} /> }}
                />
              ) : query.isError ? (
                t("hero.unavailable")
              ) : (
                t("hero.loading")
              )}
            </h1>
            <ul className={styles.profileChips} aria-label={t("hero.profile")}>
              {draft.skills.slice(0, 8).map((s) => (
                <li key={s} className="chip chip-matched" translate="no">
                  {s}
                </li>
              ))}
              {draft.skills.length > 8 && <li className="chip chip-more">{t("hero.moreSkills", { count: draft.skills.length - 8 })}</li>}
              {draft.target_roles.map((r) => (
                <li key={r} className={styles.role}>
                  {r}
                </li>
              ))}
            </ul>
          </div>
          <div className={styles.bandActions}>
            <label className={styles.kSelect}>
              <span>{t("hero.show")}</span>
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
                    {t("hero.topK", { count: k })}
                  </option>
                ))}
              </select>
            </label>
            <Link to="/start" className="btn btn-ghost-dark">
              <Pencil size={16} aria-hidden="true" /> <span>{t("common:actions.editProfile")}</span>
            </Link>
          </div>
        </div>
      </section>

      <div className={`page ${styles.layout}`}>
        <FilterPanel filters={filters} onChange={setFilters} />
        <section className={styles.list} aria-busy={query.isFetching} aria-label={t("list.aria")}>
          {query.isPending && <CardSkeletons count={Math.min(draft.k, 6)} />}
          {query.isError && !data && <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />}
          {data && data.returned === 0 && (
            <EmptyState
              title={t("states:empty.title")}
              action={
                <>
                  {filtered && (
                    <button type="button" className="btn btn-secondary" onClick={() => setFilters(EMPTY_FILTERS)}>
                      <RotateCcw size={16} aria-hidden="true" /> <span>{t("states:empty.clearFilters")}</span>
                    </button>
                  )}
                  <Link to="/start" className="btn">
                    {t("common:actions.editProfile")}
                  </Link>
                </>
              }
            >
              {filtered ? t("states:empty.hintFiltered") : t("states:empty.hintPlain")}
            </EmptyState>
          )}
          {data && data.returned > 0 && (
            <>
              {data.returned < draft.k && (
                <p className={styles.note} role="status">
                  {t("list.only", { count: data.returned })}
                </p>
              )}
              <ShareBar
                heading={t("common:share.headingResults")}
                items={data.results.map((r) => ({ ...r, score: r.total_score }))}
              />
              {data.learn_next && <LearnNext rows={data.learn_next} pool={data.pool_size} />}
              <ol className={styles.cards} data-updating={updating}>
                {data.results.map((result, index) => (
                  <li key={result.job_id}>
                    <JobCard result={result} runId={data.run_id} index={index} />
                  </li>
                ))}
              </ol>
              <p className={styles.footnote}>
                {health.data
                  ? t("list.footerSemantic", {
                      version: data.scoring_version,
                      index: data.index_version,
                      state: health.data.semantic_enabled ? t("common:state.on") : t("common:state.off"),
                    })
                  : t("list.footer", { version: data.scoring_version, index: data.index_version })}
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
