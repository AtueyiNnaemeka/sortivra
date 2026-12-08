import { X } from "lucide-react";
import { forwardRef, useId, useMemo, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { useSuggest } from "../api/hooks";
import { matchesFolded } from "../i18n/text";
import styles from "./ChipInput.module.css";

type Source = { kind: "skills" | "titles" } | { options: { value: string; label: string }[] };

type Props = {
  label: string;
  hint?: string;
  error?: string;
  placeholder?: string;
  values: string[];
  onChange: (values: string[]) => void;
  source: Source;
  max?: number;
  display?: (value: string) => string;
  /** free text is allowed for skills and roles; cities must come from the index */
  allowFree?: boolean;
};

/** PRD 12.3 SkillInput: ARIA combobox, chips with remove buttons, paste of comma-separated values. */
export const ChipInput = forwardRef<HTMLInputElement, Props>(function ChipInput(
  { label, hint, error, placeholder, values, onChange, source, max = 60, display = (v) => v, allowFree = true },
  ref,
) {
  const { t } = useTranslation(["start", "common"]);
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const remote = useSuggest("kind" in source ? source.kind : "skills", "kind" in source ? text : "");

  const options = useMemo(() => {
    const taken = new Set(values.map((v) => v.toLowerCase()));
    if ("options" in source) {
      // accent-insensitive: "ha noi" finds "Hà Nội" (matches the shown label or the original dataset value)
      return source.options
        .filter((o) => !taken.has(o.value.toLowerCase()) && (matchesFolded(o.label, text) || matchesFolded(o.value, text)))
        .slice(0, 8);
    }
    if (text.trim().length < 2) return [];
    return (remote.data ?? []).filter((v) => !taken.has(v.toLowerCase())).map((v) => ({ value: v, label: v }));
  }, [source, text, values, remote.data]);

  const showList = open && options.length > 0;

  const add = (raw: string[]) => {
    const next = [...values];
    for (const item of raw.map((v) => v.trim()).filter(Boolean)) {
      if (next.length >= max) break;
      if (!next.some((v) => v.toLowerCase() === item.toLowerCase())) next.push(item);
    }
    onChange(next);
    setText("");
    setActive(-1);
  };

  const commit = () => {
    if (active >= 0 && options[active]) return add([options[active].value]);
    const typed = text.trim();
    if (!typed) return;
    // split here too: phone keyboards, autofill and dropped text insert commas without a "," key event
    if (allowFree) return add(typed.split(/[,;\n]/));
    const match = options.find((o) => o.label.toLowerCase() === typed.toLowerCase()) ?? options[0];
    if (match) add([match.value]);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((i) => (options.length ? (i + 1) % options.length : -1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (options.length ? (i - 1 + options.length) % options.length : -1));
    } else if (event.key === "Enter" || (event.key === "," && allowFree)) {
      if (text.trim() || active >= 0) {
        event.preventDefault();
        commit();
      }
    } else if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
    } else if (event.key === "Backspace" && !text && values.length) {
      onChange(values.slice(0, -1));
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text");
    if (/[,;\n]/.test(pasted) && allowFree) {
      event.preventDefault();
      add(pasted.split(/[,;\n]/));
    }
  };

  const listId = `${id}-list`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <label className="field-label" htmlFor={`${id}-input`}>
        {label}
      </label>
      {hint && (
        <p className="field-hint" id={hintId}>
          {hint}
        </p>
      )}
      <div className={styles.box} data-invalid={Boolean(error)}>
        {values.length > 0 && (
          <ul className={styles.chips} aria-label={t("chipInput.added", { label, count: values.length })} translate={"kind" in source && source.kind === "skills" ? "no" : undefined}>
            {values.map((value) => (
              <li key={value} className="chip chip-matched">
                {display(value)}
                <button type="button" aria-label={t("common:actions.remove", { name: display(value) })} onClick={() => onChange(values.filter((v) => v !== value))}>
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className={styles.inputWrap}>
          <input
            ref={ref}
            id={`${id}-input`}
            className={styles.input}
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList && active >= 0 ? `${id}-opt-${active}` : undefined}
            aria-describedby={[hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ") || undefined}
            aria-invalid={Boolean(error)}
            autoComplete="off"
            placeholder={values.length >= max ? t("chipInput.max", { max }) : placeholder}
            disabled={values.length >= max}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
          />
          {showList && (
            <ul id={listId} role="listbox" className={styles.list} aria-label={t("chipInput.suggestions", { label })}>
              {options.map((option, index) => (
                <li
                  key={option.value}
                  id={`${id}-opt-${index}`}
                  role="option"
                  aria-selected={index === active}
                  className={styles.option}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    add([option.value]);
                  }}
                  onMouseEnter={() => setActive(index)}
                >
                  {option.label}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {error && (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
});
