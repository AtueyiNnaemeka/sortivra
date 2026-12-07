import { SlidersHorizontal, X } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFiltersMeta } from "../api/hooks";
import type { Facet, Filters } from "../api/types";
import { EMPTY_FILTERS } from "../api/types";
import type { LabelKind } from "../i18n/dataLabels";
import { matchesFolded } from "../i18n/text";
import { useFormat } from "../i18n/useFormat";
import styles from "./FilterPanel.module.css";

type ListKey = "category" | "location" | "work_mode" | "employment_type";

/** `value` is the original dataset value sent to the API; `kind` decides how it is labelled for display. */
function FacetGroup({
  title,
  facets,
  selected,
  onToggle,
  kind,
  initial = 6,
  searchable = false,
}: {
  title: string;
  facets: Facet[];
  selected: string[];
  onToggle: (value: string) => void;
  kind: LabelKind;
  initial?: number;
  searchable?: boolean;
}) {
  const { t } = useTranslation(["filters", "common"]);
  const format = useFormat();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const id = useId();
  const shown = useMemo(() => {
    const labelled = facets.map((facet) => ({ ...facet, text: format.label(kind, facet.value) }));
    if (!query.trim()) return labelled;
    // accent-insensitive: "ha noi" finds "Hà Nội"; matches the shown label or the original value
    return labelled.filter((f) => matchesFolded(f.text, query) || matchesFolded(f.value, query));
  }, [facets, query, format, kind]);
  if (!facets.length) return null;
  const searching = query.trim() !== "";
  const visible = expanded || searching ? shown : shown.slice(0, initial);
  return (
    <fieldset className={styles.group}>
      <legend>{title}</legend>
      {searchable && (
        <input
          type="search"
          className="input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("search.placeholder")}
          aria-label={t("search.label")}
          autoComplete="off"
        />
      )}
      <ul id={id}>
        {visible.map((facet) => (
          <li key={facet.value}>
            <label className={styles.option} title={facet.text}>
              <input type="checkbox" checked={selected.includes(facet.value)} onChange={() => onToggle(facet.value)} />
              <span className={styles.optionLabel}>{facet.text}</span>
              <span className={styles.optionCount}>{facet.count > 0 ? format.count(facet.count) : ""}</span>
            </label>
          </li>
        ))}
        {searching && shown.length === 0 && <li className="field-hint">{t("search.none")}</li>}
      </ul>
      {!searching && facets.length > initial && (
        <button type="button" className={styles.more} aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded((v) => !v)}>
          {expanded ? t("common:actions.showFewer") : t("common:actions.showAll", { count: facets.length })}
        </button>
      )}
    </fieldset>
  );
}

const WORK_MODES: Facet[] = [
  { value: "onsite", count: 0 },
  { value: "hybrid", count: 0 },
  { value: "remote", count: 0 },
];

/** PRD 12.3 FilterPanel: category, location, work mode, employment type, salary range; bottom sheet on mobile; active chips. */
export function FilterPanel({ filters, onChange }: { filters: Filters; onChange: (filters: Filters) => void }) {
  const { t } = useTranslation(["filters", "common"]);
  const format = useFormat();
  const meta = useFiltersMeta();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [salaryMin, setSalaryMin] = useState(filters.salary_min ? String(filters.salary_min / 1e6) : "");
  const [salaryMax, setSalaryMax] = useState(filters.salary_max ? String(filters.salary_max / 1e6) : "");
  useEffect(() => {
    setSalaryMin(filters.salary_min ? String(filters.salary_min / 1e6) : "");
    setSalaryMax(filters.salary_max ? String(filters.salary_max / 1e6) : "");
  }, [filters.salary_min, filters.salary_max]);

  // the filter VALUES stay the original dataset strings; only the labels shown are translated
  const toggle = (key: ListKey, value: string) => {
    const list = filters[key];
    onChange({ ...filters, [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] });
  };
  const applySalary = () => {
    const toVnd = (text: string) => {
      const n = Number(text.replace(",", "."));
      return text.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 1e6) : null;
    };
    const min = toVnd(salaryMin);
    const max = toVnd(salaryMax);
    if (min !== filters.salary_min || max !== filters.salary_max) onChange({ ...filters, salary_min: min, salary_max: max });
  };

  const salaryChip =
    filters.salary_min != null && filters.salary_max != null
      ? t("common:salary.range", { min: format.millions(filters.salary_min), max: format.millions(filters.salary_max) })
      : (format.bound(filters.salary_min, "min") ?? format.bound(filters.salary_max, "max"));
  const active: { key: ListKey | "salary" | "entry_level"; value: string; text: string }[] = [
    ...(filters.entry_level ? [{ key: "entry_level" as const, value: "entry", text: t("graduate.chip") }] : []),
    ...filters.category.map((value) => ({ key: "category" as const, value, text: format.label("category", value) })),
    ...filters.location.map((value) => ({ key: "location" as const, value, text: format.label("location", value) })),
    ...filters.work_mode.map((value) => ({ key: "work_mode" as const, value, text: format.label("work_mode", value) })),
    ...filters.employment_type.map((value) => ({ key: "employment_type" as const, value, text: format.label("employment_type", value) })),
    ...(salaryChip ? [{ key: "salary" as const, value: "salary", text: salaryChip }] : []),
  ];
  const remove = (item: (typeof active)[number]) => {
    if (item.key === "salary") onChange({ ...filters, salary_min: null, salary_max: null });
    else if (item.key === "entry_level") onChange({ ...filters, entry_level: false });
    else toggle(item.key, item.value);
  };

  const data = meta.data;
  const workModes = WORK_MODES.map((mode) => ({
    ...mode,
    count: data?.work_modes.find((f) => f.value === mode.value)?.count ?? 0,
  }));

  return (
    <div className={styles.root}>
      <div className={styles.activeBar}>
        <button type="button" className={`btn btn-secondary btn-sm ${styles.sheetToggle}`} onClick={() => setSheetOpen(true)}>
          <SlidersHorizontal size={16} aria-hidden="true" />{" "}
          <span>{active.length ? t("toggleCount", { count: active.length }) : t("toggle")}</span>
        </button>
        {active.length > 0 && (
          <ul className={styles.activeChips} aria-label={t("active")}>
            {active.map((item) => (
              <li key={`${item.key}-${item.value}`} className="chip">
                <span>{item.text}</span>
                <button type="button" aria-label={t("removeFilter", { name: item.text })} onClick={() => remove(item)}>
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
            <li>
              <button type="button" className={styles.clear} onClick={() => onChange(EMPTY_FILTERS)}>
                {t("common:actions.clearAll")}
              </button>
            </li>
          </ul>
        )}
      </div>
      <div className={styles.scrim} data-open={sheetOpen} onClick={() => setSheetOpen(false)} aria-hidden="true" />
      <aside className={styles.panel} data-open={sheetOpen} aria-label={t("title")}>
        <div className={styles.panelHead}>
          <h2>{t("title")}</h2>
          <button type="button" className={`icon-btn ${styles.close}`} aria-label={t("close")} onClick={() => setSheetOpen(false)}>
            <X size={18} />
          </button>
        </div>
        {meta.isPending && <div className="skeleton" style={{ height: 240 }} />}
        {meta.isError && <p className="field-hint">{t("loadError")}</p>}
        {data && (
          <>
            <label className={styles.graduate}>
              <input type="checkbox" checked={filters.entry_level} onChange={(event) => onChange({ ...filters, entry_level: event.target.checked })} />
              <span>
                <span className={styles.graduateLabel}>{t("graduate.label")}</span>
                {data.entry_level_jobs != null && <span className={styles.optionCount}> {format.count(data.entry_level_jobs)}</span>}
                <span className={`field-hint ${styles.graduateHint}`}>{t("graduate.hint")}</span>
              </span>
            </label>
            <FacetGroup title={t("groups.category")} facets={data.categories} selected={filters.category} onToggle={(v) => toggle("category", v)} kind="category" />
            <FacetGroup title={t("groups.location")} facets={data.locations} selected={filters.location} onToggle={(v) => toggle("location", v)} kind="location" searchable />
            <FacetGroup title={t("groups.workMode")} facets={workModes} selected={filters.work_mode} onToggle={(v) => toggle("work_mode", v)} kind="work_mode" />
            <FacetGroup
              title={t("groups.employmentType")}
              facets={data.employment_types}
              selected={filters.employment_type}
              onToggle={(v) => toggle("employment_type", v)}
              kind="employment_type"
              initial={4}
            />
            <fieldset className={styles.group}>
              <legend>{t("groups.salary")}</legend>
              <form
                className={styles.salary}
                onSubmit={(event) => {
                  event.preventDefault();
                  applySalary();
                }}
              >
                <label>
                  <span className="visually-hidden">{t("salary.min")}</span>
                  <input className="input" inputMode="decimal" placeholder={t("salary.minPlaceholder")} value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} onBlur={applySalary} />
                </label>
                <span aria-hidden="true">–</span>
                <label>
                  <span className="visually-hidden">{t("salary.max")}</span>
                  <input className="input" inputMode="decimal" placeholder={t("salary.maxPlaceholder")} value={salaryMax} onChange={(e) => setSalaryMax(e.target.value)} onBlur={applySalary} />
                </label>
              </form>
              {data.salary_min != null && data.salary_max != null && (
                <p className="field-hint">
                  {t("salary.hint", { range: t("common:salary.range", { min: format.millions(data.salary_min), max: format.millions(data.salary_max) }) })}
                </p>
              )}
            </fieldset>
          </>
        )}
        <button type="button" className={`btn ${styles.done}`} onClick={() => setSheetOpen(false)}>
          {t("showResults")}
        </button>
      </aside>
    </div>
  );
}
