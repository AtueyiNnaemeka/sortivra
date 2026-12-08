import { ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { WEIGHTS } from "../api/types";
import { DataText } from "../components/DataText";
import { SaveButton } from "../components/JobCard";
import { ShareBar } from "../components/ShareBar";
import { EmptyState } from "../components/States";
import { useFormat } from "../i18n/useFormat";
import { useSavedJobs } from "../state/profile";
import styles from "./StaticPages.module.css";

export function HowItWorks() {
  const { t } = useTranslation(["howItWorks", "common"]);
  const format = useFormat();
  return (
    <div className={styles.wrap}>
      <section className={styles.band}>
        <div className="page">
          <p className={styles.kicker}>{t("kicker")}</p>
          <h1>{t("title")}</h1>
          <p className={styles.lede}>{t("lede")}</p>
        </div>
      </section>
      <div className={`page ${styles.body}`}>
        <div className={`card ${styles.formula}`} aria-label={t("formula")}>
          <span className={styles.term}>{t("scoreWord")}</span> =
          {WEIGHTS.map((w, i) => (
            <span key={w.key}>
              {i > 0 && " + "}
              <strong>{format.decimal(w.weight, 2)}</strong>·<span className={styles.term}>{t(`common:components.${w.key}.label`).toLocaleLowerCase(format.locale)}</span>
            </span>
          ))}
        </div>
        <ol className={styles.parts}>
          {WEIGHTS.map((w) => (
            <li key={w.key} className="card">
              <div className={styles.partHead}>
                <h2>{t(`common:components.${w.key}.label`)}</h2>
                <span className={styles.weight}>{Math.round(w.weight * 100)}%</span>
              </div>
              <div className={styles.weightBar} aria-hidden="true">
                <span style={{ width: `${(w.weight / 0.45) * 100}%` }} />
              </div>
              <p>{t(`common:components.${w.key}.blurb`)}</p>
            </li>
          ))}
        </ol>
        <section className={styles.prose}>
          <h2>{t("missing.title")}</h2>
          <p>{t("missing.text")}</p>
          <h2>{t("path.title")}</h2>
          <ol>
            <li>{t("path.s1")}</li>
            <li>{t("path.s2")}</li>
            <li>{t("path.s3")}</li>
            <li>{t("path.s4")}</li>
            <li>{t("path.s5")}</li>
          </ol>
          <Link to="/start" className="btn">
            <span>{t("cta")}</span> <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}

export function Saved() {
  const { t } = useTranslation(["states", "common"]);
  const format = useFormat();
  const saved = useSavedJobs();
  const location = useLocation();
  return (
    <div className={styles.wrap}>
      <section className={styles.band}>
        <div className="page">
          <p className={styles.kicker}>{t("saved.kicker")}</p>
          <h1>{t("saved.title", { count: saved.length })}</h1>
          <p className={styles.lede}>{t("saved.lede")}</p>
        </div>
      </section>
      <div className={`page ${styles.body}`}>
        {saved.length === 0 ? (
          <EmptyState
            title={t("saved.emptyTitle")}
            action={
              <Link to="/start" className="btn">
                {t("saved.cta")}
              </Link>
            }
          >
            {t("saved.emptyText")}
          </EmptyState>
        ) : (
          <>
          <ShareBar heading={t("common:share.headingSaved")} items={saved} />
          <ul className={styles.savedList}>
            {saved.map((job) => (
              <li key={job.job_id} className={`card ${styles.saved}`}>
                <div>
                  <h2>
                    <Link to={`/jobs/${encodeURIComponent(job.job_id)}`} state={{ background: location }}>
                      <DataText kind="title" value={job.title} fallbackEn={job.title_en} />
                    </Link>
                  </h2>
                  <p>
                    {[job.company, job.location ? format.label("location", job.location) : "", format.salary(job.salary)].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <SaveButton job={job} />
              </li>
            ))}
          </ul>
          </>
        )}
      </div>
    </div>
  );
}

export function NotFound() {
  const { t } = useTranslation("states");
  return (
    <div className={`page ${styles.body}`} style={{ paddingTop: 64 }}>
      <EmptyState
        title={t("notFound.title")}
        action={
          <Link to="/" className="btn">
            {t("notFound.cta")}
          </Link>
        }
      >
        {t("notFound.text")}
      </EmptyState>
    </div>
  );
}
