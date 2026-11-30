import { Languages } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAdTranslation, useHealth, type AdTranslation } from "../api/hooks";
import { errorMessage } from "../i18n/errors";
import { detectLang } from "../i18n/text";
import { useLang } from "../i18n/useLang";
import styles from "./AdText.module.css";
import { OriginalTag } from "./OriginalTag";

function Paragraphs({ text, lang }: { text: string; lang: string }) {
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

/**
 * One ad field (description or requirements). The original text is always shown first, as written. When the interface
 * is English and the ad is Vietnamese, the visitor can ask for a machine translation (self-hosted model, cached per ad)
 * and flip between the translation and the original.
 */
export function AdText({ jobId, field, text }: { jobId: string; field: AdTranslation["field"]; text: string }) {
  const { t } = useTranslation("job");
  const { lang } = useLang();
  const health = useHealth();
  const [wanted, setWanted] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const original = detectLang(text);
  const canTranslate = lang === "en" && original === "vi" && health.data?.translation_available === true;
  const translation = useAdTranslation(jobId, field, canTranslate && wanted);
  const translated = canTranslate && wanted && translation.data ? translation.data.text : null;
  const viewingTranslation = translated !== null && !showOriginal;

  return (
    <div className={styles.block}>
      <div className={styles.bar}>
        {viewingTranslation ? <span className={styles.machine}>{t("translate.tag")}</span> : <OriginalTag text={text} />}
        {canTranslate && !wanted && (
          <button type="button" className={`btn btn-secondary btn-sm ${styles.action}`} onClick={() => setWanted(true)}>
            <Languages size={16} aria-hidden="true" /> <span>{t("translate.button")}</span>
          </button>
        )}
        {translated !== null && (
          <button type="button" className={`btn btn-secondary btn-sm ${styles.action}`} onClick={() => setShowOriginal((v) => !v)}>
            <Languages size={16} aria-hidden="true" /> <span>{viewingTranslation ? t("translate.showOriginal") : t("translate.showTranslation")}</span>
          </button>
        )}
      </div>
      <div role="status" aria-live="polite" className={styles.status}>
        {canTranslate && wanted && translation.isFetching && (
          <p className="field-hint">
            {t("translate.working")} {t("translate.slow")}
          </p>
        )}
        {canTranslate && wanted && translation.isError && (
          <p className="field-hint">
            {errorMessage(translation.error)}{" "}
            <button type="button" className={styles.link} onClick={() => translation.refetch()}>
              {t("translate.retry")}
            </button>
          </p>
        )}
        {viewingTranslation && <p className="field-hint">{t("translate.note")}</p>}
      </div>
      <div className={styles.prose}>
        {viewingTranslation ? <Paragraphs text={translated} lang="en" /> : <Paragraphs text={text} lang={original} />}
      </div>
    </div>
  );
}
