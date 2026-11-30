import { ArrowDown, ArrowRight, Binary, Database, GitBranch, Layers, ListOrdered, Sparkles } from "lucide-react";
import { useEffect } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useHealth } from "../api/hooks";
import { Footer } from "../components/AppShell";
import { ScoreRing } from "../components/ScoreRing";
import { useFormat } from "../i18n/useFormat";
import { bus } from "../three/bus";
import styles from "./Landing.module.css";

function useScrollProgress() {
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      bus.scroll = max > 0 ? window.scrollY / max : 0;
      bus.invalidate();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      bus.scroll = 0;
    };
  }, []);
}

const STEP_KEYS = ["s1", "s2", "s3"] as const;

// Illustrative sample card (brand and technical tokens are never translated)
const SAMPLE = { title: "Data Engineer", matched: ["Python", "SQL", "ETL"], missing: "Airflow" };

const ENGINE = [
  { icon: Layers, key: "inverted" },
  { icon: ListOrdered, key: "heap" },
  { icon: GitBranch, key: "avl" },
  { icon: Binary, key: "binary" },
  { icon: Database, key: "hash" },
  { icon: Sparkles, key: "embedding" },
] as const;

export function Landing() {
  useScrollProgress();
  const { t } = useTranslation(["landing", "common"]);
  const format = useFormat();
  const health = useHealth();
  const jobs = health.data?.jobs_indexed;
  return (
    <div className={styles.landing}>
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={`page ${styles.heroInner}`}>
          <div className={styles.copy}>
            <p className={styles.kicker}>
              <span className={styles.kickerDot} aria-hidden="true" /> <span translate="no">{t("kicker")}</span>
            </p>
            <h1 id="hero-title">
              <Trans t={t} i18nKey="headline" components={{ em: <em /> }} />
            </h1>
            <p className={styles.lede}>{t("lede")}</p>
            <div className={styles.ctas}>
              <Link to="/start" className="btn btn-accent btn-lg">
                <span>{t("cta.primary")}</span> <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link to="/how-it-works" className="btn btn-ghost-dark btn-lg">
                {t("cta.secondary")}
              </Link>
            </div>
            <dl className={styles.stats}>
              <div>
                <dt>{t("stats.jobs")}</dt>
                <dd>{jobs != null ? format.count(jobs) : "…"}</dd>
              </div>
              <div>
                <dt>{t("stats.search")}</dt>
                <dd>{t("stats.searchValue")}</dd>
              </div>
              <div>
                <dt>{t("stats.semantic")}</dt>
                <dd>{health.data ? (health.data.semantic_enabled ? t("common:state.on") : t("common:state.off")) : "…"}</dd>
              </div>
            </dl>
          </div>

          <figure className={styles.sample} aria-label={t("sample.label")}>
            <div className={styles.sampleHead}>
              <span className={styles.sampleRank}>#1</span>
              <ScoreRing score={0.87} size={72} onDark />
            </div>
            <p className={styles.sampleTitle} translate="no">{SAMPLE.title}</p>
            <p className={styles.sampleMeta}>{t("sample.meta")}</p>
            <ul className={styles.sampleChips} translate="no">
              {SAMPLE.matched.map((skill) => (
                <li key={skill} className="chip chip-matched">
                  {skill}
                </li>
              ))}
              <li className="chip chip-missing">
                <span className="visually-hidden" translate="yes">{t("common:jobCard.missing")}</span> <span>{SAMPLE.missing}</span>
              </li>
            </ul>
            <div className={styles.sampleBars} aria-hidden="true">
              {[0.86, 0.79, 1, 1, 0.5].map((v, i) => (
                <span key={i} style={{ ["--v" as string]: v }} />
              ))}
            </div>
            <figcaption>{t("sample.caption")}</figcaption>
          </figure>
        </div>
        <a href="#how" className={styles.scrollCue}>
          <ArrowDown size={16} aria-hidden="true" /> <span>{t("cta.cue")}</span>
        </a>
      </section>

      <section id="how" className={styles.band} aria-labelledby="how-title">
        <div className="page">
          <p className={styles.kicker}>{t("how.kicker")}</p>
          <h2 id="how-title" className={styles.bandTitle}>
            {t("how.title")}
          </h2>
          <ol className={styles.steps}>
            {STEP_KEYS.map((step, index) => (
              <li key={step}>
                <span className={styles.stepNo}>{index + 1}</span>
                <h3>{t(`how.${step}.title`)}</h3>
                <p>{t(`how.${step}.text`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={styles.band} aria-labelledby="engine-title">
        <div className="page">
          <p className={styles.kicker}>{t("engine.kicker")}</p>
          <h2 id="engine-title" className={styles.bandTitle}>
            {t("engine.title")}
          </h2>
          <ul className={styles.engine}>
            {ENGINE.map(({ icon: Icon, key }) => (
              <li key={key}>
                <Icon size={22} aria-hidden="true" />
                <h3>{t(`engine.${key}.name`)}</h3>
                <p>{t(`engine.${key}.text`)}</p>
              </li>
            ))}
          </ul>
          <p className={styles.engineNote}>
            <Trans t={t} i18nKey="engine.note" components={{ insights: <Link to="/insights" /> }} />
          </p>
        </div>
      </section>

<section className={`${styles.band} ${styles.final}`} aria-labelledby="final-title">
        <div className="page">
          <h2 id="final-title">{t("final.title")}</h2>
          <p>{t("final.text")}</p>
          <Link to="/start" className="btn btn-ghost-dark btn-lg">
            <span>{t("final.cta")}</span> <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <Footer dark />
    </div>
  );
}
