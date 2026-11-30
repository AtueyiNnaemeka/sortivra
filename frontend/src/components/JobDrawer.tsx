import { ArrowLeft, Briefcase, Clock, MapPin, Wallet, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useJob } from "../api/hooks";
import { errorMessage, isNotFound } from "../i18n/errors";
import { detectLang } from "../i18n/text";
import { useFormat } from "../i18n/useFormat";
import { BreakdownBars } from "./BreakdownBars";
import styles from "./JobDrawer.module.css";
import { SaveButton } from "./JobCard";
import { OriginalTag } from "./OriginalTag";
import { ScoreRing } from "./ScoreRing";
import { ErrorState } from "./States";

function useFocusTrap(active: boolean, onEscape: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active) return;
    const node = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    node?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onEscape();
        return;
      }
      if (event.key !== "Tab" || !node) return;
      const focusable = [...node.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])')];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [active, onEscape]);
  return ref;
}

/** Ad text is source data (usually Vietnamese): shown as written, with the right lang attribute. */
function Paragraphs({ text }: { text: string }) {
  const lang = detectLang(text);
  return (
    <>
      {text
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, i) => (
          <p key={i} lang={lang}>
            {line.replace(/^[-•*]\s*/, "")}
          </p>
        ))}
    </>
  );
}

function Section({ title, tag, children }: { title: string; tag?: string | null; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h3>{title}</h3>
      {tag !== undefined && <OriginalTag text={tag} />}
      {children}
    </section>
  );
}

/** PRD 12.3 JobDrawer: side drawer on desktop, full page on mobile; focus trapped; closes with Escape. */
export function JobDrawer({ jobId, runId, onClose, asPage = false }: { jobId: string; runId: string | null; onClose: () => void; asPage?: boolean }) {
  const { t } = useTranslation(["job", "common", "errors"]);
  const format = useFormat();
  const job = useJob(jobId, runId);
  const panel = useFocusTrap(!asPage, onClose);
  const data = job.data;

  const content = (
    <div ref={panel} className={styles.panel} role={asPage ? undefined : "dialog"} aria-modal={asPage ? undefined : true} aria-labelledby="job-title" tabIndex={-1}>
      <div className={styles.top}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          {asPage ? <ArrowLeft size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />} <span>{asPage ? t("back") : t("close")}</span>
        </button>
        {data && <SaveButton job={data} />}
      </div>
      {job.isPending && (
        <div style={{ display: "grid", gap: 14 }} aria-busy="true">
          <div className="skeleton" style={{ height: 34, width: "70%" }} />
          <div className="skeleton" style={{ height: 18, width: "40%" }} />
          <div className="skeleton" style={{ height: 180 }} />
          <div className="skeleton" style={{ height: 260 }} />
        </div>
      )}
      {job.isError && (
        <ErrorState message={isNotFound(job.error) ? t("notFound") : errorMessage(job.error)} onRetry={() => job.refetch()} />
      )}
      {data && (
        <>
          <header className={styles.head}>
            <div>
              {data.category && <p className="eyebrow">{format.label("category", data.category)}</p>}
              <h2 id="job-title" lang={detectLang(data.title)}>
                {data.title}
              </h2>
              <OriginalTag text={data.title} />
              <p className={styles.company}>{data.company ?? t("common:jobCard.companyMissing")}</p>
            </div>
            {data.total_score != null && <ScoreRing score={data.total_score} size={84} />}
          </header>
          <ul className={styles.facts}>
            {data.location && (
              <li>
                <MapPin size={16} aria-hidden="true" /> <span>{format.label("location", data.location)}</span>
              </li>
            )}
            <li>
              <Wallet size={16} aria-hidden="true" /> <span>{format.salary(data.salary)}</span>
            </li>
            {data.employment_type && (
              <li>
                <Briefcase size={16} aria-hidden="true" />{" "}
                <span>{[format.label("employment_type", data.employment_type), data.work_mode ? format.label("work_mode", data.work_mode) : ""].filter(Boolean).join(" · ")}</span>
              </li>
            )}
            {data.experience_min != null && (
              <li>
                <Clock size={16} aria-hidden="true" /> <span>{t("yearsAsked", { count: data.experience_min })}</span>
              </li>
            )}
          </ul>

          {data.breakdown ? (
            <Section title={t("whyRank")}>
              <BreakdownBars breakdown={data.breakdown} />
            </Section>
          ) : (
            <p className="field-hint">{t("openFromResults")}</p>
          )}

          {Boolean(data.matched_skills?.length || data.missing_skills?.length) && (
            <Section title={t("skills")}>
              <div className={styles.skillCols}>
                <div>
                  <h4>{t("youHave")}</h4>
                  <ul className={styles.chips} translate="no">
                    {(data.matched_skills ?? []).map((s) => (
                      <li key={s} className="chip chip-matched">
                        {s}
                      </li>
                    ))}
                    {!data.matched_skills?.length && (
                      <li className="field-hint" translate="yes">
                        {t("noneYet")}
                      </li>
                    )}
                  </ul>
                </div>
                <div>
                  <h4>{t("toLearn")}</h4>
                  <ul className={styles.chips} translate="no">
                    {(data.missing_skills ?? []).map((s) => (
                      <li key={s} className="chip chip-missing">
                        {s}
                      </li>
                    ))}
                    {!data.missing_skills?.length && (
                      <li className="field-hint" translate="yes">
                        {t("nothingMissing")}
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            </Section>
          )}
          {!data.breakdown && data.skills.length > 0 && (
            <Section title={t("skillsInAd")}>
              <ul className={styles.chips} translate="no">
                {data.skills.map((s) => (
                  <li key={s} className="chip">
                    {s}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {data.description && (
            <Section title={t("description")} tag={data.description}>
              <div className={styles.prose}>
                <Paragraphs text={data.description} />
              </div>
            </Section>
          )}
          {data.requirements && (
            <Section title={t("requirements")} tag={data.requirements}>
              <div className={styles.prose}>
                <Paragraphs text={data.requirements} />
              </div>
            </Section>
          )}
        </>
      )}
    </div>
  );

  if (asPage) return <div className={`page ${styles.pageWrap}`}>{content}</div>;
  return (
    <div className={styles.overlay}>
      <div className={styles.scrim} onClick={onClose} aria-hidden="true" />
      {content}
    </div>
  );
}
