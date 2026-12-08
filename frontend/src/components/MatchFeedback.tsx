import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";
import styles from "./MatchFeedback.module.css";

const KEY = "sortivra-feedback";

function readVotes(): Record<string, boolean> {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

/**
 * Anonymous "was this match useful?" vote on one result of one run. The server keeps one vote per run and job (no
 * profile, no identity); this tab remembers the choice so the buttons stay pressed when you come back to the list.
 */
export function MatchFeedback({ runId, jobId }: { runId: string; jobId: string }) {
  const { t } = useTranslation();
  const id = `${runId}:${jobId}`;
  const [vote, setVote] = useState<boolean | undefined>(() => readVotes()[id]);
  const [failed, setFailed] = useState(false);

  const send = async (useful: boolean) => {
    const previous = vote;
    setVote(useful);
    setFailed(false);
    try {
      await api("/feedback", { method: "POST", json: { run_id: runId, job_id: jobId, useful } });
      sessionStorage.setItem(KEY, JSON.stringify({ ...readVotes(), [id]: useful }));
    } catch {
      setVote(previous);
      setFailed(true);
    }
  };

  return (
    <div className={`${styles.row} no-print`} role="group" aria-label={t("feedback.question")}>
      <span className={styles.question}>{t("feedback.question")}</span>
      <button type="button" className={styles.vote} aria-pressed={vote === true} onClick={() => send(true)}>
        <ThumbsUp size={15} aria-hidden="true" /> <span>{t("feedback.yes")}</span>
      </button>
      <button type="button" className={styles.vote} aria-pressed={vote === false} onClick={() => send(false)}>
        <ThumbsDown size={15} aria-hidden="true" /> <span>{t("feedback.no")}</span>
      </button>
      <span className={styles.status} role="status">
        {failed ? t("feedback.failed") : vote !== undefined ? t("feedback.thanks") : ""}
      </span>
    </div>
  );
}
