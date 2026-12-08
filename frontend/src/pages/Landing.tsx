import { ArrowRight, Check, Clock, FileSearch, Gift, Inbox, ListChecks, MapPin, SearchX, Sparkles, Upload, UserX } from "lucide-react";
import { useEffect } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useFiltersMeta, useHealth } from "../api/hooks";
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

const IMG = "/img/landing/";
// Illustrative sample card (brand and technical tokens are never translated)
const SAMPLE = { title: "Data Analyst", matched: ["SQL", "Excel", "Power BI"], missing: "Python" };
const PAINS = [
  { key: "p1", icon: Inbox },
  { key: "p2", icon: FileSearch },
  { key: "p3", icon: SearchX },
] as const;
const STEPS = [
  { key: "s1", icon: Upload },
  { key: "s2", icon: ListChecks },
  { key: "s3", icon: Sparkles },
] as const;
const FEATURES = [
  { key: "explain", photo: "feature-laptop.webp", alt: "photoLaptop" },
  { key: "learn", photo: "feature-interview.webp", alt: "photoInterview" },
  { key: "language", photo: "feature-team.webp", alt: "photoTeam" },
] as const;
const PERSONAS = [
  { key: "vn", photo: "persona-vn.webp" },
  { key: "uk", photo: "persona-uk.webp" },
  { key: "start", photo: "persona-start.webp" },
] as const;
// whole cities only (the location facet also holds districts such as Hà Đông)
const CITIES = ["hà nội", "hồ chí minh", "hải phòng", "đà nẵng", "bắc ninh", "cần thơ"];
const FAQ = ["q1", "q2", "q3", "q4"] as const;
const BULLETS = ["b1", "b2", "b3"] as const;

export function Landing() {
  useScrollProgress();
  const { t } = useTranslation(["landing", "common"]);
  const format = useFormat();
  const health = useHealth();
  const meta = useFiltersMeta();
  const jobs = health.data?.jobs_indexed;
  const categories = (meta.data?.categories ?? []).filter((c) => c.value !== "nhóm_nghề_khác");
  const cities = CITIES.map((city) => meta.data?.locations.find((l) => l.value === city)).filter((c) => c != null)
    .sort((a, b) => b.count - a.count);
  const num = (value: number | undefined) => (value != null ? format.count(value) : "…");

  return (
    <div className={styles.landing}>
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={`page ${styles.heroInner}`}>
          <div className={styles.copy}>
            <p className={styles.kicker}>
              <span className={styles.kickerDot} aria-hidden="true" /> <span>{t("kicker")}</span>
            </p>
            <h1 id="hero-title">
              <Trans t={t} i18nKey="headline" components={{ em: <em /> }} />
            </h1>
            <p className={styles.lede}>{t("lede")}</p>
            <div className={styles.ctas}>
              <Link to="/start" className="btn btn-accent btn-lg">
                <span>{t("cta.primary")}</span> <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <a href="#how" className="btn btn-ghost-dark btn-lg">
                {t("cta.secondary")}
              </a>
            </div>
            <ul className={styles.trust}>
              <li>
                <Gift size={16} aria-hidden="true" /> {t("trust.free")}
              </li>
              <li>
                <UserX size={16} aria-hidden="true" /> {t("trust.noAccount")}
              </li>
              <li>
                <Clock size={16} aria-hidden="true" /> {t("trust.time")}
              </li>
            </ul>
          </div>

          <div className={styles.visual}>
            <img className={styles.heroPhoto} src={`${IMG}hero-graduate.webp`} alt={t("photoAlt")} width={900} height={1125} fetchPriority="high" />
            <figure className={styles.sample} aria-label={t("sample.label")}>
              <div className={styles.sampleHead}>
                <ScoreRing score={0.87} size={56} />
                <div>
                  <p className={styles.sampleTitle} translate="no">
                    {SAMPLE.title}
                  </p>
                  <p className={styles.sampleMeta}>{t("sample.meta")}</p>
                </div>
              </div>
              <ul className={styles.sampleChips} translate="no">
                {SAMPLE.matched.map((skill) => (
                  <li key={skill} className="chip chip-matched">
                    {skill}
                  </li>
                ))}
              </ul>
              <figcaption className="visually-hidden">{t("sample.caption")}</figcaption>
            </figure>
            <p className={styles.learnPill}>
              <Sparkles size={15} aria-hidden="true" /> <span>{t("sample.learn")}:</span> <strong translate="no">{SAMPLE.missing}</strong>
            </p>
          </div>
        </div>
      </section>

      <section className={styles.proof} aria-label={t("gap.kicker")}>
        <dl className={`page ${styles.proofGrid}`}>
          <div>
            <dt>{t("proof.jobs")}</dt>
            <dd>{num(jobs)}</dd>
          </div>
          <div>
            <dt>{t("proof.entry")}</dt>
            <dd>{num(meta.data?.entry_level_jobs)}</dd>
          </div>
          <div>
            <dt>{t("proof.industries")}</dt>
            <dd>{meta.data ? format.count(categories.length) : "…"}</dd>
          </div>
          <div>
            <dt>{t("proof.languages")}</dt>
            <dd>2</dd>
          </div>
        </dl>
      </section>

      <section className={`${styles.band} ${styles.tint}`} aria-labelledby="gap-title">
        <div className={`page ${styles.gap}`}>
          <div className={styles.gapCopy}>
            <p className="eyebrow">{t("gap.kicker")}</p>
            <h2 id="gap-title" className={styles.title}>
              {t("gap.title")}
            </h2>
            <p className={styles.sectionLede}>{t("gap.lede")}</p>
          </div>
          <ul className={styles.pains}>
            {PAINS.map(({ key, icon: Icon }) => (
              <li key={key}>
                <Icon size={22} aria-hidden="true" />
                <div>
                  <h3>{t(`gap.${key}.title`)}</h3>
                  <p>{t(`gap.${key}.text`)}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className={styles.bridge}>{t("gap.bridge")}</p>
        </div>
      </section>

      <section id="how" className={styles.band} aria-labelledby="how-title">
        <div className="page">
          <p className="eyebrow">{t("how.kicker")}</p>
          <h2 id="how-title" className={styles.title}>
            {t("how.title")}
          </h2>
          <ol className={styles.steps}>
            {STEPS.map(({ key, icon: Icon }, index) => (
              <li key={key}>
                <span className={styles.stepNo} aria-hidden="true">
                  {index + 1}
                </span>
                <Icon size={24} aria-hidden="true" className={styles.stepIcon} />
                <h3>{t(`how.${key}.title`)}</h3>
                <p>{t(`how.${key}.text`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={`${styles.band} ${styles.follow}`} aria-labelledby="features-title">
        <div className="page">
          <p className="eyebrow" id="features-title">
            {t("features.kicker")}
          </p>
          <div className={styles.features}>
            {FEATURES.map(({ key, photo, alt }) => (
              <article key={key} className={styles.feature}>
                <img src={IMG + photo} alt={t(`features.${alt}`)} width={1100} height={733} loading="lazy" />
                <div>
                  <h3 className={styles.featureTitle}>{t(`features.${key}.title`)}</h3>
                  <p className={styles.sectionLede}>{t(`features.${key}.text`)}</p>
                  <ul className={styles.ticks}>
                    {BULLETS.map((b) => (
                      <li key={b}>
                        <Check size={18} aria-hidden="true" /> {t(`features.${key}.${b}`)}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.band} ${styles.tint}`} aria-labelledby="personas-title">
        <div className="page">
          <p className="eyebrow">{t("personas.kicker")}</p>
          <h2 id="personas-title" className={styles.title}>
            {t("personas.title")}
          </h2>
          <ul className={styles.personas}>
            {PERSONAS.map(({ key, photo }) => (
              <li key={key}>
                <img src={IMG + photo} alt={t(`personas.${key}.alt`)} width={700} height={875} loading="lazy" />
                <h3>{t(`personas.${key}.title`)}</h3>
                <p>{t(`personas.${key}.text`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.band} aria-labelledby="industries-title">
        <div className="page">
          <p className="eyebrow">{t("industries.kicker")}</p>
          <h2 id="industries-title" className={styles.title}>
            {t("industries.title")}
          </h2>
          <ul className={styles.industries}>
            {categories.map((c) => (
              <li key={c.value}>
                <span>{format.label("category", c.value)}</span>
                <small>{t("industries.jobs", { n: format.count(c.count) })}</small>
              </li>
            ))}
          </ul>
          {cities.length > 0 && (
            <div className={styles.cities}>
              <h3>{t("industries.cities")}</h3>
              <ul>
                {cities.map((c) => (
                  <li key={c.value}>
                    <MapPin size={15} aria-hidden="true" /> {format.label("location", c.value)} <small>{format.count(c.count)}</small>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section className={`${styles.band} ${styles.tint}`} aria-labelledby="faq-title">
        <div className={`page ${styles.faqWrap}`}>
          <div>
            <p className="eyebrow">{t("faq.kicker")}</p>
            <h2 id="faq-title" className={styles.title}>
              {t("faq.title")}
            </h2>
          </div>
          <div className={styles.faq}>
            {FAQ.map((q) => (
              <details key={q}>
                <summary>{t(`faq.${q}.q`)}</summary>
                <p>
                  <Trans t={t} i18nKey={`faq.${q}.a`} components={{ how: <Link to="/how-it-works" /> }} />
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.band} ${styles.final}`} aria-labelledby="final-title">
        <div className="page">
          <h2 id="final-title">{t("final.title")}</h2>
          <p>{t("final.text")}</p>
          <Link to="/start" className="btn btn-accent btn-lg">
            <span>{t("final.cta")}</span> <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <Footer dark />
    </div>
  );
}
