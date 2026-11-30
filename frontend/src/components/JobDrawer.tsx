import { ArrowLeft, Briefcase, Clock, MapPin, Wallet, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useJob } from "../api/hooks";
import { label, salaryText, titleCase } from "../lib/format";
import { BreakdownBars } from "./BreakdownBars";
import styles from "./JobDrawer.module.css";
import { SaveButton } from "./JobCard";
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

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, i) => (
          <p key={i}>{line.replace(/^[-•*]\s*/, "")}</p>
        ))}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

/** PRD 12.3 JobDrawer: side drawer on desktop, full page on mobile; focus trapped; closes with Escape. */
export function JobDrawer({ jobId, runId, onClose, asPage = false }: { jobId: string; runId: string | null; onClose: () => void; asPage?: boolean }) {
  const job = useJob(jobId, runId);
  const panel = useFocusTrap(!asPage, onClose);
  const data = job.data;

  const content = (
    <div ref={panel} className={styles.panel} role={asPage ? undefined : "dialog"} aria-modal={asPage ? undefined : true} aria-labelledby="job-title" tabIndex={-1}>
      <div className={styles.top}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          {asPage ? <ArrowLeft size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />} {asPage ? "Back to results" : "Close"}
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
      {job.isError && <ErrorState message={job.error.message === "Job not found" ? "This job is no longer in the index" : job.error.message} onRetry={() => job.refetch()} />}
      {data && (
        <>
          <header className={styles.head}>
            <div>
              {data.category && <p className="eyebrow">{label(data.category)}</p>}
              <h2 id="job-title">{data.title}</h2>
              <p className={styles.company}>{data.company ?? "Company not named in the ad"}</p>
            </div>
            {data.total_score != null && <ScoreRing score={data.total_score} size={84} />}
          </header>
          <ul className={styles.facts}>
            {data.location && (
              <li>
                <MapPin size={16} aria-hidden="true" /> {titleCase(data.location)}
              </li>
            )}
            <li>
              <Wallet size={16} aria-hidden="true" /> {salaryText(data.salary)}
            </li>
            {data.employment_type && (
              <li>
                <Briefcase size={16} aria-hidden="true" /> {label(data.employment_type)}
                {data.work_mode ? ` · ${label(data.work_mode)}` : ""}
              </li>
            )}
            {data.experience_min != null && (
              <li>
                <Clock size={16} aria-hidden="true" /> {data.experience_min}+ years asked
              </li>
            )}
          </ul>

          {data.breakdown ? (
            <Section title="Why it ranks here">
              <BreakdownBars breakdown={data.breakdown} />
            </Section>
          ) : (
            <p className="field-hint">Open this job from your results to see its score breakdown.</p>
          )}

          {Boolean(data.matched_skills?.length || data.missing_skills?.length) && (
            <Section title="Skills">
              <div className={styles.skillCols}>
                <div>
                  <h4>You have</h4>
                  <ul className={styles.chips}>
                    {(data.matched_skills ?? []).map((s) => (
                      <li key={s} className="chip chip-matched">
                        {s}
                      </li>
                    ))}
                    {!data.matched_skills?.length && <li className="field-hint">None of the listed skills yet.</li>}
                  </ul>
                </div>
                <div>
                  <h4>Skills to learn</h4>
                  <ul className={styles.chips}>
                    {(data.missing_skills ?? []).map((s) => (
                      <li key={s} className="chip chip-missing">
                        {s}
                      </li>
                    ))}
                    {!data.missing_skills?.length && <li className="field-hint">Nothing missing. You cover every listed skill.</li>}
                  </ul>
                </div>
              </div>
            </Section>
          )}
          {!data.breakdown && data.skills.length > 0 && (
            <Section title="Skills in this ad">
              <ul className={styles.chips}>
                {data.skills.map((s) => (
                  <li key={s} className="chip">
                    {s}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {data.description && (
            <Section title="Description">
              <div className={styles.prose}>
                <Paragraphs text={data.description} />
              </div>
            </Section>
          )}
          {data.requirements && (
            <Section title="Requirements">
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
