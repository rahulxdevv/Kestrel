import type { Context } from "hono";
import type { Db, DbStatement } from "../shared/db";
import { classify } from "../shared/sources";
import { getSite, type AppEnv, type Site } from "./env";
import { clientIp } from "./lib/client";
import { isRateLimited } from "./lib/ratelimit";
import { isBot, parseUA } from "./lib/ua";
import { creditedSessionSql } from "./payments";

const TYPES = new Set([
  "pageview",
  "goal",
  "outbound",
  "ping",
  "identify",
  "engagement",
  "vital",
  "err",
]);
const MAX_PING_MS = 10 * 60_000;

interface Payload {
  w: string;
  t: string;
  u: string;
  r?: string;
  vid: string;
  sid: string;
  sw?: number;
  n?: string;
  p?: Record<string, unknown> | string;
  d?: number;
  rt?: number;
  sd?: number;
  m?: string;
}

const clip = (s: unknown, n = 255): string | null =>
  typeof s === "string" && s.trim() ? s.trim().slice(0, n) : null;

const isId = (s: unknown): s is string =>
  typeof s === "string" && /^[\w-]{8,64}$/.test(s);

export function normalizePath(pathname: string): string {
  let p = pathname || "/";
  try {
    p = decodeURI(p);
  } catch {}
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p.slice(0, 500);
}

function stripWww(h: string) {
  return h.replace(/^www\./, "").toLowerCase();
}

function isLocalHost(h: string) {
  return (
    /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(h) ||
    h.endsWith(".localhost")
  );
}

/** Is `hostname` the site's domain or one of its subdomains? */
export function belongsTo(hostname: string, domain: string): boolean {
  const h = stripWww(hostname);
  const d = stripWww(domain);
  return h === d || h.endsWith("." + d);
}

export async function handleEvent(c: Context<AppEnv>) {
  const raw = await c.req.text();
  if (raw.length > 8192) return c.body(null, 413);
  let body: Payload;
  try {
    body = JSON.parse(raw);
  } catch {
    return c.body(null, 400);
  }
  if (
    !body ||
    !isId(body.w) ||
    !TYPES.has(body.t) ||
    !isId(body.vid) ||
    !isId(body.sid)
  )
    return c.body(null, 400);

  const ua = c.req.header("user-agent") ?? "";
  if (isBot(ua)) return c.body(null, 202);

  // Cheap protection for the write path: one noisy client can't burn through the database.
  const limit = Number(c.env.INGEST_RATE_LIMIT ?? 300);
  if (
    isRateLimited(
      clientIp(c.req.raw.headers),
      Number.isFinite(limit) ? limit : 300,
    )
  )
    return c.body(null, 429);

  const site = await getSite(c.env.DB, body.w);
  if (!site) return c.body(null, 404);

  let url: URL;
  try {
    url = new URL(body.u);
  } catch {
    return c.body(null, 400);
  }
  // Only accept data for the site's own domain, so nobody can pollute your stats from elsewhere.
  // Local development is the one exception: the request must itself have arrived on localhost.
  if (
    !belongsTo(url.hostname, site.domain) &&
    !(isLocalHost(url.hostname) && isLocalHost(new URL(c.req.url).hostname))
  ) {
    return c.body(null, 403);
  }

  await ingest(c.env.DB, site, body, url, ua, geoOf(c), Date.now());
  return c.body(null, 202);
}

export interface Geo {
  country: string | null;
  region: string | null;
  city: string | null;
}

/**
 * Visitor location. Cloudflare gives it for free; behind another proxy we read the headers that
 * proxy sets (Vercel, Caddy with the geo module, Traefik + GeoIP, Cloudflare proxying your VPS).
 * No IP database is bundled, which keeps the image tiny and the request path fast.
 */
function geoOf(c: Context<AppEnv>): Geo {
  const h = (n: string) => {
    const v = c.req.header(n);
    if (!v) return null;
    try {
      return decodeURIComponent(v);
    } catch {
      return v;
    }
  };
  const proxied = {
    country:
      h("x-vercel-ip-country") ??
      h("cf-ipcountry") ??
      h("x-geo-country") ??
      h("x-country-code"),
    region:
      h("x-vercel-ip-country-region") ?? h("x-geo-region") ?? h("x-region"),
    city: h("x-vercel-ip-city") ?? h("x-geo-city") ?? h("x-city"),
  };
  if (proxied.country) return proxied;
  const cf = (c.req.raw as { cf?: IncomingRequestCfProperties }).cf;
  return {
    country: (cf?.country as string) ?? null,
    region: (cf?.region as string) ?? null,
    city: (cf?.city as string) ?? null,
  };
}

export async function ingest(
  db: Db,
  site: Site,
  body: Payload,
  url: URL,
  ua: string,
  geo: Geo,
  now: number,
) {
  const path = normalizePath(url.pathname);
  const { t, vid, sid } = body;

  if (t === "vital") {
    const name = clip(body.n, 8);
    if (!name || !["LCP", "INP", "CLS"].includes(name)) return;
    const value = Math.max(
      0,
      Math.min(600_000, Math.round(Number(body.d) || 0)),
    );
    const vitalPath = typeof body.p === "string" ? body.p.slice(0, 300) : null;
    await insertEvent(
      db,
      site.id,
      sid,
      vid,
      now,
      "vital",
      name,
      vitalPath,
      JSON.stringify({ value }),
    );
    return;
  }

  if (t === "err") {
    const name = clip(body.n, 80) ?? "Error";
    const message = clip(body.m, 300);
    const path = typeof body.p === "string" ? body.p.slice(0, 300) : null;
    await db
      .prepare(
        "INSERT INTO health_events (site_id, kind, ts, name, value, path, meta) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        site.id,
        "error",
        now,
        name,
        0,
        path,
        JSON.stringify({ message, browser: parseUA(ua).browser ?? null }),
      )
      .run();
    return;
  }

  if (t === "ping") {
    const ms = Math.max(
      0,
      Math.min(MAX_PING_MS, Math.round(Number(body.d) || 0)),
    );
    await db
      .prepare(
        "UPDATE sessions SET duration = duration + ?, last_seen_at = ? WHERE site_id = ? AND id = ?",
      )
      .bind(ms, now, site.id, sid)
      .run();
    return;
  }

  if (t === "engagement") {
    const readingMs = Math.max(
      0,
      Math.min(MAX_PING_MS * 3, Math.round(Number(body.rt) || 0)),
    );
    const scrollDepth = Math.max(
      0,
      Math.min(100, Math.round(Number(body.sd) || 0)),
    );
    await db
      .prepare(
        `INSERT INTO page_engagement (site_id, session_id, visitor_id, path, reading_ms, scroll_depth, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (site_id, session_id, path) DO UPDATE SET
           reading_ms = MAX(page_engagement.reading_ms, excluded.reading_ms),
           scroll_depth = MAX(page_engagement.scroll_depth, excluded.scroll_depth),
           updated_at = excluded.updated_at`,
      )
      .bind(site.id, sid, vid, path, readingMs, scrollDepth, now)
      .run();
    return;
  }

  if (t === "identify") {
    const p =
      typeof body.p === "object" && body.p !== null
        ? (body.p as Record<string, unknown>)
        : {};
    await db.batch([
      db
        .prepare(
          "INSERT OR IGNORE INTO visitors (site_id, id, first_seen) VALUES (?, ?, ?)",
        )
        .bind(site.id, vid, now),
      db
        .prepare(
          "UPDATE visitors SET user_id = COALESCE(?, user_id), email = COALESCE(?, email), name = COALESCE(?, name) WHERE site_id = ? AND id = ?",
        )
        .bind(
          clip(p.user_id, 128),
          clip(p.email, 200)?.toLowerCase() ?? null,
          clip(p.name, 128),
          site.id,
          vid,
        ),
    ]);
    return;
  }

  const existing = await db
    .prepare("SELECT 1 FROM sessions WHERE site_id = ? AND id = ?")
    .bind(site.id, sid)
    .first();

  const stmts: DbStatement[] = [];
  if (!existing) {
    stmts.push(...newSession(db, site, body, url, path, ua, geo, now));
  }

  if (t === "pageview") {
    if (existing) {
      stmts.push(
        db
          .prepare(
            "UPDATE sessions SET pageviews = pageviews + 1, exit_page = ?, last_seen_at = ? WHERE site_id = ? AND id = ?",
          )
          .bind(path, now, site.id, sid),
      );
    }
    stmts.push(
      insertEvent(db, site.id, sid, vid, now, "pageview", null, path, null),
    );
    stmts.push(...claimPayment(db, site.id, vid, url, now));
  } else if (t === "goal") {
    const name = clip(body.n, 64);
    if (!name) return;
    const props =
      body.p && typeof body.p === "object"
        ? JSON.stringify(body.p).slice(0, 1000)
        : null;
    stmts.push(
      db
        .prepare(
          "UPDATE sessions SET goals = goals + 1, last_seen_at = ? WHERE site_id = ? AND id = ?",
        )
        .bind(now, site.id, sid),
      insertEvent(db, site.id, sid, vid, now, "goal", name, path, props),
    );
  } else if (t === "outbound") {
    const target = clip(body.n, 500);
    if (!target) return;
    stmts.push(
      db
        .prepare(
          "UPDATE sessions SET last_seen_at = ? WHERE site_id = ? AND id = ?",
        )
        .bind(now, site.id, sid),
      insertEvent(db, site.id, sid, vid, now, "outbound", target, path, null),
    );
  }
  await db.batch(stmts);
}

/**
 * Dodo sends buyers back to your return URL with ?payment_id=pay_... . Seeing that on a pageview tells us
 * exactly which visitor made the payment, even when the checkout had no metadata.
 */
function claimPayment(
  db: Db,
  siteId: string,
  vid: string,
  url: URL,
  now: number,
): DbStatement[] {
  const paymentId =
    url.searchParams.get("payment_id") ??
    url.searchParams.get("subscription_id");
  if (!paymentId || !/^(pay|sub)_[\w-]{4,64}$/.test(paymentId)) return [];
  return [
    db
      .prepare(
        "INSERT OR IGNORE INTO payment_claims (site_id, payment_id, visitor_id, ts) VALUES (?, ?, ?, ?)",
      )
      .bind(siteId, paymentId, vid, now),
    // The webhook usually arrives first; link that payment now if nothing else already did.
    db
      .prepare(
        `UPDATE payments SET visitor_id = ?, matched_by = 'return_page',
           session_id = (${creditedSessionSql()})
         WHERE site_id = ? AND (id = ? OR subscription_id = ?) AND visitor_id IS NULL`,
      )
      .bind(vid, siteId, vid, now + 60_000, siteId, paymentId, paymentId),
    db
      .prepare(
        `UPDATE visitors SET email = COALESCE(email, (SELECT email FROM payments WHERE site_id = ? AND (id = ? OR subscription_id = ?) LIMIT 1)),
           name = COALESCE(name, (SELECT name FROM payments WHERE site_id = ? AND (id = ? OR subscription_id = ?) LIMIT 1))
         WHERE site_id = ? AND id = ?`,
      )
      .bind(
        siteId,
        paymentId,
        paymentId,
        siteId,
        paymentId,
        paymentId,
        siteId,
        vid,
      ),
  ];
}

function insertEvent(
  db: Db,
  siteId: string,
  sid: string,
  vid: string,
  ts: number,
  type: string,
  name: string | null,
  path: string | null,
  props: string | null,
) {
  return db
    .prepare(
      "INSERT INTO events (site_id, session_id, visitor_id, ts, type, name, path, props) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(siteId, sid, vid, ts, type, name, path, props);
}

function newSession(
  db: Db,
  site: Site,
  body: Payload,
  url: URL,
  path: string,
  ua: string,
  geo: Geo,
  now: number,
): DbStatement[] {
  let referrer: string | null = null;
  let referrerDomain: string | null = null;
  if (body.r) {
    try {
      const r = new URL(body.r);
      // Navigation between your own pages/subdomains is not a referral.
      if (/^https?:$/.test(r.protocol) && !belongsTo(r.hostname, site.domain)) {
        referrerDomain = stripWww(r.hostname);
        referrer = (r.hostname + normalizePath(r.pathname)).slice(0, 500);
      }
    } catch {
      // android-app://com.google.android.gm and friends
      const m = /^android-app:\/\/([\w.]+)/.exec(body.r);
      if (m) referrerDomain = m[1];
    }
  }
  const q = url.searchParams;
  const utm = {
    source: clip(q.get("utm_source"), 100),
    medium: clip(q.get("utm_medium"), 100),
    campaign: clip(q.get("utm_campaign"), 200),
    term: clip(q.get("utm_term"), 200),
    content: clip(q.get("utm_content"), 200),
  };
  // `ref` doubles as a content tag and as a full post URL (https://x.com/you/status/123), so keep the whole thing.
  const ref = clip(q.get("ref") ?? q.get("via"), 300);
  const { source, channel } = classify({
    referrerDomain,
    utmSource: utm.source,
    utmMedium: utm.medium,
    ref,
  });
  const { browser, os, device } = parseUA(ua, Number(body.sw) || undefined);
  const pageviews = body.t === "pageview" ? 1 : 0;

  return [
    db
      .prepare(
        "INSERT OR IGNORE INTO visitors (site_id, id, first_seen) VALUES (?, ?, ?)",
      )
      .bind(site.id, body.vid, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO sessions (site_id, id, visitor_id, started_at, last_seen_at, pageviews, hostname, entry_page, exit_page,
          referrer, referrer_domain, source, channel, utm_source, utm_medium, utm_campaign, utm_term, utm_content, ref,
          country, region, city, browser, os, device)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        site.id,
        body.sid,
        body.vid,
        now,
        now,
        stripWww(url.hostname),
        path,
        path,
        referrer,
        referrerDomain,
        source,
        channel,
        utm.source,
        utm.medium,
        utm.campaign,
        utm.term,
        utm.content,
        ref,
        geo.country,
        geo.region,
        geo.city,
        browser,
        os,
        device,
      ),
    // Separate statement so concurrent first events (pageview + goal racing) never double count.
    ...(pageviews
      ? [
          db
            .prepare(
              "UPDATE sessions SET pageviews = pageviews + 1 WHERE site_id = ? AND id = ?",
            )
            .bind(site.id, body.sid),
        ]
      : []),
  ];
}
