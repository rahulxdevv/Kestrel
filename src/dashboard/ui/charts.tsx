import { useId, useMemo, useState, type MouseEvent } from "react";

/**
 * Light chart kit for the dashboard: single-series sparklines and the
 * multi-metric overview chart with per-series toggles. Plain SVG so a whole
 * page of charts stays one cheap paint.
 */

/**
 * Chart colors as CSS variables so both themes get a readable variant;
 * the literals are the dark-theme values used before hydration or in tests.
 */
export const CHART_COLORS = {
  visitors: "var(--k-chart-visitors, #a7a1f2)",
  revenue: "var(--k-chart-revenue, #ff7a2e)",
  pageviews: "var(--k-chart-pageviews, #0d9488)",
  new: "var(--k-chart-new, #00d593)",
  duration: "var(--k-chart-duration, #b7791f)",
  grid: "var(--k-chart-grid, #2b2925)",
  crosshair: "var(--k-chart-crosshair, #4a473f)",
} as const;

export interface Metric {
  key: string;
  label: string;
  color: string;
  /** Values per bucket; scaled to its own max so mixed units share one chart. */
  values: number[];
  /** Formats one value for the hover readout. */
  format: (v: number) => string;
  /** Area fill under the line (main metric only). */
  area?: boolean;
}

function smoothPath(
  points: { x: number; y: number }[],
  height: number,
): { line: string; area: string } {
  if (!points.length) return { line: "", area: "" };
  // Catmull-Rom through every point: passes through the data (unlike
  // midpoint curves) with no corners, so peaks and troughs stay smooth.
  const { x: x0, y: y0 } = points[0];
  let line = `M ${x0.toFixed(2)} ${y0.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    line += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  const last = points[points.length - 1];
  return { line, area: `${line} L ${last.x} ${height} L ${x0} ${height} Z` };
}

export function Sparkline({
  values,
  color = "var(--k-chart-visitors, #a7a1f2)",
  height = 36,
  width = 120,
}: {
  values: number[];
  color?: string;
  height?: number;
  width?: number;
}) {
  const gradientId = `spark-${useId().replace(/:/g, "")}`;
  const data = values.length ? values : [0, 0];
  const max = Math.max(1, ...data);
  const step = width / Math.max(1, data.length - 1);
  const points = data.map((v, i) => ({
    x: i * step,
    y: height - 2 - (v / max) * (height - 6),
  }));
  const { line, area } = smoothPath(points, height);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height={height}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="block"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.42" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function MiniBars({
  values,
  color = "var(--k-chart-visitors, #8a84d8)",
  height = 36,
}: {
  values: number[];
  color?: string;
  height?: number;
}) {
  const data = values.length ? values : [0];
  const max = Math.max(1, ...data);
  const w = 100 / data.length;
  return (
    <svg
      viewBox="0 0 100 36"
      width="100%"
      height={height}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="block"
    >
      {data.map((v, i) => {
        const h = v > 0 ? Math.max(1.5, (v / max) * 32) : 0.5;
        return (
          <rect
            key={i}
            x={i * w + w * 0.18}
            y={36 - h}
            width={w * 0.64}
            height={h}
            rx={0.8}
            fill={v > 0 ? color : "var(--k-chart-empty, #2b2925)"}
          />
        );
      })}
    </svg>
  );
}

/**
 * Evenly spaced date labels for the chart axis: first at 0%, last at 100%,
 * with up to four in between (like the reference's Nov 12 / Nov 19 / Nov 26 /
 * Dec 3 / Dec 10). Positions are fractions of the chart width.
 */
function dateTicks(labels: string[]): { label: string; at: number }[] {
  const n = labels.length;
  if (!n) return [];
  if (n === 1) return [{ label: labels[0], at: 0 }];
  // Aim for ~5 ticks; thin out for short ranges where labels would collide.
  const want = Math.min(5, n);
  const step = (n - 1) / (want - 1);
  const ticks: { label: string; at: number; index: number }[] = [];
  for (let k = 0; k < want; k++) {
    const i = Math.round(k * step);
    if (ticks.length && i === ticks[ticks.length - 1].index) continue;
    ticks.push({ label: labels[i], at: i / (n - 1), index: i });
  }
  // Always end on the last label.
  if (ticks[ticks.length - 1].index !== n - 1)
    ticks[ticks.length - 1] = { label: labels[n - 1], at: 1, index: n - 1 };
  return ticks;
}

/**
 * The overview chart: purple bars for counts, smooth lines for rates (revenue, duration),
 * dual axes, toggle chips, and a rich hover readout that follows the crosshair.
 */
export function MultiChart({
  labels,
  metrics,
  defaultOn,
  height = 290,
  extraStats,
  details,
  deltas,
  granularity,
  onGranularityChange,
  previousAvg,
  bucketMeta,
}: {
  labels: string[];
  metrics: Metric[];
  /** Metric keys visible on first render; the rest stay available as toggles. */
  defaultOn?: string[];
  height?: number;
  /** Short "label value" strings shown after the legend chips. */
  extraStats?: string[];
  /** Extra label/value rows shown under a divider in the hover card. */
  details?: { label: string; value: string }[];
  /** Per-bucket percent change vs the previous period, shown beside each metric. */
  deltas?: Record<string, number[]>;
  /** Active granularity ("day" | "week" | ...) for the segmented toggle. */
  granularity?: string;
  /** Optional handler to switch between Day / Week granularity. */
  onGranularityChange?: (g: "day" | "week") => void;
  /** Optional previous-period per-bucket average for the primary line metric. */
  previousAvg?: number;
  /** Optional per-bucket breakdown shown in the rich hover card. */
  bucketMeta?: {
    newVisitors: number;
    returningVisitors: number;
    topSource?: string | null;
    topVisitors?: number;
  }[];
}) {
  const gradientId = `multi-${useId().replace(/:/g, "")}`;
  const [on, setOn] = useState<Set<string>>(
    () => new Set(defaultOn ?? metrics.slice(0, 2).map((m) => m.key)),
  );
  const [showPrev, setShowPrev] = useState(true);
  const [showExpected, setShowExpected] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const visible = metrics.filter((m) => on.has(m.key));

  // Counts render as glassy bars; rate metrics (revenue, duration…) render
  // as smooth curves using Kestrel's own theme colors.
  const barMetric = visible.find(
    (m) => m.key === "visitors" || m.key === "pageviews" || m.key === "new",
  );
  const lineMetrics = visible.filter((m) => m !== barMetric);
  const maxBar = barMetric ? Math.max(1, ...barMetric.values) : 1;
  const maxOf = (m: Metric) => Math.max(1, ...m.values);
  // The money line drives the right-hand axis label and its area fill.
  const lineMetric =
    lineMetrics.find((m) => m.key === "revenue") ?? lineMetrics[0];
  const lineMax = lineMetric
    ? Math.max(
        maxOf(lineMetric),
        showPrev && previousAvg ? previousAvg : 0,
      )
    : 1;
  const n = Math.max(1, labels.length);
  const barW = 100 / n;
  const xAt = (i: number) => (i + 0.5) * barW;
  const yTop = 6;
  const yBase = 98;

  const toggle = (key: string) =>
    setOn((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        // Always keep at least one series on the chart.
        if (next.size > 1) next.delete(key);
      } else next.add(key);
      return next;
    });

  const geo = useMemo(() => {
    return lineMetrics.map((m) => {
      const mMax = m === lineMetric ? lineMax : maxOf(m);
      const pts = m.values.map((v, i) => ({
        x: xAt(i),
        y: yBase - (v / mMax) * (yBase - yTop),
      }));
      const full = smoothPath(pts, yBase);
      // Split the final segment so the current/in-progress bucket draws dashed.
      let solid = full.line;
      let tail = "";
      if (pts.length > 2) {
        const solidPath = smoothPath(pts.slice(0, -1), yBase);
        const a = pts[pts.length - 2];
        const b = pts[pts.length - 1];
        solid = solidPath.line;
        tail = `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} L ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
      }
      return { metric: m, max: mMax, line: full.line, area: full.area, solid, tail };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineMetrics, maxBar, lineMax]);

  // Smoothed grey "expected" baseline curve (centered 5-bucket moving average),
  // matching Google Analytics' subtle grey comparison line.
  // Kept ABOVE the early return to satisfy React's Rules of Hooks.
  const expectedPath = useMemo(() => {
    if (!labels.length || !showExpected || !lineMetric || lineMetric.values.length < 3) return "";
    const vals = lineMetric.values;
    const smoothed = vals.map((_, i) => {
      const s = Math.max(0, i - 2);
      const e = Math.min(vals.length - 1, i + 2);
      let sum = 0;
      for (let j = s; j <= e; j++) sum += vals[j];
      return sum / (e - s + 1);
    });
    const pts = smoothed.map((v, i) => ({
      x: xAt(i),
      y: yBase - (v / lineMax) * (yBase - yTop),
    }));
    return smoothPath(pts, yBase).line;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labels.length, showExpected, lineMetric, lineMax]);

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setHover(Math.round(frac * Math.max(0, labels.length - 1)));
  };

  if (!labels.length) {
    return (
      <div
        className="flex items-center justify-center text-sm text-stone-400"
        style={{ height }}
      >
        No data in this period.
      </div>
    );
  }

  const prevY =
    showPrev && lineMetric && previousAvg && previousAvg > 0
      ? yBase - (previousAvg / lineMax) * (yBase - yTop)
      : null;

  return (
    <div>
      {/* Top header: rounded-square legend toggles on left, Previous period + Day/Week on right. */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {metrics.map((m) => {
            const active = on.has(m.key);
            const total = m.values.reduce((a, b) => a + b, 0);
            return (
              <button
                key={m.key}
                onClick={() => toggle(m.key)}
                aria-pressed={active}
                className={`group flex items-center gap-1.5 text-[12px] transition ${
                  active
                    ? "text-stone-500"
                    : "text-stone-400 opacity-65 hover:opacity-100"
                }`}
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-[4px] border-[1.5px] transition"
                  style={{
                    borderColor: m.color,
                    background: active
                      ? `color-mix(in srgb, ${m.color} 22%, transparent)`
                      : "transparent",
                  }}
                />
                <span className="font-medium">{m.label}</span>
                <span className="font-semibold tabular-nums text-ink">
                  {m.format(total)}
                </span>
              </button>
            );
          })}
          {extraStats?.map((s) => (
            <span
              key={s}
              className="text-[12px] font-medium tabular-nums text-stone-500"
            >
              {s}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          {lineMetric && (
            <button
              type="button"
              onClick={() => setShowExpected((v) => !v)}
              aria-pressed={showExpected}
              className={`flex items-center gap-1.5 text-[12px] transition ${
                showExpected
                  ? "text-stone-400"
                  : "text-stone-400 opacity-50 hover:opacity-100"
              }`}
            >
              <span
                className="w-4 border-t-[1.5px] border-dashed"
                style={{ borderColor: "#8a867e" }}
              />
              <span>Expected</span>
            </button>
          )}
          {previousAvg !== undefined && previousAvg > 0 && lineMetric && (
            <button
              type="button"
              onClick={() => setShowPrev((v) => !v)}
              aria-pressed={showPrev}
              className={`flex items-center gap-1.5 text-[12px] transition ${
                showPrev ? "text-stone-500" : "text-stone-400 opacity-60 hover:opacity-100"
              }`}
            >
              <span
                className="w-4 border-t-[1.5px] border-dotted"
                style={{ borderColor: "var(--k-chart-crosshair, #6e6a64)" }}
              />
              <span>Previous period</span>
            </button>
          )}
          {onGranularityChange && (
            <div className="inline-flex rounded-full bg-stone-100 p-0.5 text-[11.5px]">
              {(["day", "week"] as const).map((g) => {
                const active = (granularity ?? "day") === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onGranularityChange(g)}
                    className={`rounded-full px-2.5 py-0.5 font-medium capitalize transition ${
                      active
                        ? "bg-[var(--k-card-hover)] text-ink"
                        : "text-stone-400 hover:text-ink"
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Plot grid: outside left/right Y-axis gutters keep labels off the bars. */}
      <div className="flex items-stretch gap-2.5">
        {barMetric && (
          <div
            className="flex shrink-0 flex-col justify-between pb-6 pt-0.5 text-right text-[10.5px] tabular-nums text-stone-400"
            style={{ height }}
          >
            <span>{barMetric.format(maxBar)}</span>
            <span>{barMetric.format(Math.round(maxBar / 2))}</span>
            <span>0</span>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div
            className="relative overflow-visible"
            style={{ height: height - 24 }}
            onMouseMove={onMove}
            onMouseLeave={() => setHover(null)}
          >
            <svg
              viewBox="0 0 100 100"
              width="100%"
              height={height - 24}
              preserveAspectRatio="none"
              aria-hidden="true"
              className="block cursor-crosshair"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={lineMetric?.color ?? "var(--k-chart-revenue, #8f8cf5)"}
                    stopOpacity="0.42"
                  />
                  <stop
                    offset="100%"
                    stopColor={lineMetric?.color ?? "var(--k-chart-revenue, #8f8cf5)"}
                    stopOpacity="0.02"
                  />
                </linearGradient>
              </defs>
              {[yTop, (yTop + yBase) / 2, yBase].map((y) => (
                <line
                  key={y}
                  x1="0"
                  y1={y}
                  x2="100"
                  y2={y}
                  stroke="var(--k-chart-grid, rgba(240,238,234,0.08))"
                  strokeWidth={y === yBase ? "0.9" : "0.6"}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {prevY !== null && (
                <line
                  x1="0"
                  y1={prevY}
                  x2="100"
                  y2={prevY}
                  stroke="var(--k-chart-crosshair, #6e6a64)"
                  strokeWidth="1.2"
                  strokeDasharray="2 3"
                  opacity="0.7"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {expectedPath && (
                <path
                  d={expectedPath}
                  fill="none"
                  stroke="#9a968f"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  opacity="0.72"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {barMetric &&
                barMetric.values.map((v, i) => {
                  const h = (v / maxBar) * (yBase - yTop);
                  const isHover = hover === i;
                  return v > 0 ? (
                    <rect
                      key={i}
                      x={xAt(i) - barW * 0.28}
                      y={yBase - h}
                      width={barW * 0.56}
                      height={h}
                      rx={0.55}
                      fill={barMetric.color}
                      fillOpacity={isHover ? 0.92 : 0.68}
                      stroke={barMetric.color}
                      strokeWidth="0.8"
                      strokeOpacity={isHover ? 1 : 0.85}
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : null;
                })}
              {/* Area fill + solid curve + dashed final segment for the live bucket. */}
              {geo.map(({ metric, area, solid, tail }) =>
                metric === lineMetric ? (
                  <g key={metric.key}>
                    <path d={area} fill={`url(#${gradientId})`} />
                    <path
                      d={solid}
                      fill="none"
                      stroke={metric.color}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                    {tail && (
                      <path
                        d={tail}
                        fill="none"
                        stroke={metric.color}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeDasharray="3 3"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </g>
                ) : (
                  <path
                    key={metric.key}
                    d={solid}
                    fill="none"
                    stroke={metric.color}
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.85}
                    vectorEffect="non-scaling-stroke"
                  />
                ),
              )}
              {hover !== null && (
                <line
                  x1={xAt(hover)}
                  y1={yTop}
                  x2={xAt(hover)}
                  y2={yBase}
                  stroke="var(--k-chart-crosshair, #4a473f)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.85"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
            {/* Pixel-space hover dots stay round even though the SVG stretches. */}
            {hover !== null && (
              <div
                className="pointer-events-none absolute inset-0"
                aria-hidden="true"
              >
                <span
                  className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                  style={{
                    left: `${xAt(hover)}%`,
                    top: `${yBase}%`,
                    borderColor: "var(--k-chart-crosshair, #6e6a64)",
                    background: "var(--k-card, #1e1d1a)",
                  }}
                />
                {geo.map(({ metric, max }) => {
                  const v = metric.values[hover] ?? 0;
                  return (
                    <span
                      key={metric.key}
                      className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                      style={{
                        left: `${xAt(hover)}%`,
                        top: `${yBase - (v / max) * (yBase - yTop)}%`,
                        background: metric.color,
                        boxShadow:
                          "0 0 0 2.5px color-mix(in srgb, var(--k-card) 92%, transparent)",
                      }}
                    />
                  );
                })}
              </div>
            )}

            {/* Peak badge riding above the highest point of the primary line. */}
            {hover === null &&
              lineMetric &&
              (() => {
                const peak = maxOf(lineMetric);
                if (peak <= 0) return null;
                const idx = lineMetric.values.indexOf(peak);
                if (idx < 0) return null;
                const yPct = yBase - (peak / lineMax) * (yBase - yTop) - 7;
                return (
                  <span
                    className="pointer-events-none absolute z-10 flex h-4 min-w-4 -translate-x-1/2 items-center justify-center rounded-[4px] px-1 text-[9.5px] font-bold text-white shadow-md"
                    style={{
                      left: `${Math.min(96, Math.max(4, xAt(idx)))}%`,
                      top: `${Math.max(0, yPct)}%`,
                      background: lineMetric.color,
                    }}
                    aria-label={`${lineMetric.label} peak ${lineMetric.format(peak)}`}
                  >
                    {(lineMetric.label[0] ?? "P").toUpperCase()}
                  </span>
                );
              })()}

            {/* Smart-positioned hover readout card: flips left/right of crosshair */}
            {hover !== null && labels[hover] && (() => {
              const flipLeft = xAt(hover) > 55;
              const meta = bucketMeta?.[hover];
              const totalNR = meta ? meta.newVisitors + meta.returningVisitors : 0;
              const newPct = totalNR > 0 ? Math.round((meta!.newVisitors / totalNR) * 100) : 0;
              return (
                <div
                  className="pointer-events-none absolute z-20 w-[256px] rounded-2xl border px-4 py-3.5 text-[12px] shadow-2xl backdrop-blur-md"
                  style={{
                    ...(flipLeft
                      ? { right: `${Math.min(72, Math.max(1.5, 100 - xAt(hover) + 2.5))}%` }
                      : { left: `${Math.min(72, Math.max(1.5, xAt(hover) + 2.5))}%` }),
                    top: "4%",
                    borderColor: "var(--k-border-strong)",
                    background: "color-mix(in srgb, var(--k-card) 96%, transparent)",
                    color: "var(--k-ink)",
                    boxShadow:
                      "0 14px 36px -8px rgba(0,0,0,0.55), 0 0 0 1px color-mix(in srgb, var(--k-ink) 4%, transparent)",
                  }}
                >
                  <div className="mb-2.5 text-[12.5px] font-semibold text-ink">
                    {labels[hover]}
                  </div>
                  <div className="space-y-1.5">
                    {visible.map((m) => {
                      const delta = deltas?.[m.key]?.[hover];
                      return (
                        <div key={m.key} className="flex items-center gap-2 py-0.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ background: m.color }}
                          />
                          <span className="min-w-0 flex-1 truncate text-stone-400">
                            {m.label}
                          </span>
                          <span className="text-[12.5px] font-semibold tabular-nums text-ink">
                            {m.format(m.values[hover] ?? 0)}
                          </span>
                          {delta !== undefined && (
                            <span
                              className={`w-12 shrink-0 text-right text-[10.5px] font-medium tabular-nums ${
                                delta >= 0 ? "text-up" : "text-down"
                              }`}
                            >
                              {delta >= 0 ? "+" : ""}
                              {delta.toFixed(1)}%
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* New vs Returning split bar */}
                  {meta && totalNR > 0 && (
                    <div className="mt-3">
                      <div className="flex h-1 w-full overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-rust"
                          style={{ width: `${newPct}%` }}
                        />
                        <div
                          className="h-full"
                          style={{
                            width: `${100 - newPct}%`,
                            background: "color-mix(in srgb, var(--k-rust) 36%, transparent)",
                          }}
                        />
                      </div>
                      <div className="mt-1.5 text-[11.5px] text-stone-400">
                        <strong className="font-semibold tabular-nums text-ink">
                          {meta.newVisitors.toLocaleString("en")}
                        </strong>{" "}
                        new,{" "}
                        <strong className="font-semibold tabular-nums text-ink">
                          {meta.returningVisitors.toLocaleString("en")}
                        </strong>{" "}
                        returning
                      </div>
                    </div>
                  )}

                  {details?.length ? (
                    <div className="mt-2.5 space-y-1.5 pt-2.5" style={{ borderTop: "1px solid var(--k-border)" }}>
                      {details.map((d) => (
                        <div
                          key={d.label}
                          className="flex items-center justify-between gap-3 text-[11.5px]"
                        >
                          <span className="text-stone-400">{d.label}</span>
                          <span className="font-semibold tabular-nums text-ink">
                            {d.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {meta?.topSource && (
                    <div className="mt-2.5 flex items-center gap-2 pt-2.5 text-[11.5px] text-stone-400" style={{ borderTop: "1px solid var(--k-border)" }}>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rust" />
                      <span className="truncate">
                        Top source:{" "}
                        <strong className="font-medium text-ink">
                          {meta.topSource}
                        </strong>
                        {meta.topVisitors ? ` (${meta.topVisitors.toLocaleString("en")})` : ""}
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* X-axis date ticks neatly aligned below the baseline */}
          <div className="relative mt-2 h-[16px] overflow-visible text-[10.5px] leading-none tabular-nums text-stone-400">
            {dateTicks(labels).map(({ label, at }, k, all) => {
              const isFirst = k === 0;
              const isLast = k === all.length - 1;
              return (
                <span
                  key={at}
                  className="pointer-events-none absolute top-0 whitespace-nowrap"
                  style={
                    isFirst
                      ? { left: 0 }
                      : isLast
                        ? { right: 0 }
                        : { left: `${at * 100}%`, transform: "translateX(-50%)" }
                  }
                >
                  {label}
                </span>
              );
            })}
          </div>
        </div>

        {lineMetric && (
          <div
            className="flex shrink-0 flex-col justify-between pb-6 pt-0.5 text-left text-[10.5px] tabular-nums text-stone-400"
            style={{ height }}
          >
            <span>{lineMetric.format(lineMax)}</span>
            <span>{lineMetric.format(Math.round(lineMax / 2))}</span>
            <span>{lineMetric.format(0)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Simple two-line visitors/revenue chart used on focused pages (Revenue). */
export function TrendChart({
  data,
  height = 280,
  formatRevenue = (n: number) => `$${(n / 100).toLocaleString("en")}`,
}: {
  data: { label: string; visitors: number; revenue: number }[];
  height?: number;
  formatRevenue?: (n: number) => string;
}) {
  const gradientId = `trend-${useId().replace(/:/g, "")}`;
  const [hover, setHover] = useState<number | null>(null);
  const V_COLOR = "var(--k-chart-visitors, #a7a1f2)";
  const R_COLOR = "var(--k-chart-revenue, #ff7a2e)";

  const geo = useMemo(() => {
    const maxV = Math.max(1, ...data.map((d) => d.visitors));
    const maxR = Math.max(1, ...data.map((d) => d.revenue));
    const step = 100 / Math.max(1, data.length - 1);
    const pts = data.map((d, i) => ({
      x: i * step,
      v: { x: i * step, y: 100 - 6 - (d.visitors / maxV) * 88 },
      r: { x: i * step, y: 100 - 6 - (d.revenue / maxR) * 88 },
    }));
    return {
      step,
      vPath: smoothPath(
        pts.map((p) => p.v),
        100,
      ),
      rPath: smoothPath(
        pts.map((p) => p.r),
        100,
      ),
    };
  }, [data]);

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setHover(Math.round(frac * Math.max(0, data.length - 1)));
  };

  if (!data.length) {
    return (
      <div
        className="flex items-center justify-center text-sm text-stone-400"
        style={{ height }}
      >
        No data in this period.
      </div>
    );
  }

  return (
    <div
      className="relative"
      style={{ height }}
      onMouseMove={onMove}
      onMouseLeave={() => setHover(null)}
    >
      <svg
        viewBox="0 0 100 100"
        width="100%"
        height={height}
        preserveAspectRatio="none"
        aria-hidden="true"
        className="block"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={V_COLOR} stopOpacity="0.42" />
            <stop offset="100%" stopColor={V_COLOR} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[25, 50, 75].map((y) => (
          <line
            key={y}
            x1="0"
            y1={y}
            x2="100"
            y2={y}
            stroke="var(--k-chart-grid, #2b2925)"
            strokeWidth="0.3"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path d={geo.vPath.area} fill={`url(#${gradientId})`} />
        <path
          d={geo.vPath.line}
          fill="none"
          stroke={V_COLOR}
          strokeWidth={1.8}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={geo.rPath.line}
          fill="none"
          stroke={R_COLOR}
          strokeWidth={1.8}
          strokeDasharray="1 2.4"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {hover !== null && data[hover] && (
        <div
          className="card pointer-events-none absolute top-2 z-10 min-w-[170px] px-3 py-2 text-xs"
          style={
            hover / Math.max(1, data.length - 1) > 0.7
              ? { right: 8 }
              : { left: 8 }
          }
        >
          <div className="mb-1 font-medium text-stone-500">
            {data[hover].label}
          </div>
          <div className="flex items-center justify-between gap-4 py-0.5">
            <span className="flex items-center gap-1.5 text-stone-500">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: V_COLOR }}
              />{" "}
              Visitors
            </span>
            <span className="font-semibold tabular-nums">
              {data[hover].visitors.toLocaleString("en")}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 py-0.5">
            <span className="flex items-center gap-1.5 text-stone-500">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: R_COLOR }}
              />{" "}
              Revenue
            </span>
            <span className="font-semibold tabular-nums">
              {formatRevenue(data[hover].revenue)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/** Horizontal share bar used inside panels (pages, sources, countries). */
export function ShareBar({
  value,
  max,
  color = "var(--k-chart-visitors, #a7a1f2)",
  className = "",
}: {
  value: number;
  max: number;
  color?: string;
  className?: string;
}) {
  const pct = Math.min(100, (value / Math.max(1, max)) * 100);
  return (
    <div
      className={`h-1.5 overflow-hidden rounded-full bg-stone-100 ${className}`}
    >
      <div
        className="h-full rounded-full transition-all"
        style={{ width: `${pct}%`, background: color }}
      />
    </div>
  );
}
