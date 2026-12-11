import { domainForSource } from "../../shared/sources";
import { qs, type ContentData, type ContentRow } from "../lib/api";
import { useDash } from "../lib/context";
import { fmtNumber } from "../lib/format";
import { useT } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useApi } from "../lib/useApi";
import { ChannelIcon, Favicon, SourceIcon } from "./Icons";
import { Icon } from "./NavIcons";

/** The label a visitor would recognise: the post name, the campaign, or the landing page. */
export function contentTitle(row: ContentRow): string {
  return (
    row.content ||
    row.campaign ||
    row.ref ||
    row.entryPage ||
    row.source ||
    "Direct"
  );
}

function sourceLabel(row: ContentRow): string {
  if (row.source && row.source !== "Direct/None") return row.source;
  return row.channel ?? "Direct";
}

function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function ContentIcon({
  row,
  size = 18,
}: {
  row: ContentRow;
  size?: number;
}) {
  const domain =
    domainForSource(row.source ?? "") ??
    hostOf(row.url) ??
    (row.source?.includes(".") ? row.source : null);
  if (row.source && row.source !== "Direct/None")
    return <SourceIcon source={row.source} domain={domain} size={size} />;
  if (row.channel) return <ChannelIcon channel={row.channel} size={size} />;
  if (domain) return <Favicon domain={domain} size={size} />;
  return (
    <span className="kl-tile inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md bg-stone-100 text-stone-500">
      <Icon name={row.content || row.campaign ? "tag" : "file"} size={12} />
    </span>
  );
}

export function ContentPanel({
  mode = "overview",
}: {
  mode?: "overview" | "full";
}) {
  const { apiBase, q, money, reloadKey, readOnly, site } = useDash();
  const { t } = useT();
  const { data } = useApi<ContentData>(
    `${apiBase}/content?${qs(q)}`,
    reloadKey,
  );
  const rows = data?.rows ?? [];
  const shown = mode === "overview" ? rows.slice(0, 6) : rows;
  const totalVisitors = rows.reduce((n, r) => n + r.visitors, 0);
  const totalRevenue = rows.reduce((n, r) => n + r.revenue, 0);
  const maxVisitors = rows.reduce((n, r) => Math.max(n, r.visitors), 0);

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5">
        <div>
          <h2 className="text-[14px] font-semibold">{t("content.title")}</h2>
          <p className="mt-0.5 text-[12px] text-stone-500">
            {t("content.subtitle")}
          </p>
        </div>
        {mode === "overview" && !readOnly && (
          <button
            className="btn h-8 px-3 text-[12.5px]"
            onClick={() => navigate(`/site/${site.id}/content`)}
          >
            View all <Icon name="arrowUpRight" size={13} />
          </button>
        )}
      </div>

      {/* Daily visitor trend for the same window, so the table below has a shape to hang on. */}
      {mode === "overview" && (data?.days?.length ?? 0) > 1 && (
        <div className="border-y border-stone-100 px-4 py-3">
          <MiniTrend days={data!.days} />
        </div>
      )}

      <div className="mt-1">
        {shown.length > 0 && (
          <div className="px-4 pb-3 pt-3">
            {/* Share of the period's visitors each piece of content produced. */}
            <div className="flex items-center justify-between text-[10.5px] text-stone-400">
              <span>Share of visitors</span>
              <span className="tabular-nums">
                {fmtNumber(totalVisitors)} visitors · {money(totalRevenue)}{" "}
                earned
              </span>
            </div>
            <div className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
              {shown.map((row, i) => {
                const share = totalVisitors ? row.visitors / totalVisitors : 0;
                return (
                  <div
                    key={i}
                    className="h-full transition-all group-hover:opacity-80"
                    style={{
                      width: `${Math.max(share * 100, 1.5)}%`,
                      background: `var(--k-chart-revenue)`,
                      opacity: 0.85 - i * 0.12,
                    }}
                    title={`${contentTitle(row)} · ${fmtNumber(row.visitors)} visitors`}
                  />
                );
              })}
            </div>
          </div>
        )}
        {shown.map((row, i) => (
          <div
            key={`${row.source}-${row.campaign}-${row.content}-${row.entryPage}-${i}`}
            className="group flex items-center gap-3 px-4 py-2.5 transition hover:bg-stone-100/60 [&+&]:border-t [&+&]:border-stone-100"
          >
            <ContentIcon row={row} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {row.url ? (
                  <a
                    href={row.url}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate text-[13.5px] font-medium underline-offset-2 hover:underline"
                    title={row.url}
                  >
                    {contentTitle(row)}
                  </a>
                ) : (
                  <span className="truncate text-[13.5px] font-medium">
                    {contentTitle(row)}
                  </span>
                )}
                {row.url && (
                  <Icon
                    name="externalLink"
                    size={12}
                    className="shrink-0 text-stone-300 group-hover:text-stone-500"
                  />
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-stone-400">
                <span>{sourceLabel(row)}</span>
                {row.entryPage && row.entryPage !== contentTitle(row) && (
                  <>
                    <span className="text-stone-300">·</span>
                    <span className="truncate">{row.entryPage}</span>
                  </>
                )}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-[13px] font-medium tabular-nums">
                {fmtNumber(row.visitors)}
              </div>
              <div
                className={`text-[11px] tabular-nums ${row.revenue > 0 ? "text-revenue" : "text-stone-300"}`}
              >
                {row.revenue > 0 ? money(row.revenue) : "-"}
              </div>
            </div>
            <div className="w-20 shrink-0">
              {/* Each row's visitor share against the top piece of content. */}
              <div className="h-1.5 overflow-hidden rounded-full bg-stone-100">
                <div
                  className="h-full rounded-full bg-revenueSoft transition-all group-hover:opacity-100"
                  style={{
                    width: `${maxVisitors ? Math.max(4, (row.visitors / maxVisitors) * 100) : 0}%`,
                    background: "var(--k-chart-revenue)",
                    opacity: 0.55,
                  }}
                />
              </div>
              <div className="mt-1 text-right text-[10px] tabular-nums text-stone-400">
                {totalVisitors
                  ? `${Math.round((row.visitors / totalVisitors) * 100)}%`
                  : "—"}
              </div>
            </div>
          </div>
        ))}
        {data && !rows.length && (
          <div className="px-5 py-10 text-center">
            <p className="text-sm text-stone-500">{t("content.empty")}</p>
            <p className="mt-1 text-xs text-stone-400">
              https://yoursite.com/?ref=https://x.com/you/status/123
            </p>
          </div>
        )}
        {!data && (
          <div className="mx-4 mb-4 h-40 animate-pulse rounded-xl bg-stone-50" />
        )}
      </div>
    </section>
  );
}

/** A quiet area sparkline of daily visitors, with the peak day called out. */
function MiniTrend({ days }: { days: { day: string; visitors: number }[] }) {
  const values = days.map((d) => d.visitors);
  const max = Math.max(1, ...values);
  const peak = values.indexOf(max);
  const w = 100;
  const h = 28;
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => ({
    x: i * step,
    y: h - 2 - (v / max) * (h - 6),
  }));
  const line = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
    .join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;
  const peakDay = days[peak]?.day ?? "";
  return (
    <div>
      <div className="flex items-baseline justify-between text-[10.5px] text-stone-400">
        <span>Daily visitors</span>
        <span className="tabular-nums">
          peak {peakDay.slice(5).replace("-", "/")} · {fmtNumber(max)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        className="mt-1.5 block h-9 w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="kl-content-trend" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor="var(--k-chart-visitors, #8a84d8)"
              stopOpacity="0.25"
            />
            <stop
              offset="100%"
              stopColor="var(--k-chart-visitors, #8a84d8)"
              stopOpacity="0"
            />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#kl-content-trend)" />
        <path
          d={line}
          fill="none"
          stroke="var(--k-chart-visitors, #8a84d8)"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
