import { FileText, LoaderCircle, UploadCloud } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { useParseCv } from "../api/hooks";
import type { CvParse } from "../api/types";
import styles from "./CvDropzone.module.css";

const ACCEPT = ".pdf,.docx,.txt";
const MAX = 5 * 1024 * 1024;

/** PRD 12.3: drag and drop plus file picker, progress, error state, "type skills instead" fallback. */
export function CvDropzone({ onParsed, onTypeInstead }: { onParsed: (result: CvParse) => void; onTypeInstead: () => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const parse = useParseCv();

  const handle = (file: File | undefined) => {
    if (!file) return;
    setLocalError(null);
    setFileName(file.name);
    if (!/\.(pdf|docx|txt)$/i.test(file.name)) return setLocalError("Use a PDF, DOCX or TXT file.");
    if (file.size > MAX) return setLocalError("The CV must be 5 MB or smaller.");
    parse.mutate(file, { onSuccess: onParsed });
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    handle(event.dataTransfer.files?.[0]);
  };

  const error = localError ?? (parse.isError ? "We could not read that file." : null);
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
          {parse.isPending ? `Reading ${fileName}…` : result ? `Found ${result.skills.length} skills in ${fileName}` : "Drop your CV here"}
        </p>
        <p className={styles.sub}>
          {result
            ? result.years_estimate != null
              ? `About ${result.years_estimate} years of experience detected. Check the chips below.`
              : "Check the chips below and add anything we missed."
            : "PDF, DOCX or TXT, up to 5 MB. The file is read in memory and not stored."}
        </p>
        <label htmlFor={id} className="btn btn-secondary btn-sm">
          {result ? "Choose another file" : "Choose a file"}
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
              <strong>{error}</strong> {(parse.error as { status?: number } | null)?.status === 413 ? "It is over 5 MB. " : ""}Your profile is not lost.
            </p>
            <button type="button" className="btn btn-sm" onClick={onTypeInstead}>
              Type skills instead
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
