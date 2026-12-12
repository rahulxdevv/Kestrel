import { useMemo, useState } from "react";
import { qs } from "../lib/api";
import { useDash } from "../lib/context";
import { fmtNumber } from "../lib/format";
import { useApi } from "../lib/useApi";
import { SiteFrame } from "./SiteFrame";
import { Sparkline } from "./charts";

interface RetentionData {
  days: string[];
  cohorts: { day: string; size: number; cells: number[] }[];
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Warm orange heatmap shade fitted to the table's max return rate. */
function heatStyle(v: number, isDayZero: boolean, maxNonZero: number): React.CSSProperties {
  if (isDayZero) {
    return {
      background: "var(--k-well)",
      color: "var(--k-ink)",
    };
  }
  if (v <= 0) {
    return {
      background: "transparent",
      color: "var(--k-faint)",
    };
  }
  const intensity = Math.min(1, Math.max(0.14, v / Math.max(0.05, maxNonZero)));
  return {
    background: `color-mix(in srgb, var(--k-rust) ${Math.round(intensity * 78)}%, var(--k-card))`,
    color: intensity > 0.5 ? "#fffefe" : "var(--k-ink)",
  };
}

export function Retention({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame siteId={siteId} active="retention" demoMode={demoMode}>
      <RetentionBody demoMode={demoMode} />
    </SiteFrame>
  );
}

function RetentionBody({ demoMode }: { demoMode: boolean }) {
  const { site, apiBase, q, reloadKey } = useDash();
  const [days, setDays] = useState(7);
  const [mode, setMode] = useState<"percent" | "visitors">("percent");

  const { data, loading } = useApi<RetentionData>(
    `${apiBase}/retention?${qs(q, { days })}`,
    reloadKey,
  );

  const cohorts = data?.cohorts ?? [];
  const totalNew = cohorts.reduce((a, b) => a + b.size, 0);

  // Size-weighted average return rate for each offset day.
  const { avgCells, maxNonZero } = useMemo(() => {
    const colCount = Math.max(days, ...cohorts.map((c) => c.cells.length));
    const avgs: number[] = [];
    for (let col = 0; col < colCount; col++) {
      let weighted = 0;
      let weight = 0;
      for (const c of cohorts) {
        const val = c.cells[col];
        if (val === undefined) continue;
        weighted += val * c.size;
        weight += c.size;
      }
      avgs.push(weight > 0 ? weighted / weight : 0);
    }
    let mx = 0.05;
    for (const c of cohorts) {
      for (let i = 1; i < c.cells.length; i++) {
        if (c.cells[i] > mx) mx = c.cells[i];
      }
    }
    return { avgCells: avgs, maxNonZero: mx };
  }, [cohorts, days]);

  const d1 = avgCells[1] ?? 0;
  const d3 = avgCells[3] ?? 0;
  const dLast = avgCells[Math.max(1, Math.min(6, avgCells.length - 1))] ?? 0;
  const dLastLabel = `Day ${Math.max(1, Math.min(6, avgCells.length - 1))}`;
  const returnedFor = (rate: number) => fmtNumber(Math.round(totalNew * rate));

  const curveValues = avgCells.slice(1, Math.max(2, days)).map((v) => Math.round(v * 100));

  return (
    <div className="space-y-5">
      {/* Intro + Daily window switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13.5px] text-stone-500">
          How many visitors come back in the days after their first visit, in{" "}
          {site.timezone}.
        </p>
        <div className="inline-flex rounded-full bg-stone-100 p-0.5 text-[12px]">
          {[7, 14].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-full px-3 py-1 font-medium transition ${
                days === d
                  ? "bg-[var(--k-card-hover)] text-ink"
                  : "text-stone-400 hover:text-ink"
              }`}
            >
              {d} days
            </button>
          ))}
        </div>
      </div>

      {/* Summary + Average Return Curve (Overview-style clean card) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card flex flex-col justify-between p-5">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <div className="text-[12px] text-stone-500">Day 1</div>
              <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-ink">
                {pct(d1)}
              </div>
              <div className="mt-1 text-[11px] text-stone-400">
                {returnedFor(d1)} came back
              </div>
            </div>
            <div>
              <div className="text-[12px] text-stone-500">Day 3</div>
              <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-ink">
                {pct(d3)}
              </div>
              <div className="mt-1 text-[11px] text-stone-400">
                {returnedFor(d3)} came back
              </div>
            </div>
            <div>
              <div className="text-[12px] text-stone-500">{dLastLabel}</div>
              <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-ink">
                {pct(dLast)}
              </div>
              <div className="mt-1 text-[11px] text-stone-400">
                {returnedFor(dLast)} came back
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-stone-400">
            <span>
              Cohorts{" "}
              <strong className="font-semibold tabular-nums text-ink">
                {cohorts.length}
              </strong>
            </span>
            <span>
              New visitors{" "}
              <strong className="font-semibold tabular-nums text-ink">
                {fmtNumber(totalNew)}
              </strong>
            </span>
            <span>Size-weighted averages</span>
          </div>
        </section>

        <section className="card flex flex-col justify-between p-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[13.5px] font-semibold text-ink">
              Average return rate
            </h2>
            <span className="text-[11.5px] text-stone-400">
              Days 1–{Math.max(1, days - 1)}
            </span>
          </div>
          {curveValues.length > 1 ? (
            <Sparkline
              values={curveValues}
              color="var(--k-rust)"
              height={96}
              width={400}
            />
          ) : (
            <div className="flex h-24 items-center justify-center text-sm text-stone-400">
              Not enough cohort history yet.
            </div>
          )}
        </section>
      </div>

      {/* Cohorts Heatmap Card */}
      <section className="card overflow-hidden p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold tracking-tight text-ink">
              Cohorts
            </h2>
            <p className="mt-0.5 text-[12.5px] text-stone-500">
              Visitors grouped by the day of their first visit.{" "}
              {demoMode ? "Sample data." : "Each cell shows who came back."}
            </p>
          </div>
          <div className="inline-flex rounded-full bg-stone-100 p-0.5 text-[11.5px]">
            {(["percent", "visitors"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-full px-3 py-1 font-medium capitalize transition ${
                  mode === m
                    ? "bg-[var(--k-card-hover)] text-ink"
                    : "text-stone-400 hover:text-ink"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading && !data && (
            <div className="h-56 animate-pulse rounded-xl bg-stone-100/80" />
          )}
          {!!data && !cohorts.length && (
            <p className="py-12 text-center text-sm text-stone-400">
              No new visitors in this window.
            </p>
          )}
          {!!cohorts.length && (
            <table className="w-full min-w-[640px] border-separate border-spacing-1 text-[12.5px]">
              <thead>
                <tr className="text-left text-[11px] font-medium text-stone-400">
                  <th className="pb-1.5 pr-3">Cohort</th>
                  <th className="pb-1.5 pr-3 text-right">Visitors</th>
                  {avgCells.slice(0, days).map((_, i) => (
                    <th key={i} className="pb-1.5 text-center">
                      {i === 0 ? "Day 0" : i}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/* Average Row */}
                <tr>
                  <td className="pr-3 font-semibold text-ink">Average</td>
                  <td className="pr-3 text-right font-semibold tabular-nums text-ink">
                    {fmtNumber(totalNew)}
                  </td>
                  {avgCells.slice(0, days).map((v, i) => (
                    <td key={i} className="p-0">
                      <div
                        className="flex h-8 min-w-[52px] items-center justify-center rounded-md text-[11.5px] font-semibold tabular-nums"
                        style={heatStyle(i === 0 ? 1 : v, i === 0, maxNonZero)}
                      >
                        {mode === "percent"
                          ? i === 0
                            ? "100%"
                            : pct(v)
                          : fmtNumber(Math.round(totalNew * (i === 0 ? 1 : v)))}
                      </div>
                    </td>
                  ))}
                </tr>

                {/* Per-cohort rows */}
                {cohorts.map((c) => (
                  <tr key={c.day}>
                    <td className="whitespace-nowrap pr-3 font-medium text-ink">
                      {c.day}
                    </td>
                    <td className="pr-3 text-right tabular-nums text-stone-400">
                      {fmtNumber(c.size)}
                    </td>
                    {c.cells.slice(0, days).map((v, i) => (
                      <td key={i} className="p-0">
                        <div
                          className="flex h-8 min-w-[52px] items-center justify-center rounded-md text-[11.5px] font-medium tabular-nums"
                          style={heatStyle(v, i === 0, maxNonZero)}
                        >
                          {mode === "percent"
                            ? i === 0
                              ? "100%"
                              : v > 0
                                ? pct(v)
                                : "–"
                            : fmtNumber(Math.round(c.size * (i === 0 ? 1 : v)))}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Scale legend */}
        {cohorts.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3 text-[11.5px] text-stone-400">
            <span className="flex items-center gap-1.5">
              <span>Fewer</span>
              {[0.15, 0.35, 0.55, 0.75, 0.95].map((alpha) => (
                <span
                  key={alpha}
                  className="h-3 w-4 rounded-[3px]"
                  style={{
                    background: `color-mix(in srgb, var(--k-rust) ${Math.round(alpha * 78)}%, var(--k-card))`,
                  }}
                />
              ))}
              <span>more came back</span>
            </span>
            <span className="opacity-70">Shades are fitted to this table.</span>
          </div>
        )}
      </section>
    </div>
  );
}
