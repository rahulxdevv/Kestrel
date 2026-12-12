import { useMemo, useState } from "react";
import { Icon } from "../components/NavIcons";
import { qs } from "../lib/api";
import { useDash } from "../lib/context";
import { fmtAgo, fmtNumber, fmtPct } from "../lib/format";
import { useApi } from "../lib/useApi";
import { Badge, Panel } from "./primitives";
import { SiteFrame } from "./SiteFrame";
import { ShareBar } from "./charts";

interface ErrorGroup {
  name: string;
  message: string | null;
  count: number;
  visitors: number;
  first: number;
  last: number;
  browser: string | null;
  path: string | null;
}

interface ErrorsReport {
  total: number;
  rate: number;
  unresolved: number;
  groups: ErrorGroup[];
  series: { bucket: string; errors: number }[];
}

export function Errors({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame siteId={siteId} active="errors" demoMode={demoMode}>
      <ErrorsBody demoMode={demoMode} />
    </SiteFrame>
  );
}

function ErrorsBody({ demoMode }: { demoMode: boolean }) {
  const { apiBase, q, reloadKey, site } = useDash();
  const [search, setSearch] = useState("");
  const { data, loading } = useApi<ErrorsReport>(
    `${apiBase}/errors?${qs(q)}`,
    reloadKey,
  );

  const groups = data?.groups ?? [];
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return groups;
    return groups.filter((g) =>
      [g.name, g.message, g.path, g.browser]
        .filter(Boolean)
        .some((s) => String(s).toLowerCase().includes(term)),
    );
  }, [groups, search]);

  const maxCount = Math.max(1, ...groups.map((g) => g.count));
  const series = data?.series ?? [];
  const maxBar = Math.max(1, ...series.map((s) => s.errors));
  const peak = series.reduce(
    (best, s) => (s.errors > best.errors ? s : best),
    series[0] ?? { bucket: "", errors: 0 },
  );
  const now = Date.now();
  const errorFree = data ? Math.max(0, 1 - data.rate) : 1;

  return (
    <div className="space-y-5">
      {loading && !data && <div className="card h-48 animate-pulse" />}

      {!!data && !groups.length && (
        <Panel>
          <p className="py-10 text-center text-sm text-stone-400">
            No errors in this period{demoMode ? "" : ` on ${site.domain}`}.
            that is good news.
          </p>
        </Panel>
      )}

      {!!data && !!groups.length && (
        <>
          {/* 1. Overview-style KPI + Bar Timeline Card */}
          <section className="card p-5 sm:p-6">
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
              <div>
                <div className="text-[12px] text-stone-500">Occurrences</div>
                <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-ink">
                  {fmtNumber(data.total)}
                </div>
              </div>
              <div>
                <div className="text-[12px] text-stone-500">
                  Distinct issues
                </div>
                <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-ink">
                  {fmtNumber(groups.length)}
                </div>
              </div>
              <div>
                <div className="text-[12px] text-stone-500">
                  Error-free rate
                </div>
                <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-ink">
                  {fmtPct(errorFree, 1)}
                </div>
              </div>
            </div>

            <div className="mt-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="flex items-center gap-1.5 text-stone-400">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: "var(--k-down)" }}
                  />
                  <span>Errors</span>
                  <span className="font-semibold tabular-nums text-ink">
                    {fmtNumber(data.total)}
                  </span>
                </span>
                {peak && peak.errors > 0 && (
                  <span className="text-stone-400">
                    Busiest bucket{" "}
                    <strong className="font-semibold text-ink">
                      {peak.bucket}
                    </strong>{" "}
                    · {fmtNumber(peak.errors)} errors
                  </span>
                )}
              </div>

              <div className="flex h-36 items-end gap-1.5">
                {series.map((s, i) => (
                  <div
                    key={i}
                    className="group relative flex h-full flex-1 items-end"
                  >
                    <div
                      className="w-full rounded-t-[4px] transition group-hover:opacity-100"
                      style={{
                        height: `${Math.max(s.errors > 0 ? 4 : 1, (s.errors / maxBar) * 100)}%`,
                        background: "var(--k-down)",
                        opacity: 0.78,
                      }}
                    />
                    <div className="kl-tooltip pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-md border px-2 py-1 text-[10.5px] shadow-lg group-hover:block">
                      {s.bucket} · {fmtNumber(s.errors)} errors
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 2. Error Groups Table */}
          <section className="card overflow-hidden p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold tracking-tight text-ink">
                  Error groups
                </h2>
                <p className="mt-0.5 text-[12.5px] text-stone-500">
                  The same error from many visitors is grouped together.
                </p>
              </div>
              <div className="relative flex items-center">
                <Icon
                  name="search"
                  size={14}
                  className="pointer-events-none absolute left-3 text-stone-400"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search errors"
                  className="h-8 w-52 rounded-full border border-stone-200 bg-stone-50 pl-8 pr-3 text-[12.5px] text-ink outline-none transition placeholder:text-stone-400 focus:border-stone-300"
                />
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[680px] text-[13px]">
                <thead>
                  <tr className="text-left text-[11.5px] text-stone-400">
                    <th className="pb-2.5 pr-4 font-medium">Error</th>
                    <th className="w-28 pb-2.5 pr-4 font-medium">Share</th>
                    <th className="pb-2.5 pr-4 text-right font-medium">
                      Occurrences
                    </th>
                    <th className="pb-2.5 pr-4 text-right font-medium">
                      Visitors
                    </th>
                    <th className="pb-2.5 pr-4 text-right font-medium">
                      Last seen
                    </th>
                    <th className="pb-2.5 text-right font-medium">Browser</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((g, i) => (
                    <tr
                      key={i}
                      className="transition hover:bg-stone-100/60"
                    >
                      <td className="max-w-[360px] py-3 pr-4 align-middle">
                        <div className="flex items-center gap-2">
                          <Badge
                            tone={
                              g.count > 50
                                ? "bad"
                                : g.count > 10
                                  ? "warn"
                                  : "neutral"
                            }
                          >
                            {g.name}
                          </Badge>
                          {g.message && (
                            <span
                              className="truncate text-[12.5px] font-medium text-ink"
                              title={g.message}
                            >
                              {g.message}
                            </span>
                          )}
                        </div>
                        {g.path && (
                          <div className="mt-0.5 truncate font-mono text-[11px] text-stone-400">
                            {g.path}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4 align-middle">
                        <ShareBar
                          value={g.count}
                          max={maxCount}
                          color="var(--k-down)"
                          className="w-24"
                        />
                      </td>
                      <td className="py-3 pr-4 text-right align-middle font-semibold tabular-nums text-ink">
                        {fmtNumber(g.count)}
                      </td>
                      <td className="py-3 pr-4 text-right align-middle tabular-nums text-stone-400">
                        {fmtNumber(g.visitors)}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-right align-middle text-[12px] tabular-nums text-stone-400">
                        {now - g.last < 86_400_000
                          ? `${fmtAgo(now - g.last)} ago`
                          : new Date(g.last).toLocaleDateString("en")}
                      </td>
                      <td className="whitespace-nowrap py-3 text-right align-middle text-[12px] text-stone-400">
                        {g.browser ?? "–"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
