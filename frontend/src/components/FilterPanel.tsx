import { SlidersHorizontal, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useFiltersMeta } from "../api/hooks";
import type { Facet, Filters } from "../api/types";
import { EMPTY_FILTERS } from "../api/types";
import { formatCount, label, millions, titleCase } from "../lib/format";
import styles from "./FilterPanel.module.css";

type ListKey = "category" | "location" | "work_mode" | "employment_type";

function FacetGroup({
  title,
  facets,
  selected,
  onToggle,
  format,
  initial = 6,
}: {
  title: string;
  facets: Facet[];
  selected: string[];
  onToggle: (value: string) => void;
  format: (value: string) => string;
  initial?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  if (!facets.length) return null;
  const visible = expanded ? facets : facets.slice(0, initial);
  return (
    <fieldset className={styles.group}>
      <legend>{title}</legend>
      <ul id={id}>
        {visible.map((facet) => (
          <li key={facet.value}>
            <label className={styles.option}>
              <input type="checkbox" checked={selected.includes(facet.value)} onChange={() => onToggle(facet.value)} />
              <span className={styles.optionLabel}>{format(facet.value)}</span>
              <span className={styles.optionCount}>{formatCount(facet.count)}</span>
            </label>
          </li>
        ))}
      </ul>
      {facets.length > initial && (
        <button type="button" className={styles.more} aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded((v) => !v)}>
          {expanded ? "Show fewer" : `Show all ${facets.length}`}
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
  const meta = useFiltersMeta();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [salaryMin, setSalaryMin] = useState(filters.salary_min ? String(filters.salary_min / 1e6) : "");
  const [salaryMax, setSalaryMax] = useState(filters.salary_max ? String(filters.salary_max / 1e6) : "");
  useEffect(() => {
    setSalaryMin(filters.salary_min ? String(filters.salary_min / 1e6) : "");
    setSalaryMax(filters.salary_max ? String(filters.salary_max / 1e6) : "");
  }, [filters.salary_min, filters.salary_max]);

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

  const active: { key: ListKey | "salary"; value: string; text: string }[] = [
    ...filters.category.map((value) => ({ key: "category" as const, value, text: label(value) })),
    ...filters.location.map((value) => ({ key: "location" as const, value, text: titleCase(value) })),
    ...filters.work_mode.map((value) => ({ key: "work_mode" as const, value, text: label(value) })),
    ...filters.employment_type.map((value) => ({ key: "employment_type" as const, value, text: label(value) })),
    ...(filters.salary_min != null || filters.salary_max != null
      ? [
          {
            key: "salary" as const,
            value: "salary",
            text: `${filters.salary_min != null ? millions(filters.salary_min) : "0"}–${filters.salary_max != null ? millions(filters.salary_max) : "any"} VND`,
          },
        ]
      : []),
  ];
  const remove = (item: (typeof active)[number]) =>
    item.key === "salary" ? onChange({ ...filters, salary_min: null, salary_max: null }) : toggle(item.key, item.value);

  const data = meta.data;
  const workModes = WORK_MODES.map((mode) => ({
    ...mode,
    count: data?.work_modes.find((f) => f.value === mode.value)?.count ?? 0,
  }));

  return (
    <div className={styles.root}>
      <div className={styles.activeBar}>
        <button type="button" className={`btn btn-secondary btn-sm ${styles.sheetToggle}`} onClick={() => setSheetOpen(true)}>
          <SlidersHorizontal size={16} aria-hidden="true" /> Filters{active.length ? ` (${active.length})` : ""}
        </button>
        {active.length > 0 && (
          <ul className={styles.activeChips} aria-label="Active filters">
            {active.map((item) => (
              <li key={`${item.key}-${item.value}`} className="chip">
                {item.text}
                <button type="button" aria-label={`Remove filter ${item.text}`} onClick={() => remove(item)}>
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
            <li>
              <button type="button" className={styles.clear} onClick={() => onChange(EMPTY_FILTERS)}>
                Clear all
              </button>
            </li>
          </ul>
        )}
      </div>
      <div className={styles.scrim} data-open={sheetOpen} onClick={() => setSheetOpen(false)} aria-hidden="true" />
      <aside className={styles.panel} data-open={sheetOpen} aria-label="Filters">
        <div className={styles.panelHead}>
          <h2>Filters</h2>
          <button type="button" className={`icon-btn ${styles.close}`} aria-label="Close filters" onClick={() => setSheetOpen(false)}>
            <X size={18} />
          </button>
        </div>
        {meta.isPending && <div className="skeleton" style={{ height: 240 }} />}
        {meta.isError && <p className="field-hint">Filters could not load. Results still work without them.</p>}
        {data && (
          <>
            <FacetGroup title="Category" facets={data.categories} selected={filters.category} onToggle={(v) => toggle("category", v)} format={label} />
            <FacetGroup title="Location" facets={data.locations} selected={filters.location} onToggle={(v) => toggle("location", v)} format={titleCase} />
            <FacetGroup
              title="Work mode"
              facets={workModes}
              selected={filters.work_mode}
              onToggle={(v) => toggle("work_mode", v)}
              format={label}
            />
            <FacetGroup
              title="Employment type"
              facets={data.employment_types}
              selected={filters.employment_type}
              onToggle={(v) => toggle("employment_type", v)}
              format={label}
              initial={4}
            />
            <fieldset className={styles.group}>
              <legend>Monthly salary (million VND)</legend>
              <form
                className={styles.salary}
                onSubmit={(event) => {
                  event.preventDefault();
                  applySalary();
                }}
              >
                <label>
                  <span className="visually-hidden">Minimum salary in million VND</span>
                  <input className="input" inputMode="decimal" placeholder="Min" value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} onBlur={applySalary} />
                </label>
                <span aria-hidden="true">–</span>
                <label>
                  <span className="visually-hidden">Maximum salary in million VND</span>
                  <input className="input" inputMode="decimal" placeholder="Max" value={salaryMax} onChange={(e) => setSalaryMax(e.target.value)} onBlur={applySalary} />
                </label>
              </form>
              <p className="field-hint">
                Ads range {millions(data.salary_min)}–{millions(data.salary_max)}. Ads with no salary are hidden once you set a range.
              </p>
            </fieldset>
          </>
        )}
        <button type="button" className={`btn ${styles.done}`} onClick={() => setSheetOpen(false)}>
          Show results
        </button>
      </aside>
    </div>
  );
}
