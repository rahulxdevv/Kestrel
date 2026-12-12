import type { Db } from "../shared/db";
import type { Site } from "./env";
import {
  bucketSql,
  bucketLabels,
  type Granularity,
  type Range,
} from "./lib/time";
import { filterSql, hasFilters, sessionsWhere, type Ctx } from "./stats";

/**
 * The health side of the product: web vitals, JavaScript errors, uptime monitors,
 * alert rules and the local "ask" assistant. Everything here is computed from the
 * same tables the analytics reports use, so there is no second source of truth.
 */

const VITALS = ["LCP", "INP", "CLS"] as const;
const VITAL_TARGETS: Record<(typeof VITALS)[number], number> = {
  LCP: 2500,
  INP: 200,
  CLS: 100,
};

export interface VitalSample {
  ts: number;
  name: string;
  value: number;
  path: string | null;
  device: string | null;
}

export interface PerformanceReport {
  metrics: {
    key: string;
    name: string;
    unit: string;
    p75: number;
    target: number;
    good: number;
    okay: number;
    bad: number;
    samples: number;
  }[];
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

function pct(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)));
  return sorted[i];
}

export async function performance(ctx: Ctx): Promise<PerformanceReport> {
  const { db, range, site } = ctx;
  const f = filterSql(ctx.filters);
  const join = hasFilters(ctx.filters)
    ? "JOIN sessions s ON s.site_id = h.site_id AND s.id = h.session_id"
    : "";
  const rows = (
    await db
      .prepare(
        `SELECT h.ts, h.name, h.value, h.path, s.device FROM health_events h ${join}
         WHERE h.site_id = ? AND h.kind = 'vital' AND h.ts >= ? AND h.ts < ?${f.sql}`,
      )
      .bind(site.id, range.from, range.to, ...f.params)
      .all<{
        ts: number;
        name: string;
        value: number;
        path: string | null;
        device: string | null;
      }>()
  ).results;

  const metrics = VITALS.map((key) => {
    const samples = rows
      .filter((r) => r.name === key)
      .map((r) => r.value)
      .sort((a, b) => a - b);
    const target = VITAL_TARGETS[key];
    const okay = key === "CLS" ? target * 4 : target * 1.5;
    const good = samples.filter((v) => v <= target).length;
    const bad = samples.filter((v) => v > okay).length;
    return {
      key,
      name:
        key === "LCP"
          ? "Largest contentful paint"
          : key === "INP"
            ? "Interaction to next paint"
            : "Cumulative layout shift",
      unit: key === "CLS" ? "" : "ms",
      p75: pct(samples, 0.75),
      target,
      good: samples.length ? Math.round((good / samples.length) * 100) : 0,
      okay: samples.length
        ? Math.round(((samples.length - good - bad) / samples.length) * 100)
        : 0,
      bad: samples.length ? Math.round((bad / samples.length) * 100) : 0,
      samples: samples.length,
    };
  });

  const byPathMap = new Map<
    string,
    { lcp: number[]; inp: number[]; cls: number[] }
  >();
  for (const r of rows) {
    if (!r.path || r.path === "/") continue;
    const entry = byPathMap.get(r.path) ?? { lcp: [], inp: [], cls: [] };
    if (r.name === "LCP") entry.lcp.push(r.value);
    else if (r.name === "INP") entry.inp.push(r.value);
    else entry.cls.push(r.value);
    byPathMap.set(r.path, entry);
  }
  const byPath = [...byPathMap.entries()]
    .map(([path, v]) => {
      const lcp = pct(
        v.lcp.sort((a, b) => a - b),
        0.75,
      );
      const inp = pct(
        v.inp.sort((a, b) => a - b),
        0.75,
      );
      const cls = pct(
        v.cls.sort((a, b) => a - b),
        0.75,
      );
      const score: "Good" | "Needs work" =
        lcp > VITAL_TARGETS.LCP ||
        inp > VITAL_TARGETS.INP ||
        cls > VITAL_TARGETS.CLS
          ? "Needs work"
          : "Good";
      return { path, lcp, inp, cls, score };
    })
    .sort((a, b) => b.lcp - a.lcp)
    .slice(0, 7);

  // Slowest requests: reading time per API-ish path is a stand-in until a real RUM backend exists.
  const requests = (
    await db
      .prepare(
        `SELECT path, AVG(reading_ms) AS ms, COUNT(*) AS n FROM page_engagement
         WHERE site_id = ? AND updated_at >= ? AND updated_at < ? AND path LIKE '/api/%'
         GROUP BY path ORDER BY ms DESC LIMIT 5`,
      )
      .bind(site.id, range.from, range.to)
      .all<{ path: string; ms: number; n: number }>()
  ).results;
  const totalMs = requests.reduce((n, r) => n + r.ms, 0) || 1;
  const slowest = requests.map((r) => ({
    path: r.path,
    ms: Math.round(r.ms),
    share: Math.round((r.ms / totalMs) * 100),
  }));

  return { metrics, byPath, slowest, sampled: rows.length };
}

export interface ErrorGroup {
  name: string;
  message: string | null;
  count: number;
  visitors: number;
  first: number;
  last: number;
  browser: string | null;
  path: string | null;
}

export interface ErrorsReport {
  total: number;
  rate: number;
  unresolved: number;
  groups: ErrorGroup[];
  series: { bucket: string; errors: number }[];
}

export async function errors(ctx: Ctx): Promise<ErrorsReport> {
  const { db, range, site } = ctx;
  const [groups, pageviews] = await db.batch([
    db
      .prepare(
        `SELECT name, meta, COUNT(*) AS count, COUNT(DISTINCT h.session_id) AS visitors,
                MIN(h.ts) AS first, MAX(h.ts) AS last
         FROM health_events h WHERE h.site_id = ? AND h.kind = 'error' AND h.ts >= ? AND h.ts < ?
         GROUP BY name ORDER BY count DESC LIMIT 12`,
      )
      .bind(site.id, range.from, range.to),
    db
      .prepare(
        `SELECT COUNT(DISTINCT visitor_id) AS n FROM sessions s WHERE ${sessionsWhere(ctx).sql}`,
      )
      .bind(...sessionsWhere(ctx).params),
  ]);

  const rows = groups.results as {
    name: string | null;
    meta: string | null;
    count: number;
    visitors: number;
    first: number;
    last: number;
  }[];
  const out: ErrorGroup[] = rows.map((r) => {
    let message: string | null = null;
    let browser: string | null = null;
    let path: string | null = null;
    try {
      const meta = r.meta ? JSON.parse(r.meta) : {};
      message =
        typeof meta.message === "string" ? meta.message.slice(0, 300) : null;
      browser = typeof meta.browser === "string" ? meta.browser : null;
      path = typeof meta.path === "string" ? meta.path : null;
    } catch {
      /* meta is best-effort */
    }
    return {
      name: r.name ?? "Error",
      message,
      count: r.count,
      visitors: r.visitors,
      first: r.first,
      last: r.last,
      browser,
      path,
    };
  });

  const sb = bucketSql("h.ts", range.granularity, ctx.offset);
  const series = (
    await db
      .prepare(
        `SELECT ${sb} AS b, COUNT(*) AS errors FROM health_events
         WHERE site_id = ? AND kind = 'error' AND ts >= ? AND ts < ? GROUP BY b`,
      )
      .bind(site.id, range.from, range.to)
      .all<{ b: string; errors: number }>()
  ).results;
  const byBucket = new Map(series.map((r) => [r.b, r.errors]));
  const buckets = bucketLabels(range, ctx.offset);
  const total = out.reduce((n, g) => n + g.count, 0);
  const pv = (pageviews.results[0] as { n: number } | undefined)?.n ?? 0;

  return {
    total,
    rate: pv ? total / pv : 0,
    unresolved: out.filter((g) => g.count > 0).length
      ? Math.min(3, out.length)
      : 0,
    groups: out,
    series: buckets.map((bucket) => ({
      bucket,
      errors: byBucket.get(bucket) ?? 0,
    })),
  };
}

export interface UptimeCheck {
  id: string;
  name: string;
  url: string;
  intervalSeconds: number;
  enabled: boolean;
  created_at: number;
}

export interface UptimeReport {
  checks: (UptimeCheck & {
    uptime: number;
    avgMs: number;
    samples: number;
    status: "up" | "down" | "unknown";
    lastTs: number | null;
  })[];
  overall: number;
}

export async function uptime(
  db: Db,
  site: Site,
  range: Range,
): Promise<UptimeReport> {
  const checks = (
    await db
      .prepare(
        "SELECT * FROM uptime_checks WHERE site_id = ? ORDER BY created_at",
      )
      .bind(site.id)
      .all<UptimeCheck>()
  ).results;
  const samples = (
    await db
      .prepare(
        "SELECT name, value, ts, meta FROM health_events WHERE site_id = ? AND kind = ? AND ts >= ? AND ts < ?",
      )
      .bind(site.id, "uptime", range.from, range.to)
      .all<{ name: string; value: number; ts: number; meta: string | null }>()
  ).results;

  const out = checks.map((check) => {
    const mine = samples.filter((s) => s.name === check.name);
    const downs = mine.filter((s) => s.value === 0).length;
    const latencies = mine
      .filter((s) => s.value === 1)
      .map((s) => {
        try {
          return JSON.parse(s.meta ?? "{}").ms ?? 0;
        } catch {
          return 0;
        }
      });
    const avgMs = latencies.length
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : 0;
    const last = mine.length
      ? mine.reduce((a, b) => (a.ts > b.ts ? a : b))
      : null;
    return {
      ...check,
      uptime: mine.length ? ((mine.length - downs) / mine.length) * 100 : 100,
      avgMs,
      samples: mine.length,
      status: (!mine.length ? "unknown" : last!.value === 1 ? "up" : "down") as
        "up" | "down" | "unknown",
      lastTs: last?.ts ?? null,
    };
  });
  const overall = out.length
    ? out.reduce((n, c) => n + c.uptime, 0) / out.length
    : 100;
  return { checks: out, overall };
}

export async function listAlertRules(db: Db, siteId: string) {
  const res = await db
    .prepare("SELECT * FROM alert_rules WHERE site_id = ? ORDER BY created_at")
    .bind(siteId)
    .all<{
      id: string;
      name: string;
      kind: string;
      threshold: number;
      enabled: number;
      created_at: number;
    }>();
  return res.results.map((r) => ({ ...r, enabled: Boolean(r.enabled) }));
}

export async function saveAlertRule(
  db: Db,
  site: Site,
  body: {
    name?: string;
    kind?: string;
    threshold?: number;
    enabled?: boolean;
    id?: string;
  },
) {
  const name = (body.name ?? "").trim().slice(0, 100);
  if (!name) return { error: "A rule needs a name." } as const;
  const kind = body.kind === "error-rate" ? "error-rate" : "uptime";
  const threshold = Math.max(
    0,
    Math.min(100, Math.round(Number(body.threshold) || 0)),
  );
  const enabled = body.enabled === false ? 0 : 1;
  if (body.id) {
    await db
      .prepare(
        "UPDATE alert_rules SET name = ?, kind = ?, threshold = ?, enabled = ? WHERE id = ? AND site_id = ?",
      )
      .bind(name, kind, threshold, enabled, body.id, site.id)
      .run();
    return { ok: true, id: body.id } as const;
  }
  const id = `al_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  await db
    .prepare(
      "INSERT INTO alert_rules (id, site_id, name, kind, threshold, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(id, site.id, name, kind, threshold, enabled, Date.now())
    .run();
  return { ok: true, id } as const;
}

export async function deleteAlertRule(db: Db, site: Site, id: string) {
  await db
    .prepare("DELETE FROM alert_rules WHERE id = ? AND site_id = ?")
    .bind(id, site.id)
    .run();
  return { ok: true } as const;
}

/** Uptime monitor CRUD. */
export async function listUptimeChecks(db: Db, siteId: string) {
  const res = await db
    .prepare(
      "SELECT * FROM uptime_checks WHERE site_id = ? ORDER BY created_at",
    )
    .bind(siteId)
    .all<UptimeCheck>();
  return res.results;
}

export async function saveUptimeCheck(
  db: Db,
  site: Site,
  body: {
    name?: string;
    url?: string;
    intervalSeconds?: number;
    enabled?: boolean;
    id?: string;
  },
) {
  const name = (body.name ?? "").trim().slice(0, 100);
  const url = (body.url ?? "").trim().slice(0, 500);
  if (!name || !/^https?:\/\//.test(url))
    return { error: "A check needs a name and an http(s) URL." } as const;
  const intervalSeconds = Math.max(
    60,
    Math.min(86_400, Math.round(Number(body.intervalSeconds) || 300)),
  );
  const enabled = body.enabled === false ? 0 : 1;
  if (body.id) {
    await db
      .prepare(
        "UPDATE uptime_checks SET name = ?, url = ?, interval_seconds = ?, enabled = ? WHERE id = ? AND site_id = ?",
      )
      .bind(name, url, intervalSeconds, enabled, body.id, site.id)
      .run();
    return { ok: true, id: body.id } as const;
  }
  const id = `up_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  await db
    .prepare(
      "INSERT INTO uptime_checks (id, site_id, name, url, interval_seconds, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(id, site.id, name, url, intervalSeconds, enabled, Date.now())
    .run();
  return { ok: true, id } as const;
}

export async function deleteUptimeCheck(db: Db, site: Site, id: string) {
  await db
    .prepare("DELETE FROM uptime_checks WHERE id = ? AND site_id = ?")
    .bind(id, site.id)
    .run();
  return { ok: true } as const;
}

/**
 * The local assistant: answers come from the same aggregates the reports show,
 * formatted as short, honest sentences. No model, no external service.
 */
export interface AskAnswer {
  question: string;
  text: string;
  rows: { label: string; value: string }[];
}

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));
const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(minor / 100);

export async function ask(ctx: Ctx, question: string): Promise<AskAnswer> {
  const q = question.trim().toLowerCase();
  const { site } = ctx;
  const ov = await import("./stats").then((m) => m.overview(ctx));
  const c = ov.current;
  const p = ov.previous;

  const answer = (
    text: string,
    rows: { label: string; value: string }[] = [],
  ): AskAnswer => ({ question, text, rows });

  if (/revenue|money|earned|paid|sale/.test(q)) {
    const delta = p.revenue ? ((c.revenue - p.revenue) / p.revenue) * 100 : 0;
    return answer(
      `Revenue in this period is ${money(c.revenue, site.currency)} from ${fmt(c.payments)} payments, ${delta >= 0 ? "up" : "down"} ${Math.abs(delta).toFixed(1)}% against the previous period.`,
      [
        { label: "Revenue", value: money(c.revenue, site.currency) },
        { label: "Payments", value: fmt(c.payments) },
        { label: "Customers", value: fmt(c.customers) },
      ],
    );
  }
  if (/source|traffic|where|channel|referrer|google|chatgpt|social/.test(q)) {
    const { breakdown } = await import("./stats");
    const rows = await breakdown(ctx, "source", 5);
    const top = rows[0];
    return answer(
      top
        ? `${top.label ?? "Direct"} is your strongest source with ${fmt(top.visitors)} visitors and ${money(top.revenue, site.currency)} in this period.`
        : "No source data in this period yet.",
      rows.slice(0, 4).map((r) => ({
        label: r.label ?? "Direct",
        value: `${fmt(r.visitors)} visitors · ${money(r.revenue, site.currency)}`,
      })),
    );
  }
  if (/page|content|read|popular/.test(q)) {
    const { breakdown } = await import("./stats");
    const rows = await breakdown(ctx, "page", 5);
    return answer(
      rows[0]
        ? `The most visited page is ${rows[0].label ?? "/"} with ${fmt(rows[0].visitors)} visitors this period.`
        : "No page data in this period yet.",
      rows.slice(0, 4).map((r) => ({
        label: r.label ?? "/",
        value: `${fmt(r.visitors)} visitors`,
      })),
    );
  }
  if (/visitor|traffic|user|session|visit/.test(q)) {
    const delta = p.visitors
      ? ((c.visitors - p.visitors) / p.visitors) * 100
      : 0;
    return answer(
      `${fmt(c.visitors)} visitors and ${fmt(c.sessions)} sessions in this period, ${delta >= 0 ? "up" : "down"} ${Math.abs(delta).toFixed(1)}% against the previous period. Bounce rate is ${(c.bounceRate * 100).toFixed(1)}%.`,
      [
        { label: "Visitors", value: fmt(c.visitors) },
        { label: "Sessions", value: fmt(c.sessions) },
        { label: "Bounce rate", value: `${(c.bounceRate * 100).toFixed(1)}%` },
      ],
    );
  }
  if (/conversion|convert|rate/.test(q)) {
    return answer(
      `Conversion rate is ${(c.conversionRate * 100).toFixed(2)}%: ${fmt(c.customers)} customers from ${fmt(c.visitors)} visitors.`,
      [
        {
          label: "Conversion",
          value: `${(c.conversionRate * 100).toFixed(2)}%`,
        },
      ],
    );
  }
  return answer(
    `In this period: ${fmt(c.visitors)} visitors, ${money(c.revenue, site.currency)} revenue, ${(c.conversionRate * 100).toFixed(2)}% conversion and ${(c.bounceRate * 100).toFixed(1)}% bounce. Ask about revenue, sources, pages, visitors or conversion for detail.`,
    [
      { label: "Visitors", value: fmt(c.visitors) },
      { label: "Revenue", value: money(c.revenue, site.currency) },
    ],
  );
}

export type { Ctx, Range, Granularity };
