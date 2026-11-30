import { CheckCircle2, CircleAlert, Gauge } from "lucide-react";
import { useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts";
import { useBenchmarks } from "../api/hooks";
import type { BenchmarkRow } from "../api/types";
import { EmptyState, ErrorState } from "../components/States";
import { errorMessage } from "../i18n/errors";
import { useFormat } from "../i18n/useFormat";
import styles from "./Insights.module.css";

// Two series, brand colours only. Optimised = forest solid (the hero), baseline = amber dashed.
// Amber is 1.8:1 on white, so both lines are direct-labelled and every value is in the table view.
const FOREST = "#164A41";
const AMBER = "#F1B24A";
const FERN = "#4D774E";
const INSIDE_BOTTOM_RIGHT = "insideBottomRight" as const;
const sizeLabel = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
const GRID = "color-mix(in srgb, #164A41 10%, white)";
const AXIS = "color-mix(in srgb, #164A41 70%, white)";

const SORT_KEYS = ["heap_top_k", "merge_sort", "quick_sort", "heap_sort", "insertion_sort", "bubble_sort"] as const;
type SortKey = (typeof SORT_KEYS)[number];
const isSortKey = (algorithm: string): algorithm is SortKey => (SORT_KEYS as readonly string[]).includes(algorithm);

function LatencyTooltip({ active, payload, label }: TooltipProps<number, string>) {
  const { t } = useTranslation("insights");
  const format = useFormat();
  if (!active || !payload?.length) return null;
  const opt = payload.find((p) => p.dataKey === "optimised")?.value as number | undefined;
  const base = payload.find((p) => p.dataKey === "baseline")?.value as number | undefined;
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitle}>{t("latency.tooltipJobs", { size: format.count(Number(label)) })}</p>
      <p>
        <span className={styles.swatch} style={{ background: FOREST }} /> <span>{t("latency.optimisedShort")}</span> <strong>{opt != null ? format.ms(opt) : "–"}</strong>
      </p>
      <p>
        <span className={styles.swatch} style={{ background: AMBER }} /> <span>{t("latency.baselineShort")}</span> <strong>{base != null ? format.ms(base) : "–"}</strong>
      </p>
      {opt && base ? <p className={styles.tooltipNote}>{t("latency.faster", { value: format.decimal(base / opt, 1) })}</p> : null}
    </div>
  );
}

function CountTooltip({ active, payload }: TooltipProps<number, string>) {
  const { t } = useTranslation("insights");
  const format = useFormat();
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as { name: string; comparisons: number; median: number | null };
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitle}>{row.name}</p>
      <p>{t("counts.comparisons", { value: format.count(row.comparisons) })}</p>
      {row.median != null && <p className={styles.tooltipNote}>{t("counts.median", { value: format.ms(row.median) })}</p>}
    </div>
  );
}

/** PRD 12.3 CorrectnessBadge: every algorithm's output was checked against a trusted full sort. */
function CorrectnessBadge({ rows }: { rows: BenchmarkRow[] }) {
  const { t } = useTranslation("insights");
  const format = useFormat();
  const checked = rows.filter((r) => r.correctness_passed !== null);
  const failed = checked.filter((r) => !r.correctness_passed);
  const ok = failed.length === 0 && checked.length > 0;
  return (
    <div className={styles.badge} data-ok={ok}>
      {ok ? <CheckCircle2 size={22} aria-hidden="true" /> : <CircleAlert size={22} aria-hidden="true" />}
      <div>
        <strong>{ok ? t("correctness.pass") : t("correctness.fail", { count: failed.length })}</strong>
        <span>{t("correctness.detail", { ok: format.count(checked.length - failed.length), total: format.count(checked.length) })}</span>
      </div>
    </div>
  );
}

export function Insights() {
  const { t } = useTranslation("insights");
  const format = useFormat();
  const query = useBenchmarks();
  const axisLabel = { value: t("latency.axis"), position: INSIDE_BOTTOM_RIGHT, offset: -4, fill: AXIS, fontSize: 12 };
  const data = query.data?.status === "done" ? query.data : null;
  const rows = data?.results ?? [];
  const sizes = useMemo(() => [...new Set(rows.map((r) => r.dataset_size))].sort((a, b) => a - b), [rows]);
  const [picked, setPicked] = useState<number | null>(null);
  const size = picked ?? sizes.find((s) => s >= 5000) ?? sizes[sizes.length - 1];

  const latency = useMemo(
    () =>
      sizes.map((n) => ({
        size: n,
        optimised: rows.find((r) => r.dataset_size === n && r.algorithm === "pipeline_optimised")?.median_ms ?? null,
        baseline: rows.find((r) => r.dataset_size === n && r.algorithm === "pipeline_baseline")?.median_ms ?? null,
      })),
    [rows, sizes],
  );
  const counts = useMemo(
    () =>
      rows
        .filter((r) => r.dataset_size === size && isSortKey(r.algorithm))
        .map((r) => ({
          name: t(`algorithms.${r.algorithm as SortKey}`),
          comparisons: r.comparisons ?? 0,
          median: r.median_ms,
          skipped: r.comparisons == null,
          note: r.note,
        }))
        .sort((a, b) => b.comparisons - a.comparisons),
    [rows, size, t],
  );
  const largest = latency[latency.length - 1];
  const speedup = largest?.baseline && largest?.optimised ? largest.baseline / largest.optimised : null;
  const lookups = rows.filter((r) => r.algorithm === "binary_search_iterative" && r.dataset_size === size)[0];
  const skipped = counts.filter((c) => c.skipped);

  return (
    <div className={styles.insights}>
      <section className={styles.band}>
        <div className="page">
          <p className={styles.kicker}>{t("kicker")}</p>
          <h1>{t("title")}</h1>
          <p className={styles.lede}>{t("lede")}</p>
        </div>
      </section>

      <div className={`page ${styles.body}`}>
        {query.isPending && <div className="skeleton" style={{ height: 420 }} aria-busy="true" />}
        {query.isError && (query.error as { status?: number }).status === 404 && (
          <EmptyState title={t("empty.title")}>
            <Trans t={t} i18nKey="empty.text" components={{ code: <code /> }} />
          </EmptyState>
        )}
        {query.isError && (query.error as { status?: number }).status !== 404 && (
          <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
        )}
        {query.data && query.data.status !== "done" && (
          <EmptyState title={t("empty.running")}>{t("empty.runningText")}</EmptyState>
        )}

        {data && (
          <>
            <div className={styles.tiles}>
              <div className={`card ${styles.tile}`}>
                <Gauge size={20} aria-hidden="true" />
                <span className={styles.tileLabel}>{t("tiles.speedup", { size: format.count(largest.size) })}</span>
                <span className={styles.tileValue}>{speedup ? `${format.decimal(speedup, 1)}×` : "–"}</span>
                <span className={styles.tileSub}>
                  {largest.optimised != null && largest.baseline != null ? t("tiles.perQuery", { fast: format.ms(largest.optimised), slow: format.ms(largest.baseline) }) : ""}
                </span>
              </div>
              <div className={`card ${styles.tile}`}>
                <span className={styles.tileLabel}>{t("tiles.binary", { size: format.count(size) })}</span>
                <span className={styles.tileValue}>{lookups?.comparisons ?? "–"}</span>
                <span className={styles.tileSub}>{t("tiles.binarySub", { keys: format.count(lookups?.records_examined ?? 0) })}</span>
              </div>
              <CorrectnessBadge rows={rows} />
            </div>

            <figure className={`card ${styles.chart}`}>
              <figcaption>
                <h2>{t("latency.title")}</h2>
                <p>{t("latency.sub")}</p>
              </figcaption>
              <div className={styles.plot} role="img" aria-label={t("latency.aria", { size: format.count(largest.size), fast: format.ms(largest.optimised ?? 0), slow: format.ms(largest.baseline ?? 0) })}>
                <ResponsiveContainer width="100%" height={340}>
                  <LineChart data={latency} margin={{ top: 16, right: 132, bottom: 8, left: 4 }}>
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis
                      dataKey="size"
                      tickFormatter={(n: number) => sizeLabel(n)}
                      stroke={AXIS}
                      tickLine={false}
                      axisLine={{ stroke: GRID }}
                      fontSize={12}
                      label={axisLabel}
                    />
                    <YAxis stroke={AXIS} tickLine={false} axisLine={false} fontSize={12} width={60} tickFormatter={(v: number) => format.ms(v)} />
                    <Tooltip content={<LatencyTooltip />} cursor={{ stroke: AXIS, strokeDasharray: "3 3" }} />
                    <Legend verticalAlign="top" align="left" height={32} iconType="plainline" formatter={(v) => <span className={styles.legendText}>{v}</span>} />
                    <Line
                      name={t("latency.baseline")}
                      type="monotone"
                      dataKey="baseline"
                      stroke={AMBER}
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      dot={{ r: 4, fill: AMBER, stroke: "#fff", strokeWidth: 2 }}
                      activeDot={{ r: 6, stroke: "#fff", strokeWidth: 2 }}
                      isAnimationActive={false}
                    >
                      <LabelList dataKey="baseline" content={EndLabel(t("latency.baselineShort"), latency.length - 1, format.ms)} />
                    </Line>
                    <Line
                      name={t("latency.optimised")}
                      type="monotone"
                      dataKey="optimised"
                      stroke={FOREST}
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: FOREST, stroke: "#fff", strokeWidth: 2 }}
                      activeDot={{ r: 6, stroke: "#fff", strokeWidth: 2 }}
                      isAnimationActive={false}
                    >
                      <LabelList dataKey="optimised" content={EndLabel(t("latency.optimisedShort"), latency.length - 1, format.ms)} />
                    </Line>
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </figure>

            <figure className={`card ${styles.chart}`}>
              <figcaption className={styles.countHead}>
                <div>
                  <h2>{t("counts.title")}</h2>
                  <p>{t("counts.sub")}</p>
                </div>
                <div className={styles.sizes} role="radiogroup" aria-label={t("counts.sizes")}>
                  {sizes.map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={n === size} onClick={() => setPicked(n)}>
                      {sizeLabel(n)}
                    </button>
                  ))}
                </div>
              </figcaption>
              <div className={styles.plot} role="img" aria-label={t("counts.aria", { size: format.count(size) })}>
                <ResponsiveContainer width="100%" height={Math.max(160, counts.filter((c) => !c.skipped).length * 46 + 30)}>
                  <BarChart data={counts.filter((c) => !c.skipped)} layout="vertical" margin={{ top: 4, right: 80, bottom: 4, left: 8 }} barCategoryGap={8}>
                    <CartesianGrid stroke={GRID} horizontal={false} />
                    <XAxis type="number" stroke={AXIS} tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v: number) => format.count(v)} />
                    <YAxis type="category" dataKey="name" stroke={AXIS} tickLine={false} axisLine={false} width={130} fontSize={13} />
                    <Tooltip content={<CountTooltip />} cursor={{ fill: "color-mix(in srgb, #9DC88D 20%, transparent)" }} />
                    <Bar dataKey="comparisons" fill={FERN} radius={[0, 4, 4, 0]} maxBarSize={26} isAnimationActive={false}>
                      <LabelList dataKey="comparisons" position="right" formatter={(v: number) => format.count(v)} fill={FOREST} fontSize={12} fontWeight={600} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {skipped.length > 0 && (
                <p className={styles.chartNote}>
                  {t("counts.skipped", { names: skipped.map((s) => s.name).join(", ") })}
                </p>
              )}
            </figure>

            <details className={`card ${styles.table}`}>
              <summary>{t("table.summary")}</summary>
              <div className={styles.tableScroll}>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{t("table.algorithm")}</th>
                      <th scope="col">{t("table.jobs")}</th>
                      <th scope="col">{t("table.median")}</th>
                      <th scope="col">{t("table.p95")}</th>
                      <th scope="col">{t("table.comparisons")}</th>
                      <th scope="col">{t("table.examined")}</th>
                      <th scope="col">{t("table.correct")}</th>
                      <th scope="col">{t("table.note")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={`${r.algorithm}-${r.dataset_size}`}>
                        <th scope="row">{r.algorithm}</th>
                        <td>{format.count(r.dataset_size)}</td>
                        <td>{r.median_ms != null ? format.ms(r.median_ms) : "–"}</td>
                        <td>{r.p95_ms != null ? format.ms(r.p95_ms) : "–"}</td>
                        <td>{r.comparisons != null ? format.count(r.comparisons) : "–"}</td>
                        <td>{r.records_examined != null ? format.count(r.records_examined) : "–"}</td>
                        <td>{r.correctness_passed == null ? "–" : r.correctness_passed ? t("table.yes") : t("table.no")}</td>
                        <td>{r.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>

            <section className={`card ${styles.env}`} aria-labelledby="env-title">
              <h2 id="env-title">{t("env.title")}</h2>
              <dl>
                <div>
                  <dt>{t("env.run")}</dt>
                  <dd>{format.dateTime(data.created_at)}</dd>
                </div>
                <div>
                  <dt>{t("env.seed")}</dt>
                  <dd>{data.seed}</dd>
                </div>
                <div>
                  <dt>{t("env.repetitions")}</dt>
                  <dd>{rows[0]?.repetitions}</dd>
                </div>
                {Object.entries(data.environment).map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{String(value)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

/** Direct label at the last point of a line, so identity is never colour alone. */
function EndLabel(text: string, lastIndex: number, formatMs: (value: number) => string) {
  return function Label(props: { x?: number | string; y?: number | string; index?: number; value?: number | string }) {
    if (props.index !== lastIndex || props.x == null || props.y == null) return null;
    return (
      <text x={Number(props.x) + 10} y={Number(props.y) + 4} fill={FOREST} fontSize={12} fontWeight={700}>
        {text} {props.value != null ? formatMs(Number(props.value)) : ""}
      </text>
    );
  };
}
