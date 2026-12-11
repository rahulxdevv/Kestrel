import { geoPoint } from "../../shared/geo";
import {
  qs,
  type BreakdownRow,
  type LiveData,
  type LivePoint,
} from "../lib/api";
import { useDash } from "../lib/context";
import { countryName, fmtNumber, fmtPct } from "../lib/format";
import { useApi } from "../lib/useApi";
import { Flag } from "./Icons";
import { WorldMap } from "./WorldMap";

/**
 * The globe for the selected period, not just the last 30 minutes: countries come from the
 * same breakdown query the country table uses, so the map and the list always agree.
 */
export function GeoPanel() {
  const { apiBase, q, reloadKey, overview } = useDash();
  const { data } = useApi<BreakdownRow[]>(
    `${apiBase}/breakdown?${qs(q, { dim: "country" })}`,
    reloadKey,
  );
  // Latest arrivals come from the live window; they may be empty in a
  // filtered or historical period, so the list simply hides then.
  const { data: live } = useApi<LiveData>(
    `${apiBase}/realtime?${qs(q)}`,
    reloadKey,
  );
  const rows = (data ?? [])
    .filter((r) => r.label && r.visitors > 0)
    .sort((a, b) => b.visitors - a.visitors);
  const total =
    rows.reduce((n, r) => n + r.visitors, 0) || overview?.current.visitors || 0;

  const points: LivePoint[] = rows.flatMap((row) => {
    const point = geoPoint(row.label);
    if (!point) return [];
    return [
      {
        ...point,
        country: String(row.label),
        city: null as string | null,
        visitors: row.visitors,
      },
    ];
  });

  const liveArrivals = (live?.activity ?? [])
    .filter((e) => e.type === "pageview" && e.country)
    .slice(-3)
    .reverse();

  const ago = (ts: number) => {
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return `${s}s`;
    const m = Math.round(s / 60);
    if (m < 60) return `${m}m`;
    return `${Math.round(m / 60)}h`;
  };

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div>
          <h2 className="text-[15px] font-semibold">Where visitors are</h2>
          <p className="mt-0.5 text-[12px] text-stone-500">
            {rows.length} {rows.length === 1 ? "country" : "countries"} · click
            Country in the tables below to filter
          </p>
        </div>
        <div className="text-right">
          <div className="text-[26px] font-semibold leading-none tabular-nums">
            {fmtNumber(total)}
          </div>
          <div className="mt-0.5 text-[11.5px] text-stone-500">
            {total === 1 ? "visitor" : "visitors"} on the site
          </div>
        </div>
      </div>

      <div className="grid gap-4 p-4 lg:grid-cols-[1fr_300px]">
        <div className="overflow-hidden rounded-xl bg-transparent">
          {points.length ? (
            <WorldMap points={points} mode="globe" height={320} spin={false} />
          ) : (
            <div className="flex h-[320px] items-center justify-center text-sm text-stone-400">
              No geographic data in this period.
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            By country
          </div>
          <div className="mt-1.5 space-y-0.5">
            {rows.slice(0, 6).map((row, i) => {
              const share = total ? row.visitors / total : 0;
              return (
                <div
                  key={row.label ?? i}
                  className="relative flex h-7 items-center gap-2 overflow-hidden rounded-lg px-2 text-[12.5px]"
                >
                  <div
                    className="absolute inset-y-0 left-0 rounded-lg bg-revenueSoft opacity-60"
                    style={{ width: `${Math.max(6, share * 100)}%` }}
                  />
                  <Flag cc={row.label} size={14} />
                  <span className="relative min-w-0 flex-1 truncate">
                    {countryName(row.label)}
                  </span>
                  <span className="relative tabular-nums text-stone-600">
                    {fmtNumber(row.visitors)}
                  </span>
                  <span className="relative w-10 text-right tabular-nums text-stone-400">
                    {fmtPct(share, 0)}
                  </span>
                </div>
              );
            })}
            {!rows.length && (
              <p className="py-3 text-xs text-stone-400">Nothing yet.</p>
            )}
          </div>

          {liveArrivals.length > 0 && (
            <>
              <div className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                Latest arrivals
              </div>
              <div className="mt-1.5 space-y-0.5">
                {liveArrivals.map((p, i) => (
                  <div key={i} className="flex items-center gap-2 px-2 py-1">
                    <Flag cc={p.country} size={14} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium">
                        {p.city || countryName(p.country)}
                      </span>
                      <span className="block truncate text-[11px] text-stone-400">
                        {p.path || p.source || "—"}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10.5px] tabular-nums text-stone-400">
                      {ago(p.ts)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
