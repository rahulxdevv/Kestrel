import { useMemo, useState, type MouseEvent } from "react";
import { DeviceIcon, Flag, SourceIcon } from "../components/Icons";
import { Icon } from "../components/NavIcons";
import { qs, type BreakdownRow } from "../lib/api";
import { useDash } from "../lib/context";
import {
  bucketLabel,
  countryName,
  fmtNumber,
  fmtPct,
} from "../lib/format";
import { useApi } from "../lib/useApi";
import { SiteFrame } from "./SiteFrame";
import { Delta } from "../components/Sparkline";

interface Payment {
  id: string;
  ts: number;
  amount: number;
  currency: string;
  renewal: number;
  visitor_id: string;
  name: string | null;
  email: string | null;
  country: string | null;
  source: string | null;
  channel: string | null;
  entry_page: string | null;
  visits: number;
}

type SourceTab = "channel" | "source" | "referrer";
type PaymentFilter = "all" | "new" | "renewals";

const PAGE_SIZE = 25;

export function Revenue({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame siteId={siteId} active="revenue" demoMode={demoMode}>
      <RevenueBody />
    </SiteFrame>
  );
}

function RevenueBody() {
  const { overview, money, apiBase, q, reloadKey, site, addFilter, readOnly } =
    useDash();
  const cur = overview?.current;
  const prev = overview?.previous;
  const series = overview?.series ?? [];
  const granularity = overview?.range.granularity ?? "day";

  const [sourceTab, setSourceTab] = useState<SourceTab>("channel");
  const [payFilter, setPayFilter] = useState<PaymentFilter>("all");
  const [page, setPage] = useState(1);

  const { data: paymentsData } = useApi<Payment[]>(
    `${apiBase}/customers?${qs(q)}`,
    reloadKey,
  );
  const { data: channelsData } = useApi<BreakdownRow[]>(
    `${apiBase}/breakdown?${qs(q, { dim: "channel" })}`,
    reloadKey,
  );
  const { data: sourcesData } = useApi<BreakdownRow[]>(
    `${apiBase}/breakdown?${qs(q, { dim: "source" })}`,
    reloadKey,
  );
  const { data: campaignsData } = useApi<BreakdownRow[]>(
    `${apiBase}/breakdown?${qs(q, { dim: "campaign" })}`,
    reloadKey,
  );
  const { data: entryPagesData } = useApi<BreakdownRow[]>(
    `${apiBase}/breakdown?${qs(q, { dim: "entry_page" })}`,
    reloadKey,
  );
  const { data: countriesData } = useApi<BreakdownRow[]>(
    `${apiBase}/breakdown?${qs(q, { dim: "country" })}`,
    reloadKey,
  );
  const { data: devicesData } = useApi<BreakdownRow[]>(
    `${apiBase}/breakdown?${qs(q, { dim: "device" })}`,
    reloadKey,
  );

  const payments = paymentsData ?? [];
  const channels = channelsData ?? [];
  const sources = sourcesData ?? [];
  const campaigns = campaignsData ?? [];
  const entryPages = entryPagesData ?? [];
  const countries = countriesData ?? [];
  const devices = devicesData ?? [];

  // Split new vs renewal revenue from real payments.
  const { newRevTotal, renewalRevTotal, newCount, renewalCount } = useMemo(() => {
    let nr = 0;
    let rr = 0;
    let nc = 0;
    let rc = 0;
    for (const p of payments) {
      if (p.renewal) {
        rr += p.amount;
        rc++;
      } else {
        nr += p.amount;
        nc++;
      }
    }
    return { newRevTotal: nr, renewalRevTotal: rr, newCount: nc, renewalCount: rc };
  }, [payments]);

  // Estimate per-bucket renewal ratio from real payments (honest fallback to 0/100%).
  const renewalShare = useMemo(() => {
    const sum = newRevTotal + renewalRevTotal;
    return sum > 0 ? renewalRevTotal / sum : 0;
  }, [newRevTotal, renewalRevTotal]);

  const totalRev = cur?.revenue ?? newRevTotal + renewalRevTotal;
  const displayNewRev = payments.length ? newRevTotal : totalRev;
  const displayRenewalRev = payments.length ? renewalRevTotal : 0;

  // Top highlight callouts.
  const topSourceByRev = useMemo(
    () => [...sources].sort((a, b) => b.revenue - a.revenue)[0],
    [sources],
  );
  const bestPerVisitor = useMemo(() => {
    const eligible = sources.filter((r) => r.visitors >= 10 && r.revenue > 0);
    return eligible.sort(
      (a, b) => b.revenue / Math.max(1, b.visitors) - a.revenue / Math.max(1, a.visitors),
    )[0];
  }, [sources]);
  const topCampaign = useMemo(
    () =>
      [...campaigns]
        .filter((r) => r.label && r.revenue > 0)
        .sort((a, b) => b.revenue - a.revenue)[0],
    [campaigns],
  );
  const topLanding = useMemo(
    () => [...entryPages].sort((a, b) => b.revenue - a.revenue)[0],
    [entryPages],
  );

  // Source table rows by active tab.
  const activeSourceRows = useMemo(() => {
    const list =
      sourceTab === "channel"
        ? channels
        : sourceTab === "source"
          ? sources
          : sources.filter((r) => r.label && r.label !== "Direct/None");
    return [...list].sort((a, b) => b.revenue - a.revenue || b.visitors - a.visitors);
  }, [sourceTab, channels, sources]);

  const sortedCampaigns = useMemo(
    () =>
      [...campaigns]
        .filter((r) => r.label)
        .sort((a, b) => b.revenue - a.revenue || b.visitors - a.visitors),
    [campaigns],
  );
  const sortedLanding = useMemo(
    () => [...entryPages].sort((a, b) => b.revenue - a.revenue),
    [entryPages],
  );
  const sortedCountries = useMemo(
    () => [...countries].sort((a, b) => b.revenue - a.revenue),
    [countries],
  );
  const sortedDevices = useMemo(
    () => [...devices].sort((a, b) => b.revenue - a.revenue),
    [devices],
  );

  // Visits-before-paying distribution from real payments.
  const visitsBuckets = useMemo(() => {
    const labels = ["1 session", "2 sessions", "3 sessions", "4 sessions", "5 or more"];
    const counts = [0, 0, 0, 0, 0];
    for (const p of payments) {
      if (p.renewal) continue;
      const idx = p.visits <= 1 ? 0 : p.visits === 2 ? 1 : p.visits === 3 ? 2 : p.visits === 4 ? 3 : 4;
      counts[idx]++;
    }
    const total = counts.reduce((a, b) => a + b, 0) || 1;
    return labels.map((label, i) => ({
      label,
      count: counts[i],
      share: counts[i] / total,
    }));
  }, [payments]);

  // Top sources by conversion rate.
  const convBySource = useMemo(() => {
    return [...sources]
      .filter((r) => r.visitors >= 5 && r.customers > 0)
      .sort((a, b) => b.customers - a.customers)
      .slice(0, 6);
  }, [sources]);

  // Filtered + paginated payments.
  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (payFilter === "new") return !p.renewal;
      if (payFilter === "renewals") return !!p.renewal;
      return true;
    });
  }, [payments, payFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredPayments.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const avgOrder = cur && cur.payments ? cur.revenue / cur.payments : 0;
  const avgRpv = cur?.revenuePerVisitor ?? 0;

  return (
    <div className="space-y-5">
      {/* 1. Unified Hero KPI Grid + Stacked Revenue Chart */}
      <section className="card overflow-hidden">
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 p-5 sm:p-6 lg:grid-cols-4">
          <HeroStat
            label="Revenue"
            dot="var(--k-chart-revenue, #8f8cf5)"
            value={cur ? money(cur.revenue, true) : "–"}
            current={cur?.revenue}
            previous={prev?.revenue}
          />
          <HeroStat
            label="New revenue"
            value={money(displayNewRev, true)}
            hint={newCount ? `${fmtNumber(newCount)} payments` : undefined}
          />
          <HeroStat
            label="Renewals"
            value={money(displayRenewalRev, true)}
            hint={renewalCount ? `${fmtNumber(renewalCount)} renewals` : undefined}
          />
          <HeroStat
            label="Payments"
            value={cur ? fmtNumber(cur.payments) : "–"}
            current={cur?.payments}
            previous={prev?.payments}
          />
          <HeroStat
            label="Customers"
            value={cur ? fmtNumber(cur.customers) : "–"}
            current={cur?.customers}
            previous={prev?.customers}
          />
          <HeroStat
            label="Average order"
            value={avgOrder ? money(avgOrder) : "–"}
          />
          <HeroStat
            label="Revenue per visitor"
            value={cur ? money(cur.revenuePerVisitor) : "–"}
            current={cur?.revenuePerVisitor}
            previous={prev?.revenuePerVisitor}
          />
          <HeroStat
            label="Conversion rate"
            value={cur ? fmtPct(cur.conversionRate, 1) : "–"}
            current={cur?.conversionRate}
            previous={prev?.conversionRate}
          />
        </div>

        <div className="px-5 pb-5 sm:px-6">
          <StackedRevenueChart
            series={series}
            granularity={granularity}
            renewalShare={renewalShare}
            newTotal={displayNewRev}
            renewalTotal={displayRenewalRev}
            previousTotal={prev?.revenue ?? 0}
            money={money}
          />
        </div>
      </section>

      {/* 2. Highlight Callout Row */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <HighlightCard
          title="Earns the most"
          icon={
            topSourceByRev ? (
              <SourceIcon source={topSourceByRev.label} size={18} />
            ) : null
          }
          label={topSourceByRev?.label ?? "Direct"}
          sub={
            topSourceByRev && totalRev > 0
              ? `${money(topSourceByRev.revenue, true)}, ${fmtPct(topSourceByRev.revenue / totalRev, 0)} of revenue`
              : "No revenue yet"
          }
        />
        <HighlightCard
          title="Pays best per visitor"
          icon={
            bestPerVisitor ? (
              <SourceIcon source={bestPerVisitor.label} size={18} />
            ) : null
          }
          label={bestPerVisitor?.label ?? "–"}
          sub={
            bestPerVisitor
              ? `${money(bestPerVisitor.revenue / Math.max(1, bestPerVisitor.visitors))} per visitor${
                  avgRpv > 0
                    ? `, ${(bestPerVisitor.revenue / Math.max(1, bestPerVisitor.visitors) / avgRpv).toFixed(1)}× avg`
                    : ""
                }`
              : "Not enough traffic yet"
          }
        />
        <HighlightCard
          title="Top campaign"
          icon={<Icon name="tag" size={16} className="text-stone-400" />}
          label={topCampaign?.label ?? "No campaigns"}
          sub={
            topCampaign && totalRev > 0
              ? `${money(topCampaign.revenue, true)}, ${fmtPct(topCampaign.revenue / totalRev, 1)} of revenue`
              : "Add utm_campaign tags to track"
          }
        />
        <HighlightCard
          title="Top landing page"
          icon={<Icon name="file" size={16} className="text-stone-400" />}
          label={topLanding?.label ?? "/"}
          sub={
            topLanding && totalRev > 0
              ? `${money(topLanding.revenue, true)}, ${fmtPct(topLanding.revenue / totalRev, 0)} of revenue`
              : "No revenue yet"
          }
        />
      </div>

      {/* 3. Where the revenue comes from */}
      <div className="space-y-4 pt-1">
        <div>
          <h2 className="text-[16px] font-semibold tracking-tight text-ink">
            Where the revenue comes from
          </h2>
          <p className="mt-0.5 text-[12.5px] text-stone-500">
            First-touch attribution: a payment counts for the source, campaign and
            page of the customer&apos;s first visit.
            {!readOnly ? " Select a row to filter the whole dashboard." : ""}
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <BreakdownCard
            title="Sources"
            icon="compare"
            countLabel={`${activeSourceRows.length} ${sourceTab === "channel" ? "channels" : "sources"}`}
            showVisitors
            tabs={
              <div className="inline-flex rounded-full bg-stone-100 p-0.5 text-[11.5px]">
                {(
                  [
                    { key: "channel", label: "Channel" },
                    { key: "source", label: "Source" },
                    { key: "referrer", label: "Referrer" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSourceTab(tab.key)}
                    className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                      sourceTab === tab.key
                        ? "bg-[var(--k-card-hover)] text-ink"
                        : "text-stone-400 hover:text-ink"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            }
            rows={activeSourceRows.slice(0, 5).map((r) => ({
              key: r.label ?? "direct",
              label: r.label ?? "Direct",
              icon:
                sourceTab === "channel" ? (
                  <Icon name="search" size={14} className="text-stone-400" />
                ) : (
                  <SourceIcon source={r.label} domain={r.extra} size={15} />
                ),
              revenue: r.revenue,
              visitors: r.visitors,
              onClick:
                !readOnly && r.label
                  ? () => addFilter(sourceTab === "channel" ? "channel" : "source", r.label!)
                  : undefined,
            }))}
            money={money}
          />

          <BreakdownCard
            title="Campaigns"
            icon="tag"
            countLabel={`${sortedCampaigns.length} campaigns`}
            showVisitors
            rows={sortedCampaigns.slice(0, 5).map((r) => ({
              key: r.label ?? "c",
              label: r.label ?? "(none)",
              revenue: r.revenue,
              visitors: r.visitors,
              onClick:
                !readOnly && r.label
                  ? () => addFilter("utm_campaign", r.label!)
                  : undefined,
            }))}
            money={money}
            empty="No campaign-tagged revenue in this period."
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <BreakdownCard
            title="Landing pages"
            icon="file"
            countLabel={`${sortedLanding.length} landing pages`}
            rows={sortedLanding.slice(0, 5).map((r) => ({
              key: r.label ?? "/",
              label: r.label ?? "/",
              revenue: r.revenue,
              visitors: r.visitors,
              onClick:
                !readOnly && r.label
                  ? () => addFilter("entry_page", r.label!)
                  : undefined,
            }))}
            money={money}
          />
          <BreakdownCard
            title="Countries"
            icon="globe"
            countLabel={`${sortedCountries.length} countries`}
            rows={sortedCountries.slice(0, 5).map((r) => ({
              key: r.label ?? "xx",
              label: countryName(r.label),
              icon: <Flag cc={r.label} size={13} />,
              revenue: r.revenue,
              visitors: r.visitors,
              onClick:
                !readOnly && r.label
                  ? () => addFilter("country", r.label!)
                  : undefined,
            }))}
            money={money}
          />
          <BreakdownCard
            title="Devices"
            icon="monitor"
            countLabel="Device details"
            rows={sortedDevices.slice(0, 5).map((r) => ({
              key: r.label ?? "d",
              label: r.label ?? "Unknown",
              icon: <DeviceIcon name={r.label} size={14} />,
              revenue: r.revenue,
              visitors: r.visitors,
              onClick:
                !readOnly && r.label
                  ? () => addFilter("device", r.label!)
                  : undefined,
            }))}
            money={money}
          />
        </div>
      </div>

      {/* 4. Time to convert */}
      <div className="space-y-4 pt-1">
        <div>
          <h2 className="text-[16px] font-semibold tracking-tight text-ink">
            Time to convert
          </h2>
          <p className="mt-0.5 text-[12.5px] text-stone-500">
            Sessions before first payment across {fmtNumber(newCount || payments.length)}{" "}
            first payments, plus top converting sources.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-4">
            <div className="mb-3 flex items-center justify-between text-[12px] text-stone-400">
              <span>Visits before paying</span>
              <span className="flex items-center gap-6">
                <span>Customers</span>
                <span className="w-10 text-right">Share</span>
              </span>
            </div>
            <div className="space-y-1.5">
              {visitsBuckets.map((b) => (
                <div
                  key={b.label}
                  className="relative flex h-8 items-center overflow-hidden rounded-lg px-3 text-[13px]"
                >
                  <div
                    className="absolute inset-y-0 left-0 rounded-lg bg-stone-100"
                    style={{ width: `${Math.max(b.count ? 6 : 0, b.share * 100)}%` }}
                  />
                  <span className="relative flex-1 font-medium text-ink">
                    {b.label}
                  </span>
                  <span className="relative w-16 text-right tabular-nums text-ink">
                    {fmtNumber(b.count)}
                  </span>
                  <span className="relative ml-4 w-10 text-right tabular-nums text-stone-400">
                    {fmtPct(b.share, 0)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-4">
            <div className="mb-3 flex items-center justify-between text-[12px] text-stone-400">
              <span>Conversion by source</span>
              <span className="flex items-center gap-6">
                <span>Customers</span>
                <span className="w-12 text-right">Rate</span>
              </span>
            </div>
            {convBySource.length === 0 ? (
              <p className="py-8 text-center text-[12.5px] text-stone-400">
                No converting sources in this period.
              </p>
            ) : (
              <div className="space-y-1.5">
                {convBySource.map((r) => {
                  const maxC = Math.max(1, ...convBySource.map((x) => x.customers));
                  const rate = r.visitors ? r.customers / r.visitors : 0;
                  return (
                    <div
                      key={r.label ?? "direct"}
                      className="relative flex h-8 items-center overflow-hidden rounded-lg px-3 text-[13px]"
                    >
                      <div
                        className="absolute inset-y-0 left-0 rounded-lg bg-stone-100"
                        style={{ width: `${Math.max(6, (r.customers / maxC) * 100)}%` }}
                      />
                      <span className="relative flex min-w-0 flex-1 items-center gap-2">
                        <SourceIcon source={r.label} domain={r.extra} size={15} />
                        <span className="truncate font-medium text-ink">
                          {r.label ?? "Direct"}
                        </span>
                      </span>
                      <span className="relative w-16 text-right tabular-nums text-ink">
                        {fmtNumber(r.customers)}
                      </span>
                      <span className="relative ml-4 w-12 text-right tabular-nums text-stone-400">
                        {fmtPct(rate, 1)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5. Payments table with segmented tabs + pagination */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-4">
          <div>
            <h2 className="text-[16px] font-semibold tracking-tight text-ink">
              Payments
            </h2>
            <p className="mt-0.5 text-[12.5px] text-stone-500">
              Every payment in this range, with the first visit that led to it.
            </p>
          </div>
          <div className="inline-flex rounded-full bg-stone-100 p-0.5 text-[11.5px]">
            {(
              [
                { key: "all", label: "All", count: payments.length },
                { key: "new", label: "New", count: newCount },
                { key: "renewals", label: "Renewals", count: renewalCount },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setPayFilter(tab.key);
                  setPage(1);
                }}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition ${
                  payFilter === tab.key
                    ? "bg-[var(--k-card-hover)] text-ink"
                    : "text-stone-400 hover:text-ink"
                }`}
              >
                <span>{tab.label}</span>
                <span className="tabular-nums opacity-75">
                  {fmtNumber(tab.count)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {!pageRows.length ? (
          <p className="py-10 text-center text-sm text-stone-400">
            No payments in this period.
          </p>
        ) : (
          <div className="overflow-x-auto px-5">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[11.5px] text-stone-400">
                  <th className="whitespace-nowrap pb-2.5 pr-4 font-medium">Time</th>
                  <th className="whitespace-nowrap pb-2.5 pr-4 font-medium">Amount</th>
                  <th className="whitespace-nowrap pb-2.5 pr-4 font-medium">Kind</th>
                  <th className="whitespace-nowrap pb-2.5 pr-4 font-medium">Customer</th>
                  <th className="whitespace-nowrap pb-2.5 pr-4 font-medium">First touch</th>
                  <th className="whitespace-nowrap pb-2.5 pr-4 font-medium">Landing page</th>
                  <th className="whitespace-nowrap pb-2.5 text-right font-medium">Visits</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((p) => {
                  const datePart = new Intl.DateTimeFormat("en", {
                    timeZone: site.timezone,
                    month: "short",
                    day: "numeric",
                  }).format(p.ts);
                  const timePart = new Intl.DateTimeFormat("en", {
                    timeZone: site.timezone,
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  }).format(p.ts);
                  return (
                    <tr
                      key={p.id}
                      className="transition hover:bg-stone-100/60"
                    >
                      <td className="whitespace-nowrap py-2.5 pr-4 align-middle">
                        <div className="font-medium text-ink">{datePart}</div>
                        <div className="text-[11px] tabular-nums text-stone-400">
                          {timePart}
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-4 align-middle font-semibold tabular-nums text-ink">
                        {money(p.amount)}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-4 align-middle">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            p.renewal
                              ? "bg-stone-100 text-stone-500"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {p.renewal ? "Renewal" : "New"}
                        </span>
                      </td>
                      <td className="max-w-[210px] py-2.5 pr-4 align-middle">
                        <div className="flex items-center gap-2">
                          <Flag cc={p.country} size={12} />
                          <span className="truncate font-medium text-ink">
                            {p.name || p.email || "Customer"}
                          </span>
                        </div>
                        {p.email && (
                          <div className="truncate pl-[26px] text-[11px] text-stone-400">
                            {p.email}
                          </div>
                        )}
                      </td>
                      <td className="max-w-[180px] py-2.5 pr-4 align-middle">
                        <div className="flex items-center gap-1.5">
                          <SourceIcon source={p.source} size={14} />
                          <span className="truncate font-medium text-ink">
                            {p.source ?? "Direct"}
                          </span>
                        </div>
                        <div className="truncate pl-[20px] text-[11px] text-stone-400">
                          {p.channel ?? "Direct"}
                        </div>
                      </td>
                      <td className="max-w-[180px] truncate py-2.5 pr-4 align-middle text-stone-400">
                        {p.entry_page ?? "/"}
                      </td>
                      <td className="whitespace-nowrap py-2.5 text-right align-middle text-[12px] tabular-nums text-stone-400">
                        {p.visits} {p.visits === 1 ? "session" : "sessions"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {filteredPayments.length > PAGE_SIZE && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-[12px] text-stone-400">
            <span>
              {(safePage - 1) * PAGE_SIZE + 1} to{" "}
              {Math.min(safePage * PAGE_SIZE, filteredPayments.length)} of{" "}
              {fmtNumber(filteredPayments.length)}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-ink disabled:opacity-30"
                aria-label="Previous page"
              >
                <Icon name="chevronLeft" size={14} />
              </button>
              <span className="px-2 tabular-nums text-ink">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-ink disabled:opacity-30"
                aria-label="Next page"
              >
                <Icon name="chevronRight" size={14} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function HeroStat({
  label,
  value,
  dot,
  current,
  previous,
  hint,
}: {
  label: string;
  value: string;
  dot?: string;
  current?: number;
  previous?: number;
  hint?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[12px] font-medium text-stone-500">
        {dot && (
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ background: dot }}
          />
        )}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-2">
        <span className="text-[28px] font-semibold leading-none tracking-tight tabular-nums text-ink">
          {value}
        </span>
        {current !== undefined && previous !== undefined && (
          <Delta current={current} previous={previous} compact />
        )}
        {hint && (
          <span className="text-[11px] text-stone-400">{hint}</span>
        )}
      </div>
    </div>
  );
}

function HighlightCard({
  title,
  icon,
  label,
  sub,
}: {
  title: string;
  icon?: React.ReactNode;
  label: string;
  sub: string;
}) {
  return (
    <div className="card p-4">
      <div className="text-[11.5px] font-medium text-stone-400">{title}</div>
      <div className="mt-2 flex items-center gap-2">
        {icon}
        <span className="truncate text-[16px] font-semibold text-ink">
          {label}
        </span>
      </div>
      <div className="mt-1 truncate text-[12px] text-stone-400">{sub}</div>
    </div>
  );
}

function BreakdownCard({
  title,
  icon,
  countLabel,
  tabs,
  rows,
  showVisitors = false,
  money,
  empty = "No revenue in this period.",
}: {
  title: string;
  icon: string;
  countLabel: string;
  tabs?: React.ReactNode;
  rows: {
    key: string;
    label: string;
    icon?: React.ReactNode;
    revenue: number;
    visitors: number;
    onClick?: () => void;
  }[];
  showVisitors?: boolean;
  money: (n: number, compact?: boolean) => string;
  empty?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.revenue));
  return (
    <div className="card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon name={icon} size={15} className="text-stone-400" />
          <h3 className="text-[14px] font-semibold text-ink">{title}</h3>
        </div>
        {tabs}
      </div>

      <div className="mb-2 flex items-center justify-between px-2 text-[11px] text-stone-400">
        <span>{countLabel}</span>
        <div className="flex items-center gap-5">
          <span className="w-16 text-right">Revenue</span>
          {showVisitors && <span className="w-14 text-right">Visitors</span>}
          <span className="w-14 text-right">Per visitor</span>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="py-6 text-center text-[12.5px] text-stone-400">{empty}</p>
      ) : (
        <div className="space-y-1">
          {rows.map((r) => {
            const rpv = r.visitors > 0 ? r.revenue / r.visitors : 0;
            return (
              <button
                key={r.key}
                type="button"
                disabled={!r.onClick}
                onClick={r.onClick}
                className={`relative flex h-8 w-full items-center overflow-hidden rounded-lg px-2 text-left text-[12.5px] transition ${
                  r.onClick ? "cursor-pointer hover:bg-stone-100/60" : "cursor-default"
                }`}
              >
                <div
                  className="absolute inset-y-0 left-0 rounded-lg bg-revenueSoft"
                  style={{
                    width: `${Math.max(r.revenue > 0 ? 8 : 0, (r.revenue / max) * 100)}%`,
                  }}
                />
                <span className="relative flex min-w-0 flex-1 items-center gap-2">
                  {r.icon}
                  <span className="truncate font-medium text-ink">
                    {r.label}
                  </span>
                </span>
                <span className="relative flex shrink-0 items-center gap-5 tabular-nums">
                  <span className="w-16 text-right font-semibold text-ink">
                    {money(r.revenue, true)}
                  </span>
                  {showVisitors && (
                    <span className="w-14 text-right text-stone-400">
                      {fmtNumber(r.visitors)}
                    </span>
                  )}
                  <span className="w-14 text-right text-stone-400">
                    {money(rpv)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Stacked indigo/violet revenue bars (renewals + new) with orange Visitors line. */
function StackedRevenueChart({
  series,
  granularity,
  renewalShare,
  newTotal,
  renewalTotal,
  previousTotal,
  money,
}: {
  series: { bucket: string; visitors: number; revenue: number }[];
  granularity: "hour" | "day" | "week" | "month";
  renewalShare: number;
  newTotal: number;
  renewalTotal: number;
  previousTotal: number;
  money: (n: number, compact?: boolean) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [showPrev, setShowPrev] = useState(true);
  const height = 270;

  const labels = useMemo(
    () => series.map((s) => bucketLabel(s.bucket, granularity, true)),
    [series, granularity],
  );

  const maxRev = Math.max(1, ...series.map((s) => s.revenue));
  const maxVis = Math.max(1, ...series.map((s) => s.visitors));
  const prevAvg = series.length ? previousTotal / series.length : 0;
  const revAxisMax = Math.max(maxRev, showPrev ? prevAvg : 0);

  const n = Math.max(1, series.length);
  const barW = 100 / n;
  const xAt = (i: number) => (i + 0.5) * barW;
  const yTop = 6;
  const yBase = 98;

  const visPath = useMemo(() => {
    if (!series.length) return "";
    const pts = series.map((s, i) => ({
      x: xAt(i),
      y: yBase - (s.visitors / maxVis) * (yBase - yTop),
    }));
    let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] ?? pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] ?? p2;
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
    }
    return d;
  }, [series, maxVis]);

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setHover(Math.round(frac * Math.max(0, series.length - 1)));
  };

  if (!series.length) {
    return (
      <div className="flex h-[220px] items-center justify-center text-sm text-stone-400">
        No data in this period.
      </div>
    );
  }

  const prevY =
    showPrev && prevAvg > 0
      ? yBase - (prevAvg / revAxisMax) * (yBase - yTop)
      : null;

  return (
    <div>
      {/* Legend row */}
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px]">
        <span className="flex items-center gap-1.5 text-stone-400">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: "var(--k-chart-revenue, #8f8cf5)" }}
          />
          <span>New revenue</span>
          <span className="font-semibold tabular-nums text-ink">
            {money(newTotal, true)}
          </span>
        </span>
        <span className="flex items-center gap-1.5 text-stone-400">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{
              background:
                "color-mix(in srgb, var(--k-chart-revenue, #8f8cf5) 55%, #1e1d1a)",
            }}
          />
          <span>Renewals</span>
          <span className="font-semibold tabular-nums text-ink">
            {money(renewalTotal, true)}
          </span>
        </span>
        {previousTotal > 0 && (
          <button
            type="button"
            onClick={() => setShowPrev((v) => !v)}
            className={`flex items-center gap-1.5 transition ${
              showPrev ? "text-stone-400" : "text-stone-400 opacity-45"
            }`}
          >
            <span className="w-3.5 border-t border-dotted border-stone-400" />
            <span>Previous period</span>
            <span className="font-semibold tabular-nums text-ink">
              {money(previousTotal, true)}
            </span>
          </button>
        )}
        <span className="flex items-center gap-1.5 text-stone-400">
          <span
            className="h-0.5 w-3.5 rounded"
            style={{ background: "var(--k-chart-visitors, #ff7a2e)" }}
          />
          <span>Visitors</span>
        </span>
      </div>

      {/* Plot with outside Y-axes */}
      <div className="flex items-stretch gap-2.5">
        <div
          className="flex shrink-0 flex-col justify-between pb-6 pt-0.5 text-right text-[10.5px] tabular-nums text-stone-400"
          style={{ height }}
        >
          <span>{money(revAxisMax, true)}</span>
          <span>{money(Math.round(revAxisMax / 2), true)}</span>
          <span>{money(0, true)}</span>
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
              {prevY !== null && (
                <line
                  x1="0"
                  y1={prevY}
                  x2="100"
                  y2={prevY}
                  stroke="var(--k-chart-crosshair, #6e6a64)"
                  strokeWidth="1.2"
                  strokeDasharray="2 3"
                  opacity="0.75"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {series.map((s, i) => {
                if (s.revenue <= 0) return null;
                const totalH = (s.revenue / revAxisMax) * (yBase - yTop);
                const renewH = totalH * renewalShare;
                const newH = totalH - renewH;
                const isHover = hover === i;
                return (
                  <g key={s.bucket} opacity={hover === null || isHover ? 1 : 0.65}>
                    {newH > 0 && (
                      <rect
                        x={xAt(i) - barW * 0.28}
                        y={yBase - totalH}
                        width={barW * 0.56}
                        height={newH}
                        rx={0.5}
                        fill="var(--k-chart-revenue, #8f8cf5)"
                      />
                    )}
                    {renewH > 0 && (
                      <rect
                        x={xAt(i) - barW * 0.28}
                        y={yBase - renewH}
                        width={barW * 0.56}
                        height={renewH}
                        fill="color-mix(in srgb, var(--k-chart-revenue, #8f8cf5) 55%, #1e1d1a)"
                      />
                    )}
                  </g>
                );
              })}
              {visPath && (
                <path
                  d={visPath}
                  fill="none"
                  stroke="var(--k-chart-visitors, #ff7a2e)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {hover !== null && (
                <line
                  x1={xAt(hover)}
                  y1={yTop}
                  x2={xAt(hover)}
                  y2={yBase}
                  stroke="var(--k-chart-crosshair, #6e6a64)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>

            {hover !== null && series[hover] && (
              <div
                className="pointer-events-none absolute top-2 z-20 w-[200px] rounded-xl border px-3.5 py-2.5 text-[12px] shadow-2xl backdrop-blur-md"
                style={{
                  left: `${Math.min(72, Math.max(2, xAt(hover) + 2))}%`,
                  borderColor: "var(--k-border-strong)",
                  background: "color-mix(in srgb, var(--k-card) 96%, transparent)",
                }}
              >
                <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-stone-400">
                  {labels[hover]}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-stone-400">Revenue</span>
                    <span className="font-semibold tabular-nums text-ink">
                      {money(series[hover].revenue)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-400">Visitors</span>
                    <span className="font-semibold tabular-nums text-ink">
                      {fmtNumber(series[hover].visitors)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="relative mt-2 h-[16px] text-[10.5px] tabular-nums text-stone-400">
            {labels.length > 0 && (
              <>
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
              </>
            )}
          </div>
        </div>

        <div
          className="flex shrink-0 flex-col justify-between pb-6 pt-0.5 text-left text-[10.5px] tabular-nums text-stone-400"
          style={{ height }}
        >
          <span>{fmtNumber(maxVis)}</span>
          <span>{fmtNumber(Math.round(maxVis / 2))}</span>
          <span>0</span>
        </div>
      </div>
    </div>
  );
}
