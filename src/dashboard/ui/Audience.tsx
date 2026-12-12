import { useMemo, useState } from "react";
import {
  Avatar,
  BrowserIcon,
  DeviceIcon,
  Flag,
  OSIcon,
  SourceIcon,
} from "../components/Icons";
import { Icon } from "../components/NavIcons";
import { qs } from "../lib/api";
import { useDash } from "../lib/context";
import { countryName, fmtAgo, fmtNumber, shortId } from "../lib/format";
import { useApi } from "../lib/useApi";
import { SiteFrame } from "./SiteFrame";

interface VisitorRow {
  visitor_id: string;
  name: string | null;
  email: string | null;
  country: string | null;
  city: string | null;
  device: string | null;
  os: string | null;
  browser: string | null;
  source: string | null;
  referrer_domain?: string | null;
  sessions: number;
  pageviews: number;
  duration: number;
  spent: number;
  last_seen: number;
}

type Segment = "all" | "customers" | "identified" | "online" | "returning";
type SortKey = "last_seen" | "sessions" | "pageviews" | "spent";

const PAGE_SIZE = 25;

export function Audience({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame siteId={siteId} active="audience" demoMode={demoMode}>
      <AudienceBody />
    </SiteFrame>
  );
}

function AudienceBody() {
  const { apiBase, q, reloadKey, money, openVisitor } = useDash();
  const [segment, setSegment] = useState<Segment>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("last_seen");
  const [page, setPage] = useState(1);

  const { data } = useApi<VisitorRow[]>(
    `${apiBase}/visitors?${qs(q)}`,
    reloadKey,
  );
  const visitors = data ?? [];
  const fiveMinAgo = Date.now() - 5 * 60_000;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return visitors
      .filter((v) => {
        if (segment === "customers" && !(v.spent > 0)) return false;
        if (segment === "identified" && !v.email && !v.name) return false;
        if (segment === "online" && v.last_seen < fiveMinAgo) return false;
        if (segment === "returning" && v.sessions < 2) return false;
        if (!query) return true;
        return [
          v.name,
          v.email,
          v.city,
          countryName(v.country),
          v.source,
          v.visitor_id,
          v.browser,
          v.os,
        ]
          .filter(Boolean)
          .some((s) => String(s).toLowerCase().includes(query));
      })
      .sort((a, b) => (b[sortBy] ?? 0) - (a[sortBy] ?? 0));
  }, [visitors, segment, search, sortBy, fiveMinAgo]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const segments: { key: Segment; label: string }[] = [
    { key: "all", label: "All" },
    { key: "customers", label: "Customers" },
    { key: "identified", label: "Identified" },
    { key: "online", label: "Online" },
    { key: "returning", label: "Returning" },
  ];

  const sortLabels: Record<SortKey, string> = {
    last_seen: "Last seen",
    sessions: "Sessions",
    pageviews: "Pageviews",
    spent: "Revenue",
  };

  return (
    <section className="card overflow-hidden">
      {/* Top toolbar row inside card */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <div className="inline-flex flex-wrap rounded-full bg-stone-100 p-0.5 text-[12px]">
          {segments.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => {
                setSegment(s.key);
                setPage(1);
              }}
              className={`rounded-full px-3 py-1 font-medium transition ${
                segment === s.key
                  ? "bg-[var(--k-card-hover)] text-ink"
                  : "text-stone-400 hover:text-ink"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center">
            <Icon
              name="search"
              size={14}
              className="pointer-events-none absolute left-3 text-stone-400"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search visitors"
              aria-label="Search visitors"
              className="h-8 w-52 rounded-full border border-stone-200 bg-stone-50 pl-8 pr-3 text-[12.5px] text-ink outline-none transition placeholder:text-stone-400 focus:border-stone-300"
            />
          </div>

          <label className="relative flex h-8 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 text-[12px] text-stone-400">
            <span>Sort</span>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortKey);
                setPage(1);
              }}
              className="cursor-pointer appearance-none bg-transparent pr-1 font-medium text-ink outline-none"
              aria-label="Sort visitors"
            >
              {(Object.keys(sortLabels) as SortKey[]).map((k) => (
                <option key={k} value={k}>
                  {sortLabels[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Table */}
      {!data ? (
        <div className="space-y-2 px-5 pb-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-xl bg-stone-100/80"
            />
          ))}
        </div>
      ) : !rows.length ? (
        <p className="py-16 text-center text-sm text-stone-400">
          No visitors match this filter.
        </p>
      ) : (
        <div className="overflow-x-auto px-4 sm:px-5">
          <table className="w-full min-w-[780px] text-[13px]">
            <thead>
              <tr className="text-left text-[11.5px] text-stone-400">
                <th className="pb-2.5 pl-1 pr-4 font-medium">Visitor</th>
                <th className="pb-2.5 pr-4 font-medium">Location</th>
                <th className="pb-2.5 pr-4 font-medium">First source</th>
                <th className="pb-2.5 pr-4 font-medium">Device</th>
                <th className="pb-2.5 pr-4 text-right font-medium">Sessions</th>
                <th className="pb-2.5 pr-4 text-right font-medium">Pageviews</th>
                <th className="pb-2.5 pr-4 text-right font-medium">Revenue</th>
                <th className="pb-2.5 pr-1 text-right font-medium">Last seen</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr
                  key={v.visitor_id}
                  onClick={() => openVisitor(v.visitor_id)}
                  className="cursor-pointer transition hover:bg-stone-100/60"
                >
                  <td className="py-2.5 pl-1 pr-4 align-middle">
                    <div className="flex items-center gap-3">
                      <Avatar
                        id={v.visitor_id}
                        size={34}
                        className="shrink-0 rounded-full"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-ink">
                          {v.name || v.email || `Visitor ${shortId(v.visitor_id)}`}
                        </div>
                        {v.email && (
                          <div className="truncate text-[11.5px] text-stone-400">
                            {v.email}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-4 align-middle">
                    <span className="inline-flex items-center gap-2 text-ink">
                      <Flag cc={v.country} size={13} />
                      <span>{v.city || countryName(v.country)}</span>
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-4 align-middle">
                    <span className="inline-flex items-center gap-2 text-ink">
                      <SourceIcon
                        source={v.source}
                        domain={v.referrer_domain}
                        size={15}
                      />
                      <span>{v.source ?? "Direct"}</span>
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-4 align-middle">
                    <span className="inline-flex items-center gap-2 text-stone-400">
                      <DeviceIcon name={v.device} size={14} />
                      <BrowserIcon name={v.browser} size={14} />
                      <OSIcon name={v.os} size={14} />
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-4 text-right align-middle font-medium tabular-nums text-ink">
                    {fmtNumber(v.sessions)}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-4 text-right align-middle font-medium tabular-nums text-ink">
                    {fmtNumber(v.pageviews)}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-4 text-right align-middle tabular-nums text-ink">
                    {v.spent > 0 ? (
                      <span className="font-semibold text-revenue">
                        {money(v.spent)}
                      </span>
                    ) : (
                      <span className="text-stone-400">–</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-1 text-right align-middle text-[12px] tabular-nums text-stone-400">
                    {fmtAgo(Date.now() - v.last_seen)} ago
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {filtered.length > PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-[12px] text-stone-400">
          <span>
            {(safePage - 1) * PAGE_SIZE + 1} to{" "}
            {Math.min(safePage * PAGE_SIZE, filtered.length)} of{" "}
            {fmtNumber(filtered.length)}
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
            {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
              const pNum =
                totalPages <= 5
                  ? i + 1
                  : Math.max(1, Math.min(totalPages - 4, safePage - 2)) + i;
              return (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => setPage(pNum)}
                  className={`flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-[12px] tabular-nums transition ${
                    safePage === pNum
                      ? "bg-[var(--k-card-hover)] font-semibold text-ink"
                      : "text-stone-400 hover:bg-stone-100 hover:text-ink"
                  }`}
                >
                  {pNum}
                </button>
              );
            })}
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
  );
}
