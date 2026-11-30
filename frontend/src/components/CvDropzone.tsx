import { FileText, LoaderCircle, UploadCloud } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { useParseCv } from "../api/hooks";
import type { CvParse } from "../api/types";
import styles from "./CvDropzone.module.css";

const ACCEPT = ".pdf,.docx,.txt";
const MAX = 5 * 1024 * 1024;

/** PRD 12.3: drag and drop plus file picker, progress, error state, "type skills instead" fallback. */
export function CvDropzone({ onParsed, onTypeInstead }: { onParsed: (result: CvParse) => void; onTypeInstead: () => void }) {
  const { t } = useTranslation("start");
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [localError, setLocalError] = useState<"format" | "size" | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const parse = useParseCv();

  const handle = (file: File | undefined) => {
    if (!file) return;
    setLocalError(null);
    setFileName(file.name);
    if (!/\.(pdf|docx|txt)$/i.test(file.name)) return setLocalError("format");
    if (file.size > MAX) return setLocalError("size");
    parse.mutate(file, { onSuccess: onParsed });
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    handle(event.dataTransfer.files?.[0]);
  };

  const status = (parse.error as { status?: number } | null)?.status;
  const error = localError === "format" ? t("cv.errFormat") : localError === "size" ? t("cv.errSize") : parse.isError ? t("cv.errRead") : null;
  const result = parse.data;

  return (
    <div className={styles.wrap}>
      <div
        className={styles.zone}
        data-over={over}
        data-state={parse.isPending ? "busy" : error ? "error" : result ? "done" : "idle"}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <span className={styles.icon} aria-hidden="true">
          {parse.isPending ? <LoaderCircle className={styles.spin} size={26} /> : result ? <FileText size={26} /> : <UploadCloud size={26} />}
        </span>
        <p className={styles.title}>
          {parse.isPending ? t("cv.reading", { name: fileName }) : result ? t("cv.found", { count: result.skills.length, name: fileName }) : t("cv.drop")}
        </p>
        <p className={styles.sub}>
          {result
            ? result.years_estimate != null
              ? t("cv.yearsDetected", { count: result.years_estimate })
              : t("cv.checkChips")
            : t("cv.hint")}
        </p>
        <label htmlFor={id} className="btn btn-secondary btn-sm">
          {result ? t("cv.chooseAnother") : t("cv.choose")}
        </label>
        <input
          ref={input}
          id={id}
          type="file"
          accept={ACCEPT}
          className="visually-hidden"
          onChange={(event) => {
            handle(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
      <div aria-live="polite">
        {error && (
          <div className={styles.error} role="alert">
            <p>
              <strong>{error}</strong> <span>{status === 413 ? t("cv.tooBig") : ""}</span> <span>{t("cv.keep")}</span>
            </p>
            <button type="button" className="btn btn-sm" onClick={onTypeInstead}>
              {t("cv.typeInstead")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
