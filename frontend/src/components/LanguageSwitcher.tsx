import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { documentLang, setLanguage, type Lang } from "../i18n";
import styles from "./LanguageSwitcher.module.css";

// Endonyms: each language is named in itself, so a visitor can always find theirs.
const OPTIONS: { lang: Lang; name: string; code: string }[] = [
  { lang: "en", name: "English", code: "EN" },
  { lang: "vi", name: "Tiếng Việt", code: "VI" },
];

function Globe() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3c2.6 2.6 4 5.7 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.7-4-9s1.4-6.4 4-9z" />
    </svg>
  );
}

/** Menu-button + listbox pattern. Switching is instant (no reload, no refetch) and persists via setLanguage. */
export function LanguageSwitcher({ align = "right" }: { align?: "left" | "right" }) {
  const { t, i18n } = useTranslation();
  const current = documentLang(i18n.resolvedLanguage ?? i18n.language);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const currentOption = OPTIONS.find((o) => o.lang === current) ?? OPTIONS[0];

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) button.current?.focus();
  };
  const choose = (lang: Lang) => {
    void setLanguage(lang);
    close(true);
  };

  useEffect(() => {
    if (!open) return;
    setActive(Math.max(0, OPTIONS.findIndex((o) => o.lang === current)));
    list.current?.focus();
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, current]);

  const onButtonKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
    }
  };
  const onListKey = (event: KeyboardEvent) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActive((i) => (i + 1) % OPTIONS.length);
        break;
      case "ArrowUp":
        event.preventDefault();
        setActive((i) => (i - 1 + OPTIONS.length) % OPTIONS.length);
        break;
      case "Home":
        event.preventDefault();
        setActive(0);
        break;
      case "End":
        event.preventDefault();
        setActive(OPTIONS.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(OPTIONS[active].lang);
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        close(true);
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  };

  return (
    <div className={styles.root} ref={root} data-align={align}>
      <button
        ref={button}
        type="button"
        className={styles.button}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={t("language.current", { name: currentOption.name })}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={onButtonKey}
      >
        <Globe />
        <span className={styles.code} aria-hidden="true">
          {currentOption.code}
        </span>
        <ChevronDown size={14} aria-hidden="true" className={styles.chevron} data-open={open} />
      </button>
      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          tabIndex={-1}
          className={styles.menu}
          aria-label={t("language.menu")}
          aria-activedescendant={`${id}-${OPTIONS[active].lang}`}
          onKeyDown={onListKey}
        >
          {OPTIONS.map((option, index) => (
            <li
              key={option.lang}
              id={`${id}-${option.lang}`}
              role="option"
              lang={option.lang}
              aria-selected={option.lang === current}
              data-active={index === active}
              className={styles.option}
              onPointerEnter={() => setActive(index)}
              onClick={() => choose(option.lang)}
            >
              <span>{option.name}</span>
              {option.lang === current && <Check size={18} strokeWidth={2.5} aria-hidden="true" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
