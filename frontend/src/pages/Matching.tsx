import { useQueryClient } from "@tanstack/react-query";
import { DataText } from "../components/DataText";
import { ArrowRight, Pause, Pencil } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ApiError, api } from "../api/client";
import { fetchRecommendations, recommendationKey } from "../api/hooks";
import type { Health, Recommendation, RecommendationRequest } from "../api/types";
import { EmptyState, ErrorState } from "../components/States";
import { StageProgress } from "../components/StageProgress";
import { errorMessage } from "../i18n/errors";
import { useFormat } from "../i18n/useFormat";
import { percent } from "../lib/format";
import { hasSearchableDraft, loadDraft, loadFilters, profileOf } from "../state/profile";
import { setSceneCards } from "../state/scene";
import { bus } from "../three/bus";
import { useTier } from "../three/capability";
import { buildTimeline, stageMs, STAGES } from "../three/timeline";
import styles from "./Matching.module.css";

const HOLD_MS = 4200;

/** Reduced motion / no WebGL: the same Top-K on a still, stepped HTML podium. */
function StaticPodium({ response }: { response: Recommendation }) {
  const { t } = useTranslation("results");
  const top = response.results.slice(0, 5);
  const order = [3, 1, 0, 2, 4].filter((i) => i < top.length);
  return (
    <ol className={styles.staticPodium} aria-label={t("matching.podiumAria")}>
      {order.map((i) => {
        const r = top[i];
        return (
          <li key={r.job_id} style={{ ["--h" as string]: `${40 + r.total_score * 120}px`, order: i }} data-rank={r.rank}>
            <div className={styles.staticCard}>
              <span className={styles.staticRank}>#{r.rank}</span>
              <span className={styles.staticScore}>{percent(r.total_score)}%</span>
              <span className={styles.staticTitle}>
                <DataText kind="title" value={r.title} />
              </span>
            </div>
            <span className={styles.staticStep} aria-hidden="true" />
          </li>
        );
      })}
    </ol>
  );
}

export function Matching() {
  const { t } = useTranslation(["results", "common", "states"]);
  const format = useFormat();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [tier] = useTier();
  const draft = useMemo(loadDraft, []);
  const request: RecommendationRequest = useMemo(
    () => ({ profile: profileOf(draft), k: draft.k, filters: loadFilters() }),
    [draft],
  );
  const [response, setResponse] = useState<Recommendation | null>(null);
  const [jobsIndexed, setJobsIndexed] = useState<number | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState(0);
  const [settled, setSettled] = useState(false);
  const [held, setHeld] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const doneRef = useRef(0);
  doneRef.current = done;

  const run = useCallback(async () => {
    setError(null);
    setResponse(null);
    setDone(0);
    setSettled(false);
    bus.timeline = null;
    bus.waitingSince = performance.now();
    setSceneCards([]);
    try {
      const [health, result] = await Promise.all([
        client.fetchQuery({ queryKey: ["health"], queryFn: () => api<Health>("/health"), staleTime: 60_000 }).catch(() => null),
        client.fetchQuery({ queryKey: recommendationKey(request), queryFn: () => fetchRecommendations(request), staleTime: 5 * 60_000 }),
      ]);
      setJobsIndexed(health?.jobs_indexed ?? null);
      setResponse(result);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError("Could not reach the search service", 0, "NETWORK"));
    }
  }, [client, request]);

  useEffect(() => {
    if (hasSearchableDraft(draft)) run();
    return () => {
      bus.timeline = null;
    };
  }, [run, draft, attempt]);

  // PRD 4.1 step 5: if the API is slower than 1 s, the stages advance on a timer until the response arrives
  useEffect(() => {
    if (response || error) return;
    const id = window.setInterval(() => {
      const waited = performance.now() - bus.waitingSince;
      if (waited > 1000) setDone((d) => Math.min(2, Math.max(d, Math.floor((waited - 1000) / 800) + 1)));
    }, 200);
    return () => window.clearInterval(id);
  }, [response, error]);

  // the response is in: drive the scene and the stage list from its real timings
  useEffect(() => {
    if (!response) return;
    const animated = tier !== "static";
    const cards = response.results.slice(0, 10).map((r) => ({
      rank: r.rank,
      title: r.title,
      company: r.company ?? r.location ?? "",
      score: r.total_score,
      matched: t("matching.skillsMatched", { count: r.matched_skills.length }),
    }));
    if (!animated) {
      setDone(STAGES.length);
      setSettled(true);
      return;
    }
    setSceneCards(cards);
    const start = performance.now() + 60;
    const timeline = buildTimeline(response, jobsIndexed ?? response.pool_size, start, doneRef.current, cards.length);
    bus.timeline = timeline;
    bus.invalidate();
    const timers = STAGES.map(({ key }, index) =>
      window.setTimeout(() => setDone((d) => Math.max(d, index + 1)), timeline.stages[key].end - performance.now()),
    );
    timers.push(window.setTimeout(() => setSettled(true), timeline.settled - performance.now()));
    return () => timers.forEach(window.clearTimeout);
  }, [response, jobsIndexed, tier, t]);

  // after the podium settles, continue to the full results unless the presenter holds the view
  useEffect(() => {
    if (!settled || held || !response || response.returned === 0) return;
    const id = window.setTimeout(() => navigate("/results"), tier === "static" ? 1800 : HOLD_MS);
    return () => window.clearTimeout(id);
  }, [settled, held, response, navigate, tier]);

  if (!hasSearchableDraft(draft)) return <Navigate to="/start" replace />;

  const timings = response ? stageMs(response.timings_ms) : null;
  const total = jobsIndexed ?? null;
  const summary = response
    ? done >= 2
      ? total != null
        ? t("matching.pool", { pool: format.count(response.pool_size), total: format.count(total) })
        : t("matching.poolUnknown", { pool: format.count(response.pool_size) })
      : t("matching.reading")
    : total != null
      ? t("matching.searching", { total: format.count(total) })
      : t("matching.searchingUnknown");

  return (
    <div className={styles.matching} data-tier={tier}>
      <section className={styles.panel} aria-labelledby="matching-title">
        <p className={styles.kicker}>{t("matching.kicker")}</p>
        <h1 id="matching-title">{settled && response ? (response.returned > 0 ? t("matching.done", { count: Math.min(response.returned, 10) }) : t("matching.none")) : t("matching.working")}</h1>
        <p className={styles.summary} aria-live="polite">
          {summary}
        </p>
        {!error && <StageProgress done={done} timings={timings} />}
        {error && (
          <div className={styles.errorBox}>
            <ErrorState
              message={errorMessage(error)}
              onRetry={() => setAttempt((n) => n + 1)}
              extra={
                <Link to="/start" className="btn btn-secondary">
                  {t("common:actions.editProfile")}
                </Link>
              }
            />
          </div>
        )}
        {response && settled && response.returned === 0 && (
          <div className={styles.errorBox}>
            <EmptyState
              title={t("states:empty.title")}
              action={
                <Link to="/start" className="btn">
                  {t("common:actions.editProfile")}
                </Link>
              }
            >
              {t("states:empty.hint")}
            </EmptyState>
          </div>
        )}
        {response && response.returned > 0 && (
          <>
            <p className={styles.server} aria-live="polite">
              {settled ? (
                <>
                  <span>{t("matching.serverTime", { count: response.returned, ms: format.ms(response.timings_ms.total) })}</span>{" "}
                  {response.returned < draft.k && <span>{t("matching.onlyMatched", { count: response.returned })}</span>}
                </>
              ) : (
                "\u00a0"
              )}
            </p>
            <div className={styles.actions}>
              <Link to="/results" className="btn btn-accent">
                <span>{t("matching.seeAll", { count: response.returned })}</span> <ArrowRight size={18} aria-hidden="true" />
              </Link>
              {settled && !held && (
                <button type="button" className="btn btn-ghost-dark" onClick={() => setHeld(true)}>
                  <Pause size={16} aria-hidden="true" /> <span>{t("matching.stay")}</span>
                </button>
              )}
              <Link to="/start" className="btn btn-ghost-dark">
                <Pencil size={16} aria-hidden="true" /> <span>{t("common:actions.editProfile")}</span>
              </Link>
            </div>
            {settled && !held && <p className={styles.auto}>{t("matching.opening")}</p>}
          </>
        )}
      </section>
      {tier === "static" && response && response.returned > 0 && <StaticPodium response={response} />}
      {response && response.returned > 10 && tier !== "static" && settled && (
        <p className={styles.note}>{t("matching.podiumNote", { count: response.returned })}</p>
      )}
    </div>
  );
}
