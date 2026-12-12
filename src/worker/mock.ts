// Deterministic, seeded mock data for demo mode so the Health and Retention
// pages look alive without touching the read-only database.
import type { Ctx } from "./stats";
import type { ErrorsReport, PerformanceReport, UptimeReport } from "./health";

/** Small, fast seeded PRNG (mulberry32) so every request looks stable. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable per-site seed so the same demo site always renders the same data. */
const seedFor = (id: string) =>
  [...id].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 2654435761), 7) >>>
  0;

const DAY = 86_400_000;
const hourOf = (r: () => number, from: number, to: number) =>
  from + Math.floor(r() * ((to - from) / 3_600_000)) * 3_600_000;

export function mockPerformance(ctx: Ctx): PerformanceReport {
  const r = rng(seedFor(ctx.site.id) ^ 0x9e3779b9);
  const mk = (
    key: string,
    name: string,
    unit: string,
    p75: number,
    target: number,
    good: number,
  ) => {
    const okay = 100 - good;
    const bad = Math.min(24, Math.round(r() * 14));
    return {
      key,
      name,
      unit,
      p75,
      target,
      good,
      okay: okay - bad,
      bad,
      samples: Math.round(1800 + r() * 4200),
    };
  };
  const paths = [
    "/",
    "/pricing",
    "/docs",
    "/blog/launch",
    "/changelog",
    "/login",
    "/app",
  ];
  const byPath = paths.slice(0, 5).map((path) => {
    const lcp = Math.round(1400 + r() * 2600);
    const inp = Math.round(80 + r() * 260);
    const cls = Math.round(r() * 250);
    return {
      path,
      lcp,
      inp,
      cls,
      score: (lcp > 2500 || inp > 200 || cls > 100 ? "Needs work" : "Good") as
        "Good" | "Needs work",
    };
  });
  const slow = ["/api/checkout", "/api/search", "/api/export", "/api/events"];
  const slowest = slow.map((path) => ({
    path,
    ms: Math.round(220 + r() * 900),
    share: 0,
  }));
  const totalMs = slowest.reduce((n, s) => n + s.ms, 0) || 1;
  for (const s of slowest) s.share = Math.round((s.ms / totalMs) * 100);
  return {
    metrics: [
      mk(
        "LCP",
        "Largest contentful paint",
        "ms",
        Math.round(1800 + r() * 700),
        2500,
        Math.round(58 + r() * 30),
      ),
      mk(
        "INP",
        "Interaction to next paint",
        "ms",
        Math.round(120 + r() * 90),
        200,
        Math.round(55 + r() * 32),
      ),
      mk(
        "CLS",
        "Cumulative layout shift",
        "",
        Math.round(r() * 90),
        100,
        Math.round(62 + r() * 30),
      ),
    ],
    byPath,
    slowest,
    sampled: Math.round(5200 + r() * 3800),
  };
}

export function mockErrors(ctx: Ctx): ErrorsReport {
  const r = rng(seedFor(ctx.site.id) ^ 0x51ed270b);
  const names: [string, string][] = [
    ["TypeError", "Cannot read properties of undefined (reading 'map')"],
    ["ReferenceError", "analytics is not defined"],
    ["NetworkError", "Failed to fetch /api/events"],
    ["TypeError", "o.toFixed is not a function"],
    ["ChunkLoadError", "Loading chunk 41 failed"],
  ];
  const browsers = ["Chrome 131", "Safari 18", "Firefox 133", "Edge 131"];
  const groups = names.slice(0, 4).map(([name, message]) => {
    const count = Math.round(6 + r() * 180);
    return {
      name,
      message,
      count,
      visitors: Math.round(count * (0.4 + r() * 0.4)),
      first: hourOf(r, ctx.range.from, ctx.range.to),
      last: hourOf(r, ctx.range.from, ctx.range.to),
      browser: browsers[Math.floor(r() * browsers.length)],
      path: ["/", "/pricing", "/app"][Math.floor(r() * 3)],
    };
  });
  const total = groups.reduce((n, g) => n + g.count, 0);
  const buckets = 12;
  const series = Array.from({ length: buckets }, (_, i) => ({
    bucket: `b${i}`,
    errors: Math.round(r() * (total / buckets) * 2),
  }));
  return {
    total,
    rate: total / (9000 + r() * 3000),
    unresolved: 2,
    groups,
    series,
  };
}

export function mockUptime(ctx: Ctx): UptimeReport {
  const r = rng(seedFor(ctx.site.id) ^ 0x2545f491);
  const defs = [
    { name: "Marketing site", url: "https://example.com" },
    { name: "Checkout API", url: "https://example.com/api/health" },
  ];
  const checks = defs.map((d, i) => {
    const uptime = 97 + r() * 3;
    return {
      id: `demo-${i}`,
      name: d.name,
      url: d.url,
      intervalSeconds: 300,
      enabled: true,
      created_at: ctx.range.from,
      uptime: Math.round(uptime * 100) / 100,
      avgMs: Math.round(90 + r() * 220),
      samples: 240,
      status: "up" as const,
      lastTs: hourOf(r, ctx.range.from, ctx.range.to),
    };
  });
  const overall =
    Math.round(
      (checks.reduce((n, c) => n + c.uptime, 0) / checks.length) * 100,
    ) / 100;
  return { checks, overall };
}

export function mockRetention(ctx: Ctx, days = 7) {
  const r = rng(seedFor(ctx.site.id) ^ 0x85ebca6b);
  const dayOf = (ts: number) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: ctx.site.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(ts);
  const from = ctx.range.to - days * DAY;
  const dayKeys = Array.from({ length: days }, (_, i) => dayOf(from + i * DAY));
  const cohorts = dayKeys.map((day, i) => {
    const size = Math.round(140 + r() * 260);
    // Retention decays with age; week-1 visitors stick around more.
    const cells = Array.from({ length: days - i }, (_, w) =>
      w === 0 ? 1 : Math.max(0, 0.62 - w * 0.09 + (r() - 0.5) * 0.14),
    );
    return { day, size, cells: cells.map((v) => Math.round(v * 1000) / 1000) };
  });
  return { days: dayKeys, cohorts };
}

export function mockEvents(limit = 12) {
  const r = rng(seedFor("kestrel-demo-events") ^ 0xc2b2ae35);
  const names = [
    "newsletter_signup",
    "pricing_clicked",
    "checkout_started",
    "demo_requested",
    "docs_searched",
    "signup_completed",
    "plan_upgraded",
    "invite_sent",
  ];
  return names.slice(0, Math.max(1, Math.min(50, limit))).map((label) => {
    const count = Math.round(20 + r() * 900);
    return { label, count, visitors: Math.round(count * (0.5 + r() * 0.4)) };
  });
}

export function mockAlerts() {
  const now = Date.now();
  return [
    {
      id: "demo-al-1",
      name: "Marketing site uptime",
      kind: "uptime" as const,
      threshold: 99,
      enabled: true,
      created_at: now - 14 * DAY,
    },
    {
      id: "demo-al-2",
      name: "Checkout API uptime",
      kind: "uptime" as const,
      threshold: 99,
      enabled: true,
      created_at: now - 10 * DAY,
    },
    {
      id: "demo-al-3",
      name: "JS error spike",
      kind: "error-rate" as const,
      threshold: 2,
      enabled: false,
      created_at: now - 7 * DAY,
    },
  ];
}
