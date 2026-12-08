import { Check, Copy, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { machineLabel } from "../i18n/dataLabels";
import { useFormat } from "../i18n/useFormat";
import styles from "./ShareBar.module.css";

export type ShareItem = {
  job_id: string;
  title: string;
  title_en?: string;
  location: string | null;
  salary: string;
  score?: number;
};

/** "Copy list" and "Save as PDF" (the browser's print dialog, styled by the print rules in base.css). */
export function ShareBar({ items, heading }: { items: ShareItem[]; heading: string }) {
  const { t } = useTranslation("common");
  const format = useFormat();
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const title = (item: ShareItem) =>
    format.lang === "en" && item.title_en && !machineLabel("title", item.title) ? item.title_en : format.label("title", item.title);

  // plain text, one numbered job per entry with its link: ready to paste into a message or a notes app
  const copy = async () => {
    const lines = items.map((item, index) => {
      const facts = [
        item.score != null ? t("share.score", { score: Math.round(item.score * 100) }) : "",
        item.location ? format.label("location", item.location) : "",
        format.salary(item.salary),
      ].filter(Boolean);
      const link = `${window.location.origin}/jobs/${encodeURIComponent(item.job_id)}`;
      return `${index + 1}. ${title(item)} · ${facts.join(" · ")}\n   ${link}`;
    });
    try {
      await navigator.clipboard.writeText([heading, "", ...lines].join("\n"));
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
  };

  return (
    <div className={`${styles.bar} no-print`}>
      <button type="button" className="btn btn-secondary btn-sm" onClick={copy}>
        {copied === "ok" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        <span>{t("share.copy")}</span>
      </button>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
        <Printer size={16} aria-hidden="true" /> <span>{t("share.pdf")}</span>
      </button>
      <span className={styles.status} role="status">
        {copied === "ok" ? t("share.copied") : copied === "failed" ? t("share.copyFailed") : ""}
      </span>
    </div>
  );
}
