import { CheckCircle2, CircleAlert, Gauge } from "lucide-react";
import { useMemo, useState } from "react";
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
import { formatCount, ms } from "../lib/format";
import styles from "./Insights.module.css";

// Two series, brand colours only. Optimised = forest solid (the hero), baseline = amber dashed.
// Amber is 1.8:1 on white, so both lines are direct-labelled and every value is in the table view.
const FOREST = "#164A41";
const AMBER = "#F1B24A";
const FERN = "#4D774E";
const GRID = "color-mix(in srgb, #164A41 10%, white)";
const AXIS = "color-mix(in srgb, #164A41 70%, white)";

const SORTS: Record<string, string> = {
  heap_top_k: "Heap Top-K (used)",
  merge_sort: "Merge sort",
  quick_sort: "Quick sort",
  heap_sort: "Heap sort",
  insertion_sort: "Insertion sort",
  bubble_sort: "Bubble sort",
};

function LatencyTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;
  const opt = payload.find((p) => p.dataKey === "optimised")?.value as number | undefined;
  const base = payload.find((p) => p.dataKey === "baseline")?.value as number | undefined;
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitle}>{formatCount(Number(label))} jobs</p>
      <p>
        <span className={styles.swatch} style={{ background: FOREST }} /> Optimised <strong>{opt != null ? ms(opt) : "–"}</strong>
      </p>
      <p>
        <span className={styles.swatch} style={{ background: AMBER }} /> Baseline <strong>{base != null ? ms(base) : "–"}</strong>
      </p>
      {opt && base ? <p className={styles.tooltipNote}>{(base / opt).toFixed(1)}× faster</p> : null}
    </div>
  );
}

function CountTooltip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as { name: string; comparisons: number; median: number | null };
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitle}>{row.name}</p>
      <p>
        <strong>{formatCount(row.comparisons)}</strong> comparisons
      </p>
      {row.median != null && <p className={styles.tooltipNote}>median {ms(row.median)}</p>}
    </div>
  );
}

/** PRD 12.3 CorrectnessBadge: every algorithm's output was checked against a trusted full sort. */
function CorrectnessBadge({ rows }: { rows: BenchmarkRow[] }) {
  const checked = rows.filter((r) => r.correctness_passed !== null);
  const failed = checked.filter((r) => !r.correctness_passed);
  const ok = failed.length === 0 && checked.length > 0;
  return (
    <div className={styles.badge} data-ok={ok}>
      {ok ? <CheckCircle2 size={22} aria-hidden="true" /> : <CircleAlert size={22} aria-hidden="true" />}
      <div>
        <strong>{ok ? "All correctness checks passed" : `${failed.length} correctness check${failed.length === 1 ? "" : "s"} failed`}</strong>
        <span>
          {formatCount(checked.length - failed.length)} of {formatCount(checked.length)} runs matched the trusted full-sort result
        </span>
      </div>
    </div>
  );
}

export function Insights() {
  const query = useBenchmarks();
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
        .filter((r) => r.dataset_size === size && r.algorithm in SORTS)
        .map((r) => ({
          name: SORTS[r.algorithm],
          comparisons: r.comparisons ?? 0,
          median: r.median_ms,
          skipped: r.comparisons == null,
          note: r.note,
        }))
        .sort((a, b) => b.comparisons - a.comparisons),
    [rows, size],
  );
  const largest = latency[latency.length - 1];
  const speedup = largest?.baseline && largest?.optimised ? largest.baseline / largest.optimised : null;
  const lookups = rows.filter((r) => r.algorithm === "binary_search_iterative" && r.dataset_size === size)[0];
  const skipped = counts.filter((c) => c.skipped);

  return (
    <div className={styles.insights}>
      <section className={styles.band}>
        <div className="page">
          <p className={styles.kicker}>Insights</p>
          <h1>How fast the engine is, measured.</h1>
          <p className={styles.lede}>
            The optimised pipeline (inverted index + bounded heap) against a baseline (linear scan + merge sort), with identical scoring,
            on growing slices of the dataset. Median of repeated runs.
          </p>
        </div>
      </section>

      <div className={`page ${styles.body}`}>
        {query.isPending && <div className="skeleton" style={{ height: 420 }} aria-busy="true" />}
        {query.isError && (query.error as { status?: number }).status === 404 && (
          <EmptyState title="No benchmark results yet">
            Run <code>make benchmarks</code> in the repository root, then reload this page.
          </EmptyState>
        )}
        {query.isError && (query.error as { status?: number }).status !== 404 && (
          <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
        )}
        {query.data && query.data.status !== "done" && (
          <EmptyState title="A benchmark is running">This page refreshes by itself when it finishes.</EmptyState>
        )}

        {data && (
          <>
            <div className={styles.tiles}>
              <div className={`card ${styles.tile}`}>
                <Gauge size={20} aria-hidden="true" />
                <span className={styles.tileLabel}>Speed-up at {formatCount(largest.size)} jobs</span>
                <span className={styles.tileValue}>{speedup ? `${speedup.toFixed(1)}×` : "–"}</span>
                <span className={styles.tileSub}>
                  {largest.optimised != null && ms(largest.optimised)} vs {largest.baseline != null && ms(largest.baseline)} per query
                </span>
              </div>
              <div className={`card ${styles.tile}`}>
                <span className={styles.tileLabel}>Binary search at {formatCount(size)} jobs</span>
                <span className={styles.tileValue}>{lookups?.comparisons ?? "–"}</span>
                <span className={styles.tileSub}>comparisons per lookup, over {formatCount(lookups?.records_examined ?? 0)} sorted keys</span>
              </div>
              <CorrectnessBadge rows={rows} />
            </div>

            <figure className={`card ${styles.chart}`}>
              <figcaption>
                <h2>Query latency vs dataset size</h2>
                <p>Median milliseconds per query. Lower is better.</p>
              </figcaption>
              <div className={styles.plot} role="img" aria-label={`Line chart: at ${formatCount(largest.size)} jobs the optimised pipeline takes ${largest.optimised} ms and the baseline ${largest.baseline} ms. Full values in the table below.`}>
                <ResponsiveContainer width="100%" height={340}>
                  <LineChart data={latency} margin={{ top: 16, right: 132, bottom: 8, left: 4 }}>
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis
                      dataKey="size"
                      tickFormatter={sizeLabel}
                      stroke={AXIS}
                      tickLine={false}
                      axisLine={{ stroke: GRID }}
                      fontSize={12}
                      label={{ value: "jobs in the index", position: "insideBottomRight", offset: -4, fill: AXIS, fontSize: 12 }}
                    />
                    <YAxis stroke={AXIS} tickLine={false} axisLine={false} fontSize={12} width={60} unit=" ms" />
                    <Tooltip content={<LatencyTooltip />} cursor={{ stroke: AXIS, strokeDasharray: "3 3" }} />
                    <Legend verticalAlign="top" align="left" height={32} iconType="plainline" formatter={(v) => <span className={styles.legendText}>{v}</span>} />
                    <Line
                      name="Baseline: linear scan + merge sort"
                      type="monotone"
                      dataKey="baseline"
                      stroke={AMBER}
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      dot={{ r: 4, fill: AMBER, stroke: "#fff", strokeWidth: 2 }}
                      activeDot={{ r: 6, stroke: "#fff", strokeWidth: 2 }}
                      isAnimationActive={false}
                    >
                      <LabelList dataKey="baseline" content={EndLabel("Baseline", latency.length - 1)} />
                    </Line>
                    <Line
                      name="Optimised: inverted index + heap"
                      type="monotone"
                      dataKey="optimised"
                      stroke={FOREST}
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: FOREST, stroke: "#fff", strokeWidth: 2 }}
                      activeDot={{ r: 6, stroke: "#fff", strokeWidth: 2 }}
                      isAnimationActive={false}
                    >
                      <LabelList dataKey="optimised" content={EndLabel("Optimised", latency.length - 1)} />
                    </Line>
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </figure>

            <figure className={`card ${styles.chart}`}>
              <figcaption className={styles.countHead}>
                <div>
                  <h2>Comparisons to pick the Top 10</h2>
                  <p>Key comparisons each method makes on the same scored pool. Fewer is better.</p>
                </div>
                <div className={styles.sizes} role="radiogroup" aria-label="Dataset size">
                  {sizes.map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={n === size} onClick={() => setPicked(n)}>
                      {sizeLabel(n)}
                    </button>
                  ))}
                </div>
              </figcaption>
              <div className={styles.plot} role="img" aria-label={`Bar chart of comparisons at ${formatCount(size)} jobs. Full values in the table below.`}>
                <ResponsiveContainer width="100%" height={Math.max(160, counts.filter((c) => !c.skipped).length * 46 + 30)}>
                  <BarChart data={counts.filter((c) => !c.skipped)} layout="vertical" margin={{ top: 4, right: 80, bottom: 4, left: 8 }} barCategoryGap={8}>
                    <CartesianGrid stroke={GRID} horizontal={false} />
                    <XAxis type="number" stroke={AXIS} tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v) => formatCount(v)} />
                    <YAxis type="category" dataKey="name" stroke={AXIS} tickLine={false} axisLine={false} width={130} fontSize={13} />
                    <Tooltip content={<CountTooltip />} cursor={{ fill: "color-mix(in srgb, #9DC88D 20%, transparent)" }} />
                    <Bar dataKey="comparisons" fill={FERN} radius={[0, 4, 4, 0]} maxBarSize={26} isAnimationActive={false}>
                      <LabelList dataKey="comparisons" position="right" formatter={(v: number) => formatCount(v)} fill={FOREST} fontSize={12} fontWeight={600} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {skipped.length > 0 && (
                <p className={styles.chartNote}>
                  Not run at this size: {skipped.map((s) => s.name).join(", ")} (quadratic, capped at 2,000 pooled jobs).
                </p>
              )}
            </figure>

            <details className={`card ${styles.table}`}>
              <summary>Table view: every benchmark row</summary>
              <div className={styles.tableScroll}>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Algorithm</th>
                      <th scope="col">Jobs</th>
                      <th scope="col">Median</th>
                      <th scope="col">p95</th>
                      <th scope="col">Comparisons</th>
                      <th scope="col">Examined</th>
                      <th scope="col">Correct</th>
                      <th scope="col">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={`${r.algorithm}-${r.dataset_size}`}>
                        <th scope="row">{r.algorithm}</th>
                        <td>{formatCount(r.dataset_size)}</td>
                        <td>{r.median_ms != null ? ms(r.median_ms) : "–"}</td>
                        <td>{r.p95_ms != null ? ms(r.p95_ms) : "–"}</td>
                        <td>{r.comparisons != null ? formatCount(r.comparisons) : "–"}</td>
                        <td>{r.records_examined != null ? formatCount(r.records_examined) : "–"}</td>
                        <td>{r.correctness_passed == null ? "–" : r.correctness_passed ? "Yes" : "No"}</td>
                        <td>{r.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>

            <section className={`card ${styles.env}`} aria-labelledby="env-title">
              <h2 id="env-title">Environment</h2>
              <dl>
                <div>
                  <dt>Run</dt>
                  <dd>{new Date(data.created_at).toLocaleString("en-GB")}</dd>
                </div>
                <div>
                  <dt>Seed</dt>
                  <dd>{data.seed}</dd>
                </div>
                <div>
                  <dt>Repetitions</dt>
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

const sizeLabel = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

/** Direct label at the last point of a line, so identity is never colour alone. */
function EndLabel(text: string, lastIndex: number) {
  return function Label(props: { x?: number | string; y?: number | string; index?: number; value?: number | string }) {
    if (props.index !== lastIndex || props.x == null || props.y == null) return null;
    return (
      <text x={Number(props.x) + 10} y={Number(props.y) + 4} fill={FOREST} fontSize={12} fontWeight={700}>
        {text} {props.value != null ? ms(Number(props.value)) : ""}
      </text>
    );
  };
}
