import { useMemo, useState } from "react";
import { ChannelIcon, DeviceIcon, Flag, SourceIcon } from "../components/Icons";
import { Icon } from "../components/NavIcons";
import { api, qs, type BreakdownRow } from "../lib/api";
import { useDash } from "../lib/context";
import { countryName, fmtNumber, fmtPct } from "../lib/format";
import { useApi } from "../lib/useApi";
import { SiteFrame } from "./SiteFrame";

interface FunnelDef {
  id: string;
  name: string;
  steps: { type: "page" | "goal"; value: string }[];
}

type FunnelStepStat = FunnelDef["steps"][0] & { visitors: number };
type SplitDim = "channel" | "source" | "country" | "device";

export function Funnels({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame siteId={siteId} active="funnels" demoMode={demoMode}>
      <FunnelsBody />
    </SiteFrame>
  );
}

function FunnelsBody() {
  const { site, apiBase, q, reloadKey, overview, money, addFilter, demoMode, readOnly } =
    useDash();
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [splitBy, setSplitBy] = useState<SplitDim>("channel");

  const { data: funnelsData } = useApi<FunnelDef[]>(
    `${apiBase}/funnels`,
    version,
  );
  const funnels = funnelsData ?? [];
  const current = funnels.find((f) => f.id === selected) ?? funnels[0];

  const { data: statsData } = useApi<FunnelStepStat[]>(
    current ? `${apiBase}/funnels/${current.id}/stats?${qs(q)}` : null,
    reloadKey + version,
  );
  const stats = statsData ?? [];

  const { data: segmentData } = useApi<BreakdownRow[]>(
    `${apiBase}/breakdown?${qs(q, { dim: splitBy })}`,
    reloadKey,
  );
  const segments = useMemo(
    () =>
      [...(segmentData ?? [])]
        .filter((r) => r.visitors > 0)
        .sort((a, b) => b.visitors - a.visitors)
        .slice(0, 8),
    [segmentData],
  );

  const cur = overview?.current;
  const entered = stats[0]?.visitors ?? 0;
  const converted = stats.length ? stats[stats.length - 1].visitors : 0;
  const overallRate = entered > 0 ? converted / entered : 0;

  // Biggest drop & best step between consecutive steps.
  const stepInsights = useMemo(() => {
    if (stats.length < 2) return null;
    let worst = { from: "", to: "", drop: -1 };
    let best = { from: "", to: "", keep: -1 };
    for (let i = 1; i < stats.length; i++) {
      const prev = stats[i - 1].visitors;
      const now = stats[i].visitors;
      const keep = prev > 0 ? now / prev : 0;
      const drop = 1 - keep;
      if (drop > worst.drop) {
        worst = { from: stats[i - 1].value, to: stats[i].value, drop };
      }
      if (keep > best.keep) {
        best = { from: stats[i - 1].value, to: stats[i].value, keep };
      }
    }
    return { worst, best };
  }, [stats]);

  const avgSegmentRate =
    cur && cur.visitors > 0 ? cur.customers / cur.visitors : 0;

  return (
    <div className="space-y-5">
      {/* Intro + New funnel action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13.5px] text-stone-500">
          Where people drop off between the steps that matter.
        </p>
        {!demoMode && (
          <button
            type="button"
            onClick={() => setCreating((c) => !c)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-medium text-[var(--k-paper)] transition hover:opacity-90"
          >
            <Icon name={creating ? "x" : "plus"} size={14} />
            {creating ? "Cancel" : "New funnel"}
          </button>
        )}
      </div>

      {/* Inline creation form */}
      {creating && (
        <section className="card p-5">
          <FunnelForm
            siteId={site.id}
            onDone={(id) => {
              setCreating(false);
              if (id) setSelected(id);
              setVersion((v) => v + 1);
            }}
            canCancel
          />
        </section>
      )}

      {/* Funnel selector cards row */}
      {funnels.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {funnels.map((f) => {
            const active = f.id === current?.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelected(f.id)}
                className={`card p-4 text-left transition ${
                  active
                    ? "ring-1 ring-[var(--k-border-strong)]"
                    : "opacity-80 hover:opacity-100"
                }`}
              >
                <div className="text-[13px] font-medium text-stone-500">
                  {f.name}
                </div>
                <div className="mt-1.5 text-[24px] font-semibold leading-none tabular-nums text-ink">
                  {active && entered > 0 ? fmtPct(overallRate, 1) : "–"}
                </div>
                <div className="mt-1.5 text-[11.5px] text-stone-400">
                  {f.steps.length} steps
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Active Funnel Card with curved flow chart */}
      <section className="card p-5 sm:p-6">
        {!funnelsData ? (
          <div className="h-64 animate-pulse rounded-xl bg-stone-100/80" />
        ) : !current ? (
          <div className="py-12 text-center">
            <p className="text-sm text-stone-400">
              {demoMode
                ? "No sample funnel is configured for this demo."
                : "No funnels yet. Create your first funnel to visualize step-by-step drop-off."}
            </p>
            {!demoMode && !creating && (
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="btn-dark mt-4"
              >
                + Create funnel
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold tracking-tight text-ink">
                  {current.name}
                </h2>
                <p className="mt-0.5 text-[12px] text-stone-400">
                  {current.steps.length} steps
                </p>
              </div>
              {!demoMode && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm(`Delete funnel "${current.name}"?`)) return;
                    await api(`/api/sites/${site.id}/funnels/${current.id}`, {
                      method: "DELETE",
                    });
                    setSelected(null);
                    setVersion((v) => v + 1);
                  }}
                  className="rounded-full border border-stone-200 px-3 py-1.5 text-[12px] text-stone-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                >
                  Delete
                </button>
              )}
            </div>

            {/* KPI row */}
            <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              <div>
                <div className="text-[12px] text-stone-500">
                  Overall conversion
                </div>
                <div className="mt-1 text-[34px] font-semibold leading-none tracking-tight tabular-nums text-ink">
                  {entered > 0 ? fmtPct(overallRate, 1) : "–"}
                </div>
              </div>
              <div>
                <div className="text-[12px] text-stone-500">Entered</div>
                <div className="mt-1 text-[24px] font-semibold leading-none tabular-nums text-ink">
                  {fmtNumber(entered)}
                </div>
                <div className="mt-1 text-[11px] text-stone-400">
                  Reached step 1
                </div>
              </div>
              <div>
                <div className="text-[12px] text-stone-500">Converted</div>
                <div className="mt-1 text-[24px] font-semibold leading-none tabular-nums text-ink">
                  {fmtNumber(converted)}
                </div>
                <div className="mt-1 text-[11px] text-stone-400">
                  Reached step {stats.length || current.steps.length}
                </div>
              </div>
              <div>
                <div className="text-[12px] text-stone-500">Revenue</div>
                <div className="mt-1 text-[24px] font-semibold leading-none tabular-nums text-ink">
                  {cur ? money(cur.revenue, true) : "–"}
                </div>
                <div className="mt-1 text-[11px] text-stone-400">
                  {cur && converted > 0
                    ? `${money(cur.revenue / converted)} per conversion`
                    : "In selected range"}
                </div>
              </div>
            </div>

            {/* Curved Step Flow SVG */}
            {stats.length > 0 && (
              <div className="mt-7">
                <div
                  className="grid gap-4"
                  style={{
                    gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))`,
                  }}
                >
                  {stats.map((s, i) => {
                    const pct = entered > 0 ? s.visitors / entered : 0;
                    return (
                      <div key={i} className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11.5px] text-stone-400">
                          <span className="font-medium text-stone-500">
                            {i + 1}
                          </span>
                          <span className="truncate font-medium text-stone-500">
                            {s.value}
                          </span>
                        </div>
                        <div className="mt-1 text-[18px] font-semibold tabular-nums text-ink">
                          {fmtNumber(s.visitors)}
                        </div>
                        <div className="text-[11px] text-stone-400">
                          {i === 0 ? "Entered" : `${fmtPct(pct, 1)} of start`}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <FunnelFlowSvg stats={stats} />
              </div>
            )}

            {/* Biggest drop / Best step footer strip */}
            {stepInsights && (
              <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-stone-50 px-4 py-2.5 text-[12px]">
                <span className="text-stone-400">
                  Biggest drop{" "}
                  <span className="font-semibold text-ink">
                    {stepInsights.worst.from} to {stepInsights.worst.to},{" "}
                    {fmtPct(stepInsights.worst.drop, 0)} dropped
                  </span>
                </span>
                <span className="text-stone-400">
                  Best step{" "}
                  <span className="font-semibold text-ink">
                    {stepInsights.best.from} to {stepInsights.best.to},{" "}
                    {fmtPct(stepInsights.best.keep, 0)} continued
                  </span>
                </span>
              </div>
            )}
          </>
        )}
      </section>

      {/* Compare segments */}
      <section className="card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold tracking-tight text-ink">
              Compare segments
            </h2>
            <p className="mt-0.5 text-[12.5px] text-stone-500">
              Conversion rate for each group of visitors.
              {!readOnly ? " Select a row to filter the dashboard to it." : ""}
            </p>
          </div>
          <label className="flex h-8 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 text-[12px] text-stone-400">
            <span>Split by</span>
            <select
              value={splitBy}
              onChange={(e) => setSplitBy(e.target.value as SplitDim)}
              className="cursor-pointer appearance-none bg-transparent pr-1 font-medium text-ink outline-none"
            >
              <option value="channel">Channel</option>
              <option value="source">Source</option>
              <option value="country">Country</option>
              <option value="device">Device</option>
            </select>
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[580px] text-[13px]">
            <thead>
              <tr className="text-left text-[11.5px] text-stone-400">
                <th className="pb-2.5 pr-4 font-medium capitalize">{splitBy}</th>
                <th className="pb-2.5 pr-4 text-right font-medium">Visitors</th>
                <th className="pb-2.5 pr-4 text-right font-medium">Customers</th>
                <th className="w-44 pb-2.5 pr-4 font-medium" aria-label="Rate bar" />
                <th className="pb-2.5 text-right font-medium">Rate</th>
              </tr>
            </thead>
            <tbody>
              {segments.map((r) => {
                const rate = r.visitors > 0 ? r.customers / r.visitors : 0;
                const maxRate = Math.max(
                  0.01,
                  avgSegmentRate * 2,
                  ...segments.map((x) => (x.visitors > 0 ? x.customers / x.visitors : 0)),
                );
                const tickPct = Math.min(100, (avgSegmentRate / maxRate) * 100);
                const barPct = Math.min(100, (rate / maxRate) * 100);
                return (
                  <tr
                    key={r.label ?? "direct"}
                    onClick={() => !readOnly && r.label && addFilter(splitBy, r.label)}
                    className={`transition ${!readOnly && r.label ? "cursor-pointer hover:bg-stone-100/60" : ""}`}
                  >
                    <td className="py-2.5 pr-4 align-middle">
                      <span className="inline-flex items-center gap-2 font-medium text-ink">
                        {splitBy === "channel" ? (
                          <ChannelIcon channel={r.label} size={15} />
                        ) : splitBy === "source" ? (
                          <SourceIcon source={r.label} domain={r.extra} size={15} />
                        ) : splitBy === "country" ? (
                          <Flag cc={r.label} size={13} />
                        ) : (
                          <DeviceIcon name={r.label} size={14} />
                        )}
                        <span>
                          {splitBy === "country"
                            ? countryName(r.label)
                            : (r.label ?? "Direct")}
                        </span>
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-right align-middle tabular-nums text-ink">
                      {fmtNumber(r.visitors)}
                    </td>
                    <td className="py-2.5 pr-4 text-right align-middle tabular-nums text-ink">
                      {fmtNumber(r.customers)}
                    </td>
                    <td className="py-2.5 pr-4 align-middle">
                      <div className="relative h-1.5 w-full rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-stone-400"
                          style={{ width: `${Math.max(rate > 0 ? 3 : 0, barPct)}%` }}
                        />
                        {avgSegmentRate > 0 && (
                          <span
                            className="absolute -top-1 h-3.5 w-px bg-ink opacity-70"
                            style={{ left: `${tickPct}%` }}
                            title={`Average ${fmtPct(avgSegmentRate, 1)}`}
                          />
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 text-right align-middle font-semibold tabular-nums text-ink">
                      {fmtPct(rate, 1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {avgSegmentRate > 0 && (
          <p className="mt-3 text-[11.5px] text-stone-400">
            The tick on each bar marks the rate for everyone,{" "}
            {fmtPct(avgSegmentRate, 1)}.
          </p>
        )}
      </section>
    </div>
  );
}

/** Connected orange step bars with smooth S-curve drop-off ribbons. */
function FunnelFlowSvg({ stats }: { stats: FunnelStepStat[] }) {
  const n = stats.length;
  const max = Math.max(1, stats[0]?.visitors ?? 1);
  const W = 1000;
  const H = 190;
  const gap = 86;
  const barW = (W - gap * (n - 1)) / n;

  return (
    <div className="mt-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        preserveAspectRatio="none"
        className="block w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="funnel-ribbon" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--k-rust)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--k-rust)" stopOpacity="0.1" />
          </linearGradient>
        </defs>
        {stats.map((s, i) => {
          const x = i * (barW + gap);
          const h = Math.max(8, (s.visitors / max) * (H - 8));
          const y = H - h;
          const next = stats[i + 1];
          return (
            <g key={i}>
              {next &&
                (() => {
                  const nx = (i + 1) * (barW + gap);
                  const nh = Math.max(8, (next.visitors / max) * (H - 8));
                  const ny = H - nh;
                  const cx = x + barW + gap / 2;
                  const path = `M ${x + barW} ${y} C ${cx} ${y}, ${cx} ${ny}, ${nx} ${ny} L ${nx} ${H} L ${x + barW} ${H} Z`;
                  return <path d={path} fill="url(#funnel-ribbon)" />;
                })()}
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx={6}
                fill="var(--k-rust)"
              />
            </g>
          );
        })}
      </svg>

      {/* Drop-off labels below each connector */}
      <div
        className="mt-2 grid gap-4 text-[11.5px]"
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        {stats.map((s, i) => {
          if (i === 0) return <div key={i} />;
          const prev = stats[i - 1].visitors;
          const lost = Math.max(0, prev - s.visitors);
          const dropPct = prev > 0 ? lost / prev : 0;
          return (
            <div key={i} className="tabular-nums text-stone-400">
              <span className="font-semibold text-ink">
                −{fmtPct(dropPct, 0)}
              </span>{" "}
              <span>{fmtNumber(lost)} dropped</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FunnelForm({
  siteId,
  onDone,
  canCancel,
}: {
  siteId: string;
  onDone: (id?: string) => void;
  canCancel: boolean;
}) {
  const [name, setName] = useState("Signup funnel");
  const [steps, setSteps] = useState<FunnelDef["steps"]>([
    { type: "page", value: "/" },
    { type: "page", value: "/pricing" },
    { type: "goal", value: "signup" },
  ]);
  const [error, setError] = useState("");
  const set = (i: number, patch: Partial<FunnelDef["steps"][0]>) =>
    setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <form
      className="max-w-xl space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const f = await api<FunnelDef>(`/api/sites/${siteId}/funnels`, {
            method: "POST",
            json: { name, steps },
          });
          onDone(f.id);
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <div className="text-[14px] font-semibold text-ink">New funnel</div>
      <p className="text-[12.5px] text-stone-500">
        Steps are counted in order per visitor. Page paths support wildcards
        like <code className="rounded bg-stone-100 px-1">/blog/*</code>.
      </p>
      <input
        className="input"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Funnel name"
      />
      {steps.map((s, i) => (
        <div key={i} className="flex gap-2">
          <select
            className="input w-28"
            value={s.type}
            onChange={(e) =>
              set(i, { type: e.target.value as "page" | "goal" })
            }
          >
            <option value="page">Page</option>
            <option value="goal">Goal</option>
          </select>
          <input
            className="input"
            value={s.value}
            onChange={(e) => set(i, { value: e.target.value })}
            placeholder={s.type === "page" ? "/pricing" : "signup"}
          />
          <button
            type="button"
            className="btn w-9 px-0"
            onClick={() => setSteps((x) => x.filter((_, j) => j !== i))}
            disabled={steps.length <= 2}
            aria-label="Remove step"
          >
            <Icon name="x" size={15} />
          </button>
        </div>
      ))}
      <div className="flex gap-2">
        <button
          type="button"
          className="btn"
          onClick={() => setSteps((s) => [...s, { type: "page", value: "" }])}
          disabled={steps.length >= 10}
        >
          + Step
        </button>
        <button className="btn-dark">Save funnel</button>
        {canCancel && (
          <button type="button" className="btn" onClick={() => onDone()}>
            Cancel
          </button>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  );
}
