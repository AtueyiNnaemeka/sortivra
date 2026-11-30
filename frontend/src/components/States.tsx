import { CloudOff, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import styles from "./States.module.css";

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={styles.state} role="status">
      <span className={styles.icon} aria-hidden="true">
        <SearchX size={26} />
      </span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action && <div className={styles.actions}>{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, extra }: { message: string; onRetry?: () => void; extra?: ReactNode }) {
  const { t } = useTranslation(["states", "common"]);
  return (
    <div className={styles.state} role="alert">
      <span className={`${styles.icon} ${styles.iconError}`} aria-hidden="true">
        <CloudOff size={26} />
      </span>
      <h2>{message}</h2>
      <p>{t("error.hint")}</p>
      <div className={styles.actions}>
        {onRetry && (
          <button type="button" className="btn" onClick={onRetry}>
            {t("common:actions.tryAgain")}
          </button>
        )}
        {extra}
      </div>
    </div>
  );
}

/** Skeleton cards shaped like the final JobCard (PRD 4.3: never a blank page). */
export function CardSkeletons({ count = 5 }: { count?: number }) {
  const { t } = useTranslation("states");
  return (
    <div className={styles.skeletons} aria-busy="true" aria-label={t("loading")}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`card ${styles.skeletonCard}`}>
          <div className="skeleton" style={{ width: 34, height: 22 }} />
          <div style={{ display: "grid", gap: 10, flex: 1 }}>
            <div className="skeleton" style={{ width: "55%", height: 20 }} />
            <div className="skeleton" style={{ width: "38%", height: 14 }} />
            <div style={{ display: "flex", gap: 8 }}>
              <div className="skeleton" style={{ width: 64, height: 26, borderRadius: 999 }} />
              <div className="skeleton" style={{ width: 52, height: 26, borderRadius: 999 }} />
              <div className="skeleton" style={{ width: 72, height: 26, borderRadius: 999 }} />
            </div>
          </div>
          <div className="skeleton" style={{ width: 64, height: 64, borderRadius: "50%" }} />
        </div>
      ))}
    </div>
  );
}
