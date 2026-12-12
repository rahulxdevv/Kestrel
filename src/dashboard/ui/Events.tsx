import { useMemo, useState } from "react";
import { Icon } from "../components/NavIcons";
import { qs, type BreakdownRow } from "../lib/api";
import { useDash } from "../lib/context";
import { fmtNumber, fmtPct } from "../lib/format";
import { useApi } from "../lib/useApi";
import { SiteFrame } from "./SiteFrame";
import { Sparkline } from "./charts";

interface EventRow {
  label: string;
  count: number;
  visitors: number;
}

type CodeTab = "html" | "js" | "revenue";

export function Events({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame siteId={siteId} active="events" demoMode={demoMode}>
      <EventsBody />
    </SiteFrame>
  );
}

function EventsBody() {
  const { overview, apiBase, q, reloadKey, money, addFilter, readOnly } =
    useDash();
  const [search, setSearch] = useState("");
  const [codeTab, setCodeTab] = useState<CodeTab>("html");
  const [guideOpen, setGuideOpen] = useState(true);
  const [copied, setCopied] = useState(false);

  const { data: eventsData } = useApi<EventRow[]>(
    `${apiBase}/events?${qs(q, { limit: 50 })}`,
    reloadKey,
  );
  const { data: goalsData } = useApi<BreakdownRow[]>(
    `${apiBase}/breakdown?${qs(q, { dim: "goal" })}`,
    reloadKey,
  );

  const visitors = overview?.current.visitors ?? 0;
  const sparkBase = useMemo(
    () => (overview?.series ?? []).map((s) => s.visitors),
    [overview?.series],
  );

  const goals = useMemo(
    () =>
      [...(goalsData ?? [])]
        .filter((g) => g.label)
        .sort((a, b) => b.visitors - a.visitors),
    [goalsData],
  );

  const goalMap = useMemo(() => {
    const m = new Map<string, BreakdownRow>();
    for (const g of goals) {
      if (g.label) m.set(g.label, g);
    }
    return m;
  }, [goals]);

  const events = useMemo(() => {
    const list = eventsData ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return list;
    return list.filter((e) => e.label.toLowerCase().includes(term));
  }, [eventsData, search]);

  const snippets: Record<CodeTab, string> = {
    html: `<!-- A click on the element, or anything inside it, sends the event. -->
<button data-kestrel-goal="signup">
  Start free trial
</button>`,
    js: `// Trigger an event from anywhere in your app.
window.kestrel('goal', 'signup', { plan: 'pro' });`,
    revenue: `// Attribute revenue to a visitor via payment webhooks
// (Stripe, Dodo Payments, Polar, or Razorpay) in Site Settings.`,
  };

  function copyCode() {
    navigator.clipboard?.writeText(snippets[codeTab]).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="space-y-5">
      {/* 1. Goals 3-column card grid */}
      <section className="space-y-3">
        <div>
          <h2 className="text-[16px] font-semibold tracking-tight text-ink">
            Goals
          </h2>
          <p className="mt-0.5 text-[12.5px] text-stone-500">
            The events and page visits that count as a conversion.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {goals.slice(0, 5).map((g) => {
            const conv = visitors > 0 ? g.visitors / visitors : 0;
            const completions = g.pageviews ?? g.visitors;
            return (
              <button
                key={g.label}
                type="button"
                disabled={readOnly}
                onClick={() => !readOnly && g.label && addFilter("goal", g.label)}
                className="card flex flex-col justify-between p-4 text-left transition hover:border-stone-300"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[14px] font-semibold text-ink">
                      {g.label}
                    </span>
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] text-stone-400">
                    <Icon name="target" size={11} />
                    <span className="truncate">{g.label}</span>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <div>
                      <div className="text-[24px] font-semibold leading-none tabular-nums text-ink">
                        {fmtPct(conv, conv >= 0.1 ? 0 : 1)}
                      </div>
                      <div className="mt-1 text-[11px] text-stone-400">
                        of visitors converted
                      </div>
                    </div>
                    {sparkBase.length > 1 && (
                      <div className="w-24 shrink-0">
                        <Sparkline
                          values={sparkBase}
                          color="var(--k-rust)"
                          height={28}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <div className="text-stone-400">Completions</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-ink">
                      {fmtNumber(completions)}
                    </div>
                  </div>
                  <div>
                    <div className="text-stone-400">Visitors</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-ink">
                      {fmtNumber(g.visitors)}
                    </div>
                  </div>
                  <div>
                    <div className="text-stone-400">Revenue</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-ink">
                      {g.revenue > 0 ? money(g.revenue, true) : "–"}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}

          {/* Add goal card */}
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="flex min-h-[168px] flex-col items-center justify-center rounded-xl border border-dashed border-stone-200 p-4 text-center transition hover:border-stone-300 hover:bg-stone-100/60"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-400">
              <Icon name="plus" size={16} />
            </span>
            <span className="mt-2.5 text-[13px] font-semibold text-ink">
              Track another goal
            </span>
            <span className="mt-1 max-w-[180px] text-[11.5px] text-stone-400">
              Add a data attribute or one line of JavaScript below.
            </span>
          </button>
        </div>
      </section>

      {/* 2. Events Table */}
      <section className="card overflow-hidden p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[16px] font-semibold tracking-tight text-ink">
                Events
              </h2>
              <span className="text-[12.5px] font-medium tabular-nums text-stone-400">
                {eventsData?.length ?? 0}
              </span>
            </div>
            <p className="mt-0.5 text-[12.5px] text-stone-500">
              Custom events sent from your site in this range.
              {!readOnly ? " Select one to filter the dashboard." : ""}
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
              placeholder={`Search ${eventsData?.length ?? 0} events`}
              className="h-8 w-52 rounded-full border border-stone-200 bg-stone-50 pl-8 pr-3 text-[12.5px] text-ink outline-none transition placeholder:text-stone-400 focus:border-stone-300"
            />
          </div>
        </div>

        {!events.length ? (
          <p className="py-12 text-center text-sm text-stone-400">
            No matching custom events in this period.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead>
                <tr className="text-left text-[11.5px] text-stone-400">
                  <th className="pb-2.5 pr-4 font-medium">Event</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Count</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Visitors</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Conv.</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Revenue</th>
                  <th className="w-28 pb-2.5 text-right font-medium">Trend</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => {
                  const g = goalMap.get(e.label);
                  const conv = visitors > 0 ? e.visitors / visitors : 0;
                  return (
                    <tr
                      key={e.label}
                      onClick={() => !readOnly && addFilter("goal", e.label)}
                      className={`transition ${!readOnly ? "cursor-pointer hover:bg-stone-100/60" : ""}`}
                    >
                      <td className="py-2.5 pr-4 align-middle">
                        <span className="inline-flex items-center gap-2 font-mono text-[12.5px] font-medium text-ink">
                          <Icon
                            name="chevronRight"
                            size={12}
                            className="text-stone-400"
                          />
                          {e.label}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-right align-middle font-semibold tabular-nums text-ink">
                        {fmtNumber(e.count)}
                      </td>
                      <td className="py-2.5 pr-4 text-right align-middle tabular-nums text-stone-400">
                        {fmtNumber(e.visitors)}
                      </td>
                      <td className="py-2.5 pr-4 text-right align-middle tabular-nums text-emerald-700">
                        {visitors > 0 ? fmtPct(conv, 1) : "–"}
                      </td>
                      <td className="py-2.5 pr-4 text-right align-middle font-medium tabular-nums text-ink">
                        {g && g.revenue > 0 ? money(g.revenue, true) : "–"}
                      </td>
                      <td className="py-2.5 text-right align-middle">
                        {sparkBase.length > 1 && (
                          <div className="ml-auto w-24">
                            <Sparkline
                              values={sparkBase}
                              color="var(--k-muted)"
                              height={22}
                            />
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. How to track events collapsible snippet card */}
      <section className="card overflow-hidden">
        <button
          type="button"
          onClick={() => setGuideOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-stone-100/60"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-100 font-mono text-[12px] text-stone-400">
              &lt;/&gt;
            </span>
            <div>
              <div className="text-[14px] font-semibold text-ink">
                How to track events
              </div>
              <div className="text-[12px] text-stone-400">
                An attribute on an element, or one line of JavaScript.
              </div>
            </div>
          </div>
          <Icon
            name={guideOpen ? "chevronDown" : "chevronRight"}
            size={15}
            className="text-stone-400"
          />
        </button>

        {guideOpen && (
          <div className="px-5 pb-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="inline-flex rounded-full bg-stone-100 p-0.5 text-[11.5px]">
                {(
                  [
                    { key: "html", label: "HTML" },
                    { key: "js", label: "JavaScript" },
                    { key: "revenue", label: "Revenue" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setCodeTab(t.key)}
                    className={`rounded-full px-3 py-1 font-medium transition ${
                      codeTab === t.key
                        ? "bg-[var(--k-card-hover)] text-ink"
                        : "text-stone-400 hover:text-ink"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={copyCode}
                className="flex h-7 items-center gap-1.5 rounded-full border border-stone-200 px-2.5 text-[11.5px] text-stone-400 transition hover:bg-stone-100 hover:text-ink"
              >
                <Icon name={copied ? "check" : "copy"} size={12} />
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="code">{snippets[codeTab]}</pre>
            <p className="mt-2.5 text-[12px] text-stone-400">
              Use the same name each time an action happens, like{" "}
              <code className="rounded bg-stone-100 px-1 text-ink">signup</code>.
              It automatically appears in Goals and Funnels above.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
