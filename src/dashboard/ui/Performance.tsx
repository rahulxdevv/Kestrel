import { qs } from "../lib/api";
import { useDash } from "../lib/context";
import { fmtNumber } from "../lib/format";
import { useApi } from "../lib/useApi";
import { Badge, Panel } from "./primitives";
import { SiteFrame } from "./SiteFrame";
import { ShareBar } from "./charts";

interface PerfMetric {
  key: string;
  name: string;
  unit: string;
  p75: number;
  target: number;
  good: number;
  okay: number;
  bad: number;
  samples: number;
}

interface PerfReport {
  metrics: PerfMetric[];
  byPath: {
    path: string;
    lcp: number;
    inp: number;
    cls: number;
    score: "Good" | "Needs work";
  }[];
  slowest: { path: string; ms: number; share: number }[];
  sampled: number;
}

function vitalStatus(v: number, target: number): "good" | "warn" | "bad" {
  if (v <= target) return "good";
  if (v <= target * 1.5) return "warn";
  return "bad";
}

function fmtVital(key: string, v: number): string {
  if (key === "CLS") return v >= 1 ? v.toFixed(1) : v.toFixed(3);
  return v >= 1000 ? `${(v / 1000).toFixed(2)}s` : `${Math.round(v)}ms`;
}

export function Performance({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame siteId={siteId} active="performance" demoMode={demoMode}>
      <PerfBody demoMode={demoMode} />
    </SiteFrame>
  );
}

function PerfBody({ demoMode }: { demoMode: boolean }) {
  const { apiBase, q, reloadKey } = useDash();
  const { data, loading } = useApi<PerfReport>(
    `${apiBase}/performance?${qs(q)}`,
    reloadKey,
  );

  const metrics = data?.metrics ?? [];
  const goodShare = metrics.length
    ? Math.round(metrics.reduce((n, m) => n + m.good, 0) / metrics.length)
    : 0;
  const allGood =
    metrics.length > 0 &&
    metrics.every((m) => vitalStatus(m.p75, m.target) === "good");

  return (
    <div className="space-y-5">
      {loading && !data && <div className="card h-48 animate-pulse" />}

      {!!data && !metrics.some((m) => m.samples > 0) && (
        <Panel>
          <p className="py-10 text-center text-sm text-stone-400">
            No vitals measured yet. They arrive automatically once the Kestrel
            script runs on real pages.
          </p>
        </Panel>
      )}

      {!!data && metrics.some((m) => m.samples > 0) && (
        <>
          {/* 1. Core Web Vitals Overview Card */}
          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-ink">
                Core Web Vitals
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${
                  allGood ? "text-emerald-700" : "text-amber-700"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    allGood ? "bg-emerald-500" : "bg-amber-400"
                  }`}
                />
                {allGood
                  ? "Each vital good at p75"
                  : "Some vitals need attention"}
              </span>
            </div>

            <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
              <div>
                <div className="text-[12px] text-stone-500">
                  Average good share
                </div>
                <div className="mt-1 text-[34px] font-semibold leading-none tracking-tight tabular-nums text-ink">
                  {goodShare}%
                </div>
                <p className="mt-2.5 text-[12px] leading-relaxed text-stone-400">
                  Each vital is graded on its 75th percentile from{" "}
                  {fmtNumber(data.sampled)} samples
                  {demoMode ? " (sample data)" : ""}.
                </p>
              </div>

              <div className="flex flex-col justify-center space-y-3.5">
                {metrics.map((m) => (
                  <div
                    key={m.key}
                    className="grid grid-cols-[110px_1fr_44px] items-center gap-3 text-[12.5px]"
                  >
                    <span className="truncate font-medium text-stone-500">
                      {m.key} good
                    </span>
                    <div className="h-2 overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${m.good}%` }}
                      />
                    </div>
                    <span className="text-right font-semibold tabular-nums text-ink">
                      {m.good}%
                    </span>
                  </div>
                ))}
                <div className="grid grid-cols-[110px_1fr_44px] items-center gap-3 text-[12.5px]">
                  <span className="font-semibold text-ink">Overall</span>
                  <div className="h-2 overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-ink"
                      style={{ width: `${goodShare}%` }}
                    />
                  </div>
                  <span className="text-right font-semibold tabular-nums text-ink">
                    {goodShare}%
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Overview-style Vital KPI Cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {metrics.map((m) => {
              const status = vitalStatus(m.p75, m.target);
              return (
                <div key={m.key} className="card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-ink">
                      {m.key}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium ${
                        status === "good"
                          ? "text-emerald-700"
                          : status === "warn"
                            ? "text-amber-700"
                            : "text-red-600"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          status === "good"
                            ? "bg-emerald-500"
                            : status === "warn"
                              ? "bg-amber-400"
                              : "bg-red-500"
                        }`}
                      />
                      {status === "good"
                        ? "Good"
                        : status === "warn"
                          ? "Needs work"
                          : "Poor"}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-[26px] font-semibold leading-none tabular-nums text-ink">
                      {fmtVital(m.key, m.p75)}
                    </span>
                    <span className="text-[11px] text-stone-400">
                      p75 · target {fmtVital(m.key, m.target)}
                    </span>
                  </div>
                  <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="bg-emerald-500"
                      style={{ width: `${m.good}%` }}
                    />
                    <div
                      className="bg-amber-400"
                      style={{ width: `${m.okay}%` }}
                    />
                    <div
                      className="bg-red-500"
                      style={{ width: `${m.bad}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-stone-400">
                    <span>{m.good}% good</span>
                    <span>{m.okay}% okay</span>
                    <span>{m.bad}% poor</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 3. Breakdown + Slowest Routes */}
          <div className="grid gap-4 lg:grid-cols-3">
            <section className="card overflow-hidden p-5 lg:col-span-2">
              <div className="mb-3">
                <h2 className="text-[16px] font-semibold tracking-tight text-ink">
                  Breakdown
                </h2>
                <p className="mt-0.5 text-[12.5px] text-stone-500">
                  p75 Core Web Vitals per page path.
                </p>
              </div>
              {!data.byPath.length ? (
                <p className="py-8 text-center text-sm text-stone-400">
                  Not enough page data.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-[13px]">
                    <thead>
                      <tr className="text-left text-[11.5px] text-stone-400">
                        <th className="pb-2.5 pr-4 font-medium">Page</th>
                        <th className="pb-2.5 pr-4 text-right font-medium">LCP</th>
                        <th className="pb-2.5 pr-4 text-right font-medium">INP</th>
                        <th className="pb-2.5 pr-4 text-right font-medium">CLS</th>
                        <th className="pb-2.5 text-right font-medium">Rating</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.byPath.map((r) => (
                        <tr
                          key={r.path}
                          className="transition hover:bg-stone-100/60"
                        >
                          <td className="max-w-[260px] truncate py-2.5 pr-4 font-mono text-[12.5px] text-ink">
                            {r.path}
                          </td>
                          <td
                            className={`py-2.5 pr-4 text-right tabular-nums ${
                              r.lcp > 2500 ? "font-medium text-amber-700" : "text-ink"
                            }`}
                          >
                            {fmtVital("LCP", r.lcp)}
                          </td>
                          <td
                            className={`py-2.5 pr-4 text-right tabular-nums ${
                              r.inp > 200 ? "font-medium text-amber-700" : "text-ink"
                            }`}
                          >
                            {fmtVital("INP", r.inp)}
                          </td>
                          <td
                            className={`py-2.5 pr-4 text-right tabular-nums ${
                              r.cls > 100 ? "font-medium text-amber-700" : "text-ink"
                            }`}
                          >
                            {fmtVital("CLS", r.cls)}
                          </td>
                          <td className="py-2.5 text-right">
                            <Badge tone={r.score === "Good" ? "good" : "warn"}>
                              {r.score}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="card p-5">
              <div className="mb-3">
                <h2 className="text-[16px] font-semibold tracking-tight text-ink">
                  Slowest routes
                </h2>
                <p className="mt-0.5 text-[12.5px] text-stone-500">
                  Longest response times
                </p>
              </div>
              {!data.slowest.length && (
                <p className="py-8 text-center text-sm text-stone-400">
                  No request timings yet.
                </p>
              )}
              <div className="space-y-3">
                {data.slowest.map((r, i) => (
                  <div key={i}>
                    <div className="mb-1 flex items-center justify-between text-[12.5px]">
                      <span className="min-w-0 truncate font-mono text-ink">
                        {r.path}
                      </span>
                      <span className="ml-2 shrink-0 font-medium tabular-nums text-stone-400">
                        {r.ms}ms
                      </span>
                    </div>
                    <ShareBar
                      value={r.share}
                      max={100}
                      color="var(--k-rust)"
                    />
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
