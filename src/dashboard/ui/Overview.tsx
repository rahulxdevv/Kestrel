import { AiPanel } from "../components/AiPanel";
import { ContentPanel } from "../components/ContentPanel";
import { GeoPanel } from "../components/GeoPanel";
import { GoalsTrend } from "../components/GoalsTrend";
import { Panel as DataPanel } from "../components/Panel";
import { navigate } from "../lib/router";
import { useDash } from "../lib/context";
import { bucketLabel, fmtDuration, fmtNumber, fmtPct } from "../lib/format";
import { KpiCard, Panel } from "./primitives";
import { SiteFrame } from "./SiteFrame";
import { MultiChart, type Metric } from "./charts";

export function Overview({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame siteId={siteId} active="overview" demoMode={demoMode}>
      <OverviewBody />
    </SiteFrame>
  );
}

function OverviewBody() {
  const { overview, money, site, q, setGranularity } = useDash();
  const cur = overview?.current;
  const prev = overview?.previous;
  const series = overview?.series ?? [];
  const labels = series.map((s) =>
    bucketLabel(s.bucket, overview?.range.granularity ?? "day", true),
  );

  const metrics: Metric[] = [
    {
      key: "visitors",
      label: "Visitors",
      color: "var(--k-chart-visitors, #ff7a2e)",
      values: series.map((s) => s.visitors),
      format: (v) => fmtNumber(v),
      area: true,
    },
    {
      key: "revenue",
      label: "Revenue",
      color: "var(--k-chart-revenue, #8f8cf5)",
      values: series.map((s) => s.revenue),
      format: (v) => money(v, true),
    },
    {
      key: "pageviews",
      label: "Pageviews",
      color: "var(--k-chart-pageviews, #2dd4bf)",
      values: series.map((s) => s.pageviews),
      format: (v) => fmtNumber(v),
    },
    {
      key: "new",
      label: "New",
      color: "var(--k-chart-new, #00d294)",
      values: series.map((s) => s.newVisitors),
      format: (v) => fmtNumber(v),
    },
    {
      key: "duration",
      label: "Visit duration",
      color: "var(--k-chart-duration, #e0a83a)",
      values: series.map((s) => s.avgDuration ?? 0),
      format: (v) => (v ? fmtDuration(v) : "–"),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          label="Visitors"
          value={cur ? fmtNumber(cur.visitors) : "–"}
          previous={prev?.visitors}
          current={cur?.visitors}
          spark={series.map((s) => s.visitors)}
          color="var(--k-chart-visitors, #ff7a2e)"
        />
        <KpiCard
          label="Revenue"
          value={cur ? money(cur.revenue, true) : "–"}
          previous={prev?.revenue}
          current={cur?.revenue}
          spark={series.map((s) => s.revenue)}
          color="var(--k-chart-revenue, #8f8cf5)"
        />
        <KpiCard
          label="Conversion"
          value={cur ? fmtPct(cur.conversionRate, 1) : "–"}
          previous={prev?.conversionRate}
          current={cur?.conversionRate}
          spark={series.map((s) => s.customers ?? 0)}
          color="var(--k-chart-new, #00d593)"
        />
        <KpiCard
          label="Avg. visit"
          value={cur ? fmtDuration(cur.avgDuration) : "–"}
          previous={prev?.avgDuration}
          current={cur?.avgDuration}
          spark={series.map((s) => s.avgDuration ?? 0)}
          color="var(--k-chart-duration, #e2b45f)"
        />
        <KpiCard
          label="Online now"
          value={fmtNumber(overview?.online ?? 0)}
          hint="last 5 minutes"
          spark={series.map((s) => s.visitors)}
          color="var(--k-chart-new, #00d593)"
        />
      </div>

      <section className="card overflow-hidden px-4 pb-4 pt-3.5 sm:px-5">
        <MultiChart
          labels={labels}
          metrics={metrics}
          defaultOn={["visitors", "revenue"]}
          granularity={q.granularity ?? overview?.range.granularity}
          onGranularityChange={setGranularity}
          previousAvg={
            prev && series.length ? Math.round(prev.revenue / series.length) : undefined
          }
          bucketMeta={series.map((s) => ({
            newVisitors: s.newVisitors,
            returningVisitors: s.returningVisitors,
            topSource: s.topSource,
            topVisitors: s.topVisitors,
          }))}
          extraStats={
            cur
              ? [
                  `${fmtNumber(cur.pageviews)} pageviews`,
                  `${cur.sessionsPerVisitor.toFixed(2)} views per visit`,
                ]
              : undefined
          }
          details={
            series.length
              ? [
                  {
                    label: "Conversion rate",
                    value: cur ? fmtPct(cur.conversionRate, 1) : "–",
                  },
                  {
                    label: "Bounce rate",
                    value: cur ? fmtPct(cur.bounceRate, 1) : "–",
                  },
                  {
                    label: "Visit duration",
                    value: cur ? fmtDuration(cur.avgDuration) : "–",
                  },
                ]
              : undefined
          }
        />
      </section>

      <DurationPanel series={series} labels={labels} />

      <GeoPanel />

      <div className="grid gap-4 lg:grid-cols-2">
        <DataPanel
          tabs={[
            { label: "Channel", dim: "channel", filter: "channel" },
            { label: "Referrer", dim: "source", filter: "source" },
            { label: "Campaign", dim: "campaign", filter: "utm_campaign" },
            { label: "Keyword", dim: "keyword", filter: "utm_term" },
          ]}
        />
        <DataPanel
          tabs={[
            { label: "Country", dim: "country", filter: "country" },
            { label: "Region", dim: "region", filter: "region" },
            { label: "City", dim: "city", filter: "city" },
          ]}
        />
        <DataPanel
          tabs={[
            { label: "Page", dim: "page", filter: "page" },
            { label: "Entry page", dim: "entry_page", filter: "entry_page" },
            { label: "Exit link", dim: "exit_link" },
            { label: "Hostname", dim: "hostname", filter: "hostname" },
          ]}
        />
        <DataPanel
          tabs={[
            { label: "Browser", dim: "browser", filter: "browser" },
            { label: "OS", dim: "os", filter: "os" },
            { label: "Device", dim: "device", filter: "device" },
          ]}
        />
      </div>

      <GoalsTrend />

      <AiPanel />

      <ContentPanel />

      <p className="pt-2 text-center text-xs text-stone-400">
        Times in {site.timezone} · Revenue in {site.currency} ·{" "}
        <button
          className="underline-offset-2 hover:underline"
          onClick={() => navigate(`/site/${site.id}/settings`)}
        >
          Settings &amp; install
        </button>
      </p>
    </div>
  );
}

/** Visit duration as its own section: per-bucket bars plus the period average. */
function DurationPanel({
  series,
  labels,
}: {
  series: NonNullable<ReturnType<typeof useDash>["overview"]>["series"];
  labels: string[];
}) {
  const durations = series.map((s) => s.avgDuration ?? 0);
  const max = Math.max(1, ...durations);
  const total = durations.reduce((a, b) => a + b, 0);
  const avg = durations.length ? Math.round(total / durations.length) : 0;
  const peak = durations.indexOf(max);

  return (
    <Panel
      title="Visit duration"
      sub={
        avg
          ? `Average ${fmtDuration(avg)} per session · peak ${labels[peak] ?? "–"} at ${fmtDuration(max)}`
          : "No sessions in this period"
      }
    >
      <div
        className="flex h-28 items-end gap-1"
        role="img"
        aria-label="Average visit duration over time"
      >
        {durations.map((d, i) => (
          <div key={i} className="group relative flex-1">
            <div
              className="w-full rounded-t bg-amber-300/80 transition group-hover:bg-amber-400"
              style={{ height: `${Math.max(2, (d / max) * 104)}px` }}
            />
            <div className="kl-tooltip pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border px-2 py-1 text-[10.5px] shadow-lg group-hover:block">
              {labels[i]} · {d ? fmtDuration(d) : "–"}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-3 pt-1 text-center">
        <div>
          <div className="text-[15px] font-semibold tabular-nums">
            {avg ? fmtDuration(avg) : "–"}
          </div>
          <div className="text-[11px] text-stone-400">average</div>
        </div>
        <div>
          <div className="text-[15px] font-semibold tabular-nums">
            {max ? fmtDuration(max) : "–"}
          </div>
          <div className="text-[11px] text-stone-400">longest bucket</div>
        </div>
        <div>
          <div className="text-[15px] font-semibold tabular-nums">
            {series
              .reduce((n, s) => n + (s.sessions ?? 0), 0)
              .toLocaleString("en")}
          </div>
          <div className="text-[11px] text-stone-400">sessions</div>
        </div>
      </div>
    </Panel>
  );
}
