import { useCallback, useMemo, useState, type ReactNode } from "react";
import { qs, type Overview, type Site } from "../lib/api";
import { DashContext, type Dash } from "../lib/context";
import { fmtMoney } from "../lib/format";
import { navigate } from "../lib/router";
import { useApi } from "../lib/useApi";
import { useQueryState } from "../lib/useQueryState";
import { Icon } from "../components/NavIcons";
import { renderLabel } from "../components/Panel";
import { Toolbar } from "../components/Toolbar";
import { VisitorModal } from "../components/VisitorModal";
import { Shell, type Page } from "./Shell";

const FILTER_LABELS: Record<string, { label: string; dim: string }> = {
  channel: { label: "Channel", dim: "channel" },
  source: { label: "Referrer", dim: "source" },
  utm_campaign: { label: "Campaign", dim: "campaign" },
  utm_term: { label: "Keyword", dim: "keyword" },
  utm_source: { label: "UTM source", dim: "utm_source" },
  utm_medium: { label: "UTM medium", dim: "utm_medium" },
  ref: { label: "Ref", dim: "ref" },
  country: { label: "Country", dim: "country" },
  region: { label: "Region", dim: "region" },
  city: { label: "City", dim: "city" },
  browser: { label: "Browser", dim: "browser" },
  os: { label: "OS", dim: "os" },
  device: { label: "Device", dim: "device" },
  page: { label: "Visited page", dim: "page" },
  entry_page: { label: "Entry page", dim: "entry_page" },
  hostname: { label: "Hostname", dim: "hostname" },
  goal: { label: "Completed goal", dim: "goal" },
};

export function SiteFrame({
  siteId,
  active,
  demoMode = false,
  withOverview = true,
  children,
}: {
  siteId: string;
  active: Page;
  demoMode?: boolean;
  withOverview?: boolean;
  children: ReactNode;
}) {
  const [q, update] = useQueryState();
  const [reloadKey, setReloadKey] = useState(0);
  const [visitor, setVisitor] = useState<string | null>(null);
  const { data: sites } = useApi<Site[]>("/api/sites");
  const site = sites?.find((s) => s.id === siteId);
  const apiBase = `/api/sites/${siteId}`;
  const { data: overview, loading } = useApi<Overview>(
    withOverview && site ? `${apiBase}/overview?${qs(q)}` : null,
    reloadKey,
  );

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);
  const addFilter = useCallback(
    (key: string, value: string) =>
      update({ filters: { ...q.filters, [key]: value } }),
    [q.filters, update],
  );
  const removeFilter = (key: string) => {
    const { [key]: _drop, ...rest } = q.filters;
    update({ filters: rest });
  };

  const dash: Dash | null = useMemo(() => {
    if (!site) return null;
    const decimals = overview?.decimals ?? 2;
    return {
      site,
      q,
      reloadKey,
      decimals,
      money: (minor, compact) =>
        fmtMoney(minor, site.currency, decimals, compact),
      addFilter,
      openVisitor: setVisitor,
      setGranularity: (g) => update({ granularity: g }),
      apiBase,
      readOnly: false,
      demoMode,
      refresh,
      overview: overview ?? null,
      overviewLoading: loading,
    };
  }, [
    site,
    q,
    reloadKey,
    overview,
    loading,
    addFilter,
    update,
    refresh,
    apiBase,
    demoMode,
  ]);

  if (sites && !site) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="card max-w-md p-8 text-center">
          <h1 className="text-lg font-semibold">Website not found</h1>
          <p className="mt-2 text-sm text-stone-500">
            It may have been deleted, or the link is from another Kestrel
            instance.
          </p>
          <button className="btn-dark mt-5" onClick={() => navigate("/")}>
            Back to websites
          </button>
        </div>
      </div>
    );
  }

  if (!dash) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-stone-200 border-t-ink" />
      </div>
    );
  }

  // Live and Health pages are unfiltered by design, so don't offer filters that would not apply.
  const unfiltered =
    active === "realtime" ||
    active === "performance" ||
    active === "errors" ||
    active === "uptime" ||
    active === "alerts";
  const filterKeys = unfiltered ? [] : Object.keys(q.filters);

  return (
    <DashContext.Provider value={dash}>
      <Shell
        site={site!}
        sites={sites!}
        active={active}
        online={site!.online ?? overview?.online ?? 0}
        demoMode={demoMode}
      >
        <div className="sticky top-0 z-20 -mx-3 mb-4 bg-paper/90 px-3 pb-3 pt-1 backdrop-blur sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6">
          <Toolbar
            site={site!}
            active={active}
            q={q}
            update={update}
            overview={overview}
            onRefresh={refresh}
            loading={loading}
            online={site!.online ?? overview?.online ?? 0}
            apiBase={apiBase}
            readOnly={demoMode}
          />

          {filterKeys.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {Object.entries(q.filters).map(([k, v]) => (
                <span
                  key={k}
                  className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white py-1 pl-3 pr-1 text-sm shadow-card transition hover:bg-stone-100"
                >
                  <span className="text-stone-500">
                    {FILTER_LABELS[k]?.label ?? k} is
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5 font-medium">
                    {renderLabel(FILTER_LABELS[k]?.dim ?? k, {
                      label: v || null,
                    })}
                  </span>
                  <button
                    className="rounded-lg p-1 text-stone-400 transition hover:bg-stone-100 hover:text-ink"
                    onClick={() => removeFilter(k)}
                    aria-label={`Remove ${FILTER_LABELS[k]?.label ?? k} filter`}
                  >
                    <Icon name="x" size={13} />
                  </button>
                </span>
              ))}
              <button
                className="text-sm text-stone-500 underline-offset-2 hover:underline"
                onClick={() => update({ filters: {} })}
              >
                Clear all
              </button>
            </div>
          )}
        </div>

        {children}
      </Shell>
      <VisitorModal
        key={visitor ?? "none"}
        visitorId={visitor}
        onClose={() => setVisitor(null)}
      />
    </DashContext.Provider>
  );
}
