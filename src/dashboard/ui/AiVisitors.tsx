import { useId, useMemo, useState, type MouseEvent } from "react";
import { SourceIcon } from "../components/Icons";
import { qs, type AiData, type BreakdownRow } from "../lib/api";
import { useDash } from "../lib/context";
import { bucketLabel, fmtNumber, fmtPct } from "../lib/format";
import { useApi } from "../lib/useApi";
import { SiteFrame } from "./SiteFrame";

const AI_NAMES = new Set([
  "ChatGPT",
  "Claude",
  "Perplexity",
  "Gemini",
  "Copilot",
  "DeepSeek",
  "Grok",
  "Kagi Assistant",
]);

export function AiVisitors({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame siteId={siteId} active="ai" demoMode={demoMode}>
      <AiBody />
    </SiteFrame>
  );
}

function AiBody() {
  const { overview, apiBase, q, reloadKey, money, addFilter, readOnly } =
    useDash();
  const { data } = useApi<AiData>(`${apiBase}/ai?${qs(q)}`, reloadKey);
  const { data: sourcesData } = useApi<BreakdownRow[]>(
    `${apiBase}/breakdown?${qs(q, { dim: "source" })}`,
    reloadKey,
  );
  const { data: landingData } = useApi<BreakdownRow[]>(
    `${apiBase}/breakdown?${qs(q, { dim: "entry_page" })}`,
    reloadKey,
  );

  const totalVisitors = overview?.current.visitors ?? 0;
  const aiTotal = data?.total ?? 0;
  const series = data?.series ?? [];
  const granularity = overview?.range.granularity ?? "day";

  // Match AI assistant rows from source breakdown so we get real revenue & conversion.
  const sourceMap = useMemo(() => {
    const map = new Map<string, BreakdownRow>();
    for (const r of sourcesData ?? []) {
      if (r.label) map.set(r.label, r);
    }
    return map;
  }, [sourcesData]);

  const assistants = useMemo(() => {
    const list = (data?.sources ?? []).map((s) => {
      const match = s.label ? sourceMap.get(s.label) : undefined;
      return {
        label: s.label ?? "Unknown AI",
        visitors: s.visitors,
        revenue: match?.revenue ?? 0,
        customers: match?.customers ?? 0,
      };
    });
    // Fallback to AI-tagged sources if /ai returned empty sources.
    if (!list.length && sourcesData) {
      for (const r of sourcesData) {
        if (r.label && AI_NAMES.has(r.label)) {
          list.push({
            label: r.label,
            visitors: r.visitors,
            revenue: r.revenue,
            customers: r.customers,
          });
        }
      }
    }
    return list.sort((a, b) => b.visitors - a.visitors);
  }, [data?.sources, sourceMap, sourcesData]);

  const aiRevenue = assistants.reduce((sum, a) => sum + a.revenue, 0);
  const aiCustomers = assistants.reduce((sum, a) => sum + a.customers, 0);
  const aiConvRate = aiTotal > 0 ? aiCustomers / aiTotal : 0;
  const maxAssistant = Math.max(1, ...assistants.map((a) => a.visitors));

  const topPages = useMemo(
    () =>
      [...(landingData ?? [])]
        .sort((a, b) => b.visitors - a.visitors)
        .slice(0, 6),
    [landingData],
  );
  const maxPage = Math.max(1, ...topPages.map((p) => p.visitors));
  const topAssistantLabel = assistants[0]?.label ?? "ChatGPT";

  return (
    <div className="space-y-4">
      {/* 1. Unified 4-column KPI strip */}
      <section className="card grid grid-cols-2 gap-x-6 gap-y-5 p-5 sm:p-6 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-stone-500">
            <span className="h-2 w-2 rounded-full bg-rust" />
            <span>Visitors from AI</span>
          </div>
          <div className="mt-1 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-ink">
            {fmtNumber(aiTotal)}
          </div>
          <div className="mt-1 text-[11.5px] text-stone-400">
            Referred by an assistant
          </div>
        </div>
        <div>
          <div className="text-[12px] font-medium text-stone-500">
            Share of traffic
          </div>
          <div className="mt-1 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-ink">
            {totalVisitors ? fmtPct(aiTotal / totalVisitors, 1) : "–"}
          </div>
          <div className="mt-1 text-[11.5px] text-stone-400">
            Of all {fmtNumber(totalVisitors)} visitors
          </div>
        </div>
        <div>
          <div className="text-[12px] font-medium text-stone-500">
            Revenue from AI
          </div>
          <div className="mt-1 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-ink">
            {money(aiRevenue, true)}
          </div>
          <div className="mt-1 text-[11.5px] text-stone-400">
            First visit came from AI
          </div>
        </div>
        <div>
          <div className="text-[12px] font-medium text-stone-500">
            Conversion rate
          </div>
          <div className="mt-1 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-ink">
            {aiTotal ? fmtPct(aiConvRate, 1) : "–"}
          </div>
          <div className="mt-1 text-[11.5px] text-stone-400">
            AI visitors who paid
          </div>
        </div>
      </section>

      {/* 2. Smooth Area Trend Chart */}
      <section className="card p-5">
        <AiAreaChart
          series={series}
          total={aiTotal}
          granularity={granularity}
        />
      </section>

      {/* 3. Assistants Table */}
      <section className="card p-5">
        <div className="mb-3">
          <h2 className="text-[16px] font-semibold tracking-tight text-ink">
            Assistants
          </h2>
          <p className="mt-0.5 text-[12.5px] text-stone-500">
            Which AI assistants send you people.
            {!readOnly
              ? " Select one to filter the dashboard to its visitors."
              : ""}
          </p>
        </div>

        {!assistants.length ? (
          <p className="py-10 text-center text-sm text-stone-400">
            No AI assistant referrals in this period.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-[13px]">
              <thead>
                <tr className="text-left text-[11.5px] text-stone-400">
                  <th className="pb-2.5 pr-4 font-medium">Assistant</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Visitors</th>
                  <th className="w-36 pb-2.5 pr-4 font-medium" aria-label="Share bar" />
                  <th className="pb-2.5 pr-4 text-right font-medium">Share</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Revenue</th>
                  <th className="pb-2.5 text-right font-medium">Conversion</th>
                </tr>
              </thead>
              <tbody>
                {assistants.map((a) => {
                  const share = aiTotal > 0 ? a.visitors / aiTotal : 0;
                  const conv = a.visitors > 0 ? a.customers / a.visitors : 0;
                  return (
                    <tr
                      key={a.label}
                      onClick={() => !readOnly && addFilter("source", a.label)}
                      className={`transition ${
                        !readOnly
                          ? "cursor-pointer hover:bg-stone-100/60"
                          : ""
                      }`}
                    >
                      <td className="py-2.5 pr-4 align-middle">
                        <span className="inline-flex items-center gap-2.5 font-medium text-ink">
                          <SourceIcon source={a.label} size={17} />
                          <span>{a.label}</span>
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-right align-middle font-semibold tabular-nums text-ink">
                        {fmtNumber(a.visitors)}
                      </td>
                      <td className="py-2.5 pr-4 align-middle">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                          <div
                            className="h-full rounded-full bg-rust"
                            style={{
                              width: `${Math.max(4, (a.visitors / maxAssistant) * 100)}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 text-right align-middle tabular-nums text-stone-400">
                        {fmtPct(share, share >= 0.1 ? 0 : 1)}
                      </td>
                      <td className="py-2.5 pr-4 text-right align-middle font-medium tabular-nums text-ink">
                        {a.revenue > 0 ? money(a.revenue, true) : "–"}
                      </td>
                      <td className="py-2.5 text-right align-middle tabular-nums text-stone-400">
                        {a.customers > 0 ? fmtPct(conv, 1) : "–"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 4. Landing pages + Act on this report */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <div className="mb-3">
            <h2 className="text-[15.5px] font-semibold tracking-tight text-ink">
              Top landing pages
            </h2>
            <p className="mt-0.5 text-[12px] text-stone-500">
              Pages visitors land on first, paired with your leading assistant.
            </p>
          </div>
          <div className="mb-2 flex items-center justify-between px-2 text-[11px] text-stone-400">
            <span>Page</span>
            <div className="flex items-center gap-8">
              <span>Top assistant</span>
              <span className="w-14 text-right">Visitors</span>
            </div>
          </div>
          <div className="space-y-1.5">
            {topPages.map((p) => (
              <div
                key={p.label ?? "/"}
                className="relative flex h-9 items-center overflow-hidden rounded-lg px-2.5 text-[13px]"
              >
                <div
                  className="absolute inset-y-0 left-0 rounded-lg"
                  style={{
                    width: `${Math.max(8, (p.visitors / maxPage) * 100)}%`,
                    background:
                      "color-mix(in srgb, var(--k-rust) 18%, transparent)",
                  }}
                />
                <span className="relative min-w-0 flex-1 truncate font-medium text-ink">
                  {p.label ?? "/"}
                </span>
                <span className="relative ml-3 inline-flex items-center gap-1.5 text-[12px] text-stone-400">
                  <SourceIcon source={topAssistantLabel} size={13} />
                  <span className="hidden sm:inline">{topAssistantLabel}</span>
                </span>
                <span className="relative ml-8 w-14 text-right font-semibold tabular-nums text-ink">
                  {fmtNumber(p.visitors)}
                </span>
              </div>
            ))}
            {!topPages.length && (
              <p className="py-6 text-center text-sm text-stone-400">
                No landing page data yet.
              </p>
            )}
          </div>
        </section>

        <section className="card flex flex-col gap-4 p-5">
          <h2 className="text-[15.5px] font-semibold tracking-tight text-ink">
            Act on this report
          </h2>
          <div className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-stone-100 text-[11px] font-semibold text-stone-400">
              1
            </span>
            <div>
              <div className="text-[13px] font-semibold text-ink">
                Keep cited pages up to date
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-400">
                Top landing pages are what assistants link to. Outdated pricing
                or install steps get repeated in their answers.
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-stone-100 text-[11px] font-semibold text-stone-400">
              2
            </span>
            <div>
              <div className="text-[13px] font-semibold text-ink">
                Only proven referral clicks count
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-400">
                Every visit here arrived via a real assistant referrer header.
                Unclicked mentions are never guessed or inflated.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function AiAreaChart({
  series,
  total,
  granularity,
}: {
  series: { bucket: string; visitors: number }[];
  total: number;
  granularity: "hour" | "day" | "week" | "month";
}) {
  const gradientId = `ai-${useId().replace(/:/g, "")}`;
  const [hover, setHover] = useState<number | null>(null);
  const height = 240;

  const labels = useMemo(
    () => series.map((s) => bucketLabel(s.bucket, granularity, true)),
    [series, granularity],
  );
  const maxV = Math.max(1, ...series.map((s) => s.visitors));
  const yTop = 6;
  const yBase = 98;
  const step = 100 / Math.max(1, series.length - 1);

  const geo = useMemo(() => {
    if (!series.length) return { solid: "", tail: "", area: "" };
    const pts = series.map((s, i) => ({
      x: i * step,
      y: yBase - (s.visitors / maxV) * (yBase - yTop),
    }));
    const build = (list: { x: number; y: number }[]) => {
      if (!list.length) return "";
      let d = `M ${list[0].x.toFixed(2)} ${list[0].y.toFixed(2)}`;
      for (let i = 0; i < list.length - 1; i++) {
        const p0 = list[i - 1] ?? list[i];
        const p1 = list[i];
        const p2 = list[i + 1];
        const p3 = list[i + 2] ?? p2;
        const c1x = p1.x + (p2.x - p0.x) / 6;
        const c1y = p1.y + (p2.y - p0.y) / 6;
        const c2x = p2.x - (p3.x - p1.x) / 6;
        const c2y = p2.y - (p3.y - p1.y) / 6;
        d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
      }
      return d;
    };
    const full = build(pts);
    const area = `${full} L ${pts[pts.length - 1].x} ${yBase} L ${pts[0].x} ${yBase} Z`;
    let solid = full;
    let tail = "";
    if (pts.length > 2) {
      solid = build(pts.slice(0, -1));
      const a = pts[pts.length - 2];
      const b = pts[pts.length - 1];
      tail = `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} L ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
    }
    return { solid, tail, area };
  }, [series, step, maxV]);

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setHover(Math.round(frac * Math.max(0, series.length - 1)));
  };

  if (!series.length) {
    return (
      <div className="flex h-[200px] items-center justify-center text-sm text-stone-400">
        No AI visitor history in this period.
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[14.5px] font-semibold text-ink">
          Visitors from AI assistants
        </h2>
        <span className="flex items-center gap-1.5 text-[12px] text-stone-400">
          <span className="h-0.5 w-3.5 rounded bg-rust" />
          <span>Visitors from AI</span>
          <span className="font-semibold tabular-nums text-ink">
            {fmtNumber(total)}
          </span>
        </span>
      </div>

      <div className="flex items-stretch gap-2.5">
        <div
          className="flex shrink-0 flex-col justify-between pb-6 pt-0.5 text-right text-[10.5px] tabular-nums text-stone-400"
          style={{ height }}
        >
          <span>{fmtNumber(maxV)}</span>
          <span>{fmtNumber(Math.round(maxV / 2))}</span>
          <span>0</span>
        </div>

        <div className="min-w-0 flex-1">
          <div
            className="relative"
            style={{ height: height - 24 }}
            onMouseMove={onMove}
            onMouseLeave={() => setHover(null)}
          >
            <svg
              viewBox="0 0 100 100"
              width="100%"
              height={height - 24}
              preserveAspectRatio="none"
              className="block cursor-crosshair"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--k-rust)" stopOpacity="0.44" />
                  <stop offset="100%" stopColor="var(--k-rust)" stopOpacity="0.02" />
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
                  strokeWidth="0.7"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <path d={geo.area} fill={`url(#${gradientId})`} />
              <path
                d={geo.solid}
                fill="none"
                stroke="var(--k-rust)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              {geo.tail && (
                <path
                  d={geo.tail}
                  fill="none"
                  stroke="var(--k-rust)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray="3 3"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {hover !== null && (
                <line
                  x1={hover * step}
                  y1={yTop}
                  x2={hover * step}
                  y2={yBase}
                  stroke="var(--k-chart-crosshair, #6e6a64)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>

            {hover !== null && series[hover] && (
              <>
                <span
                  className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rust"
                  style={{
                    left: `${hover * step}%`,
                    top: `${yBase - (series[hover].visitors / maxV) * (yBase - yTop)}%`,
                    boxShadow:
                      "0 0 0 2.5px color-mix(in srgb, var(--k-card) 92%, transparent)",
                  }}
                />
                <div
                  className="pointer-events-none absolute top-2 z-20 w-[160px] rounded-xl border px-3 py-2 text-[12px] shadow-xl backdrop-blur-md"
                  style={{
                    left: `${Math.min(76, Math.max(2, hover * step + 2))}%`,
                    borderColor: "var(--k-border-strong)",
                    background:
                      "color-mix(in srgb, var(--k-card) 96%, transparent)",
                  }}
                >
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-stone-400">
                    {labels[hover]}
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-stone-400">Visitors</span>
                    <span className="font-semibold tabular-nums text-ink">
                      {fmtNumber(series[hover].visitors)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="relative mt-2 h-[16px] text-[10.5px] tabular-nums text-stone-400">
            <span className="absolute left-0">{labels[0]}</span>
            {labels.length > 4 && (
              <>
                <span className="absolute left-1/4 -translate-x-1/2">
                  {labels[Math.floor(labels.length * 0.25)]}
                </span>
                <span className="absolute left-1/2 -translate-x-1/2">
                  {labels[Math.floor(labels.length * 0.5)]}
                </span>
                <span className="absolute left-3/4 -translate-x-1/2">
                  {labels[Math.floor(labels.length * 0.75)]}
                </span>
              </>
            )}
            <span className="absolute right-0">{labels[labels.length - 1]}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
