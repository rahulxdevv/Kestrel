import { useEffect, useState } from "react";
import {
  RANGE_PRESETS,
  type Overview,
  type Query,
  type Site,
} from "../lib/api";
import { dayInTz, fmtNumber } from "../lib/format";
import { navigate } from "../lib/router";
import { Chevron, Dropdown, itemCls } from "./Dropdown";
import { Icon } from "./NavIcons";
import type { Page } from "../ui/Shell";

const GRANULARITIES = [
  { value: "hour", label: "Hourly" },
  { value: "day", label: "Daily" },
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
];

const SECTION_TITLES: Record<string, string> = {
  overview: "Overview",
  realtime: "Live",
  revenue: "Revenue",
  audience: "Audience",
  ai: "AI visitors",
  content: "Content",
  funnels: "Goals & funnels",
  events: "Events",
  retention: "Retention",
  performance: "Performance",
  errors: "Errors",
  uptime: "Uptime",
  alerts: "Alerts",
  ask: "Ask Kestrel",
  settings: "Settings",
};

const FILTER_MENU: { dim: string; label: string }[] = [
  { dim: "channel", label: "Channel" },
  { dim: "source", label: "Referrer" },
  { dim: "utm_campaign", label: "Campaign" },
  { dim: "country", label: "Country" },
  { dim: "page", label: "Visited page" },
  { dim: "browser", label: "Browser" },
  { dim: "device", label: "Device" },
];

/** "Updated just now / 2m ago", re-rendered every 30s so the text stays honest. */
function useUpdatedAgo(at: number | null, loading: boolean) {
  const [, bump] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => bump((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);
  if (loading) return "Updating…";
  if (!at) return "—";
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 15) return "Updated just now";
  if (s < 60) return `Updated ${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `Updated ${m}m ago`;
  return `Updated ${Math.round(m / 60)}h ago`;
}

const exportHref = (base: string, q: Query, type: string, dim = "") =>
  `${base}/export?${new URLSearchParams({
    ...Object.fromEntries(new URLSearchParams(qsString(q))),
    type,
    ...(dim ? { dim } : {}),
  })}`;

function qsString(q: Query) {
  const p = new URLSearchParams();
  p.set("period", q.period);
  if (q.from) p.set("from", q.from);
  if (q.to) p.set("to", q.to);
  if (q.granularity) p.set("granularity", q.granularity);
  if (Object.keys(q.filters).length)
    p.set("filters", JSON.stringify(q.filters));
  return p.toString();
}

export function Toolbar({
  site,
  active,
  q,
  update,
  overview,
  onRefresh,
  loading,
  online = 0,
  apiBase,
  readOnly = false,
}: {
  site: Site;
  active: Page;
  q: Query;
  update: (p: Partial<Query>) => void;
  overview: Overview | null;
  onRefresh: () => void;
  loading: boolean;
  online?: number;
  apiBase: string;
  readOnly?: boolean;
}) {
  const [from, setFrom] = useState(q.from ?? "");
  const [to, setTo] = useState(q.to ?? "");
  const [filterDim, setFilterDim] = useState<string | null>(null);
  const [filterValue, setFilterValue] = useState("");
  const [copied, setCopied] = useState(false);
  const updated = useUpdatedAgo(overview ? Date.now() : null, loading);

  function shareUrl() {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const label =
    q.period === "custom"
      ? q.from === q.to
        ? new Date(q.from + "T00:00:00Z").toLocaleDateString("en", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          })
        : `${q.from} → ${q.to}`
      : (RANGE_PRESETS.find((p) => p.value === q.period)?.label ??
        "Last 30 days");

  function shift(dir: -1 | 1) {
    if (!overview) return;
    const range = overview.range;
    const span = Math.max(range.to - range.from, 86_400_000);
    const nf = range.from + dir * span;
    const nt = nf + span - 1;
    if (nf > Date.now()) return;
    update({
      period: "custom",
      from: dayInTz(nf, site.timezone),
      to: dayInTz(Math.min(nt, Date.now()), site.timezone),
    });
  }
  const canForward = overview ? overview.range.to < Date.now() - 60_000 : false;
  const granularityValue = q.granularity ?? overview?.range.granularity;
  const filterCount = Object.keys(q.filters).length;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      {/* Left: sidebar toggle button + page title. */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("kestrel:toggle-sidebar"))}
          aria-label="Toggle sidebar"
          title="Toggle sidebar ([)"
          className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg text-stone-400 transition hover:bg-stone-100 hover:text-ink lg:flex"
        >
          <Icon name="sidebar" size={16} />
        </button>
        <div className="truncate text-[14.5px] font-semibold tracking-tight text-ink">
          {SECTION_TITLES[active] ?? "Overview"}
        </div>
      </div>

      {/* Right: updated timestamp + refresh, stepper circles, rounded pills, trailing icon actions. */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 hidden items-center gap-1 text-[11.5px] text-stone-400 sm:flex">
          <span>{updated}</span>
          <button
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-ink ${loading ? "kl-spin-slow" : ""}`}
            onClick={onRefresh}
            aria-label="Refresh data"
            title="Refresh"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
          </button>
        </span>

        {/* Separate prev / next circular steppers. */}
        <button
          className="flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-400 transition hover:border-stone-300 hover:bg-stone-100 hover:text-ink disabled:opacity-35"
          onClick={() => shift(-1)}
          disabled={!overview}
          aria-label="Previous period"
        >
          <Icon name="chevronLeft" size={14} />
        </button>
        <button
          className="flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-400 transition hover:border-stone-300 hover:bg-stone-100 hover:text-ink disabled:opacity-35"
          onClick={() => shift(1)}
          disabled={!canForward}
          aria-label="Next period"
        >
          <Icon name="chevronRight" size={14} />
        </button>

        {/* Date range pill. */}
        <Dropdown
          button={
            <span className="flex h-8 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 text-[12.5px] font-medium text-ink transition hover:border-stone-300 hover:bg-stone-100">
              <Icon name="calendar" size={13} className="text-stone-400" />
              <span>{label}</span>
              <Chevron />
            </span>
          }
        >
            {(close) => (
              <>
                {RANGE_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    className={itemCls(q.period === p.value)}
                    onClick={() => {
                      close();
                      update({ period: p.value, granularity: undefined });
                    }}
                  >
                    {p.label}
                    {q.period === p.value && (
                      <Icon
                        name="check"
                        size={13}
                        className="ml-auto text-stone-400"
                      />
                    )}
                  </button>
                ))}
                <div className="my-1 h-px bg-stone-200/70" />
                <div className="px-3 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-wider text-stone-400">
                  Granularity
                </div>
                <div className="grid grid-cols-2 gap-1 px-1 pb-1">
                  {GRANULARITIES.map((g) => (
                    <button
                      key={g.value}
                      className={`rounded-lg px-2 py-1.5 text-left text-[12.5px] transition ${
                        granularityValue === g.value
                          ? "bg-stone-100 font-medium text-ink"
                          : "text-stone-500 hover:text-ink"
                      }`}
                      onClick={() => update({ granularity: g.value })}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
                <div className="my-1 h-px bg-stone-200/70" />
                <form
                  className="space-y-2 p-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!from || !to) return;
                    close();
                    update({
                      period: "custom",
                      from,
                      to: to < from ? from : to,
                      granularity: undefined,
                    });
                  }}
                >
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-stone-400">
                    Custom range
                  </div>
                  <input
                    type="date"
                    className="input py-1.5"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    aria-label="From"
                  />
                  <input
                    type="date"
                    className="input py-1.5"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    aria-label="To"
                  />
                  <button className="btn-dark w-full py-1.5">Apply</button>
                </form>
              </>
            )}
          </Dropdown>

        {/* Compare pill. */}
        <Dropdown
          align="right"
          button={
            <span className="flex h-8 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 text-[12.5px] font-medium text-ink transition hover:border-stone-300 hover:bg-stone-100">
              <Icon
                name="compare"
                size={13}
                className="text-stone-400"
              />
              <span>vs previous period</span>
            </span>
          }
        >
          {(close) => (
            <div className="w-[236px] p-3">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-stone-400">
                This vs previous period
              </div>
              <div className="mt-1.5 space-y-1 text-[12.5px]">
                {[
                  {
                    k: "Visitors",
                    c: overview?.current.visitors,
                    p: overview?.previous.visitors,
                    fmt: fmtNumber,
                  },
                  {
                    k: "Revenue",
                    c: overview?.current.revenue,
                    p: overview?.previous.revenue,
                    fmt: (v: number) => String(v),
                  },
                  {
                    k: "Pageviews",
                    c: overview?.current.pageviews,
                    p: overview?.previous.pageviews,
                    fmt: fmtNumber,
                  },
                ].map((r) => {
                  const delta =
                    r.p && r.c !== undefined ? (r.c - r.p) / r.p : null;
                  return (
                    <div
                      key={r.k}
                      className="flex items-baseline justify-between gap-2"
                    >
                      <span className="text-stone-500">{r.k}</span>
                      <span className="flex items-baseline gap-1.5">
                        <span className="font-medium tabular-nums">
                          {r.c !== undefined ? r.fmt(r.c) : "—"}
                        </span>
                        {delta !== null && (
                          <span
                            className={`text-[11px] font-medium tabular-nums ${delta >= 0 ? "text-up" : "text-down"}`}
                          >
                            {delta >= 0 ? "+" : ""}
                            {Math.round(delta * 100)}%
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="my-2 h-px bg-stone-200/70" />
              <button
                className={itemCls(false)}
                onClick={() => {
                  close();
                  shift(-1);
                }}
              >
                <Icon name="chevronLeft" size={13} /> View previous period
              </button>
            </div>
          )}
        </Dropdown>

        {/* Filters pill. */}
        {active !== "realtime" && (
          <Dropdown
            align="right"
            button={
              <span
                className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition ${
                  filterCount
                    ? "border-revenue/40 bg-revenue/10 text-revenue"
                    : "border-stone-200 bg-white text-ink hover:border-stone-300 hover:bg-stone-100"
                }`}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="text-stone-400"
                  aria-hidden="true"
                >
                  <path d="M4 6h16M7 12h10M10 18h4" />
                </svg>
                <span>Filter</span>
                {filterCount > 0 && (
                  <span className="rounded-full bg-revenue px-1.5 text-[10px] font-semibold text-white">
                    {filterCount}
                  </span>
                )}
              </span>
            }
          >
            {(close) => (
              <div className="w-[240px] p-2">
                {!filterDim ? (
                  FILTER_MENU.map((f) => (
                    <button
                      key={f.dim}
                      className={itemCls(q.filters[f.dim] !== undefined)}
                      onClick={() => {
                        setFilterDim(f.dim);
                        setFilterValue(q.filters[f.dim] ?? "");
                      }}
                    >
                      {f.label}
                      {q.filters[f.dim] !== undefined && (
                        <Icon
                          name="check"
                          size={13}
                          className="ml-auto text-revenue"
                        />
                      )}
                    </button>
                  ))
                ) : (
                  <form
                    className="space-y-2 p-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const value = filterValue.trim();
                      const next = { ...q.filters };
                      if (value) next[filterDim] = value;
                      else delete next[filterDim];
                      update({ filters: next });
                      close();
                      setFilterDim(null);
                    }}
                  >
                    <button
                      type="button"
                      className="flex items-center gap-1 text-[11.5px] text-stone-400 transition hover:text-ink"
                      onClick={() => setFilterDim(null)}
                    >
                      <Icon name="chevronLeft" size={12} /> Dimensions
                    </button>
                    <div className="text-[12.5px] font-medium capitalize">
                      {filterDim.replace(/_/g, " ")} is
                    </div>
                    <input
                      className="input py-1.5"
                      autoFocus
                      value={filterValue}
                      placeholder="e.g. United States"
                      onChange={(e) => setFilterValue(e.target.value)}
                    />
                    <div className="flex gap-2">
                      {q.filters[filterDim] !== undefined && (
                        <button
                          type="button"
                          className="btn flex-1 py-1.5 text-[12.5px]"
                          onClick={() => {
                            const next = { ...q.filters };
                            delete next[filterDim];
                            update({ filters: next });
                            close();
                            setFilterDim(null);
                          }}
                        >
                          Clear
                        </button>
                      )}
                      <button className="btn-dark flex-1 py-1.5 text-[12.5px]">
                        Apply
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </Dropdown>
        )}

        {/* Online now pill with orange live dot. */}
        <button
          className="flex h-8 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 text-[12.5px] font-medium transition hover:border-stone-300 hover:bg-stone-100"
          onClick={() => navigate(`/site/${site.id}/realtime`)}
          title="Visitors online in the last 5 minutes"
        >
          <span
            className={`h-2 w-2 rounded-full ${online > 0 ? "bg-rust" : "bg-stone-300"}`}
          />
          <span className="font-semibold tabular-nums text-ink">
            {fmtNumber(online)}
          </span>
          <span className="font-normal text-stone-400">online</span>
        </button>

        {/* Bare trailing export + share icons. */}
        <Dropdown
          align="right"
          button={
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-ink"
              title="Download CSV"
            >
              <Icon name="download" size={15} />
            </span>
          }
        >
          {(close) => (
            <>
              <div className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wider text-stone-400">
                {readOnly ? "Exports disabled in demo" : "Download CSV"}
              </div>
              {!readOnly &&
                [
                  { type: "series", dim: "", label: "Overview series" },
                  { type: "breakdown", dim: "page", label: "Pages" },
                  { type: "breakdown", dim: "channel", label: "Channels" },
                  { type: "breakdown", dim: "source", label: "Referrers" },
                  { type: "breakdown", dim: "country", label: "Countries" },
                  { type: "visitors", dim: "", label: "Visitors" },
                  { type: "payments", dim: "", label: "Payments" },
                ].map((e) => (
                  <a
                    key={e.label}
                    className={itemCls(false)}
                    href={exportHref(apiBase, q, e.type, e.dim)}
                    onClick={close}
                  >
                    {e.label}
                  </a>
                ))}
            </>
          )}
        </Dropdown>
        <button
          type="button"
          onClick={shareUrl}
          aria-label="Copy link"
          title={copied ? "Copied link" : "Copy link"}
          className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-ink"
        >
          <Icon name={copied ? "check" : "share"} size={15} />
        </button>
      </div>
    </div>
  );
}
