import { useEffect, useRef, useState } from "react";
import {
  Avatar,
  DeviceIcon,
  Flag,
  SourceIcon,
} from "../components/Icons";
import { LogoMark } from "../components/Logo";
import { Icon } from "../components/NavIcons";
import { SiteFrame } from "./SiteFrame";
import { WorldMap } from "../components/WorldMap";
import { SaleToasts } from "../components/SaleToasts";
import { qs, type LiveData } from "../lib/api";
import { useDash } from "../lib/context";
import { countryName, decimalsFor, fmtMoney, fmtNumber } from "../lib/format";
import { useApi } from "../lib/useApi";

type SummaryTab = "referrers" | "countries" | "devices";
type EventTab = "all" | "views" | "events" | "payments";

export function Realtime({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame
      siteId={siteId}
      active="realtime"
      withOverview={false}
      demoMode={demoMode}
    >
      <RealtimeBody />
    </SiteFrame>
  );
}

function relativeTime(ts: number) {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
}

function RealtimeBody() {
  const { apiBase, q, reloadKey, refresh, site, demoMode } = useDash();
  const [auto, setAuto] = useState(true);
  const [view, setView] = useState<"globe" | "flat">("globe");
  const [summaryTab, setSummaryTab] = useState<SummaryTab>("referrers");
  const [eventTab, setEventTab] = useState<EventTab>("all");
  const [mapFullscreen, setMapFullscreen] = useState(false);
  const mapFrame = useRef<HTMLDivElement>(null);
  const [sound, setSound] = useState(
    () => localStorage.getItem("kestrel:sale-sound") === "on",
  );
  const seenSales = useRef<Set<string> | null>(null);
  const latestServerTime = useRef(Date.now());
  const [saleAfter, setSaleAfter] = useState(() => Date.now() - 1000);
  const { data, loading } = useApi<LiveData>(
    `${apiBase}/realtime?${qs(q, { after: saleAfter })}`,
    reloadKey,
  );

  useEffect(() => {
    const syncFullscreen = () =>
      setMapFullscreen(document.fullscreenElement === mapFrame.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () =>
      document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(
      () => setSaleAfter(Math.max(0, latestServerTime.current - 15_000)),
      15_000,
    );
    return () => clearInterval(id);
  }, [auto, refresh]);

  useEffect(() => {
    const toggle = (event: Event) =>
      setSound(
        Boolean((event as CustomEvent<{ enabled: boolean }>).detail?.enabled),
      );
    window.addEventListener("kestrel:sale-sound", toggle);
    return () => window.removeEventListener("kestrel:sale-sound", toggle);
  }, []);

  useEffect(() => {
    if (!data) return;
    const saleRows = Array.isArray(data.sales) ? data.sales : [];
    const lastReturnedSale = saleRows[saleRows.length - 1]?.ts;
    const nextCursor =
      saleRows.length >= 1000 && lastReturnedSale
        ? Math.max(0, lastReturnedSale - 1)
        : data.serverTime;
    latestServerTime.current = Math.max(latestServerTime.current, nextCursor);
    const ids = saleRows.map(
      (item) => item.sale_id ?? `${item.ts}-${item.visitor_id}`,
    );
    if (!seenSales.current) seenSales.current = new Set();
    const unseen = ids.filter((id) => !seenSales.current!.has(id));
    ids.forEach((id) => seenSales.current!.add(id));
    if (seenSales.current.size > 1000)
      seenSales.current = new Set([...seenSales.current].slice(-500));
    if (sound) unseen.forEach(() => playSaleChime());
  }, [data, sound]);

  function refreshLive() {
    setSaleAfter(Math.max(0, latestServerTime.current - 15_000));
    refresh();
  }

  function toggleSound() {
    const enabled = !sound;
    localStorage.setItem("kestrel:sale-sound", enabled ? "on" : "off");
    window.dispatchEvent(
      new CustomEvent("kestrel:sale-sound", { detail: { enabled } }),
    );
  }

  const live = data?.online ?? 0;
  const points = data?.points ?? [];
  const sources = data?.sources ?? [];
  const countries = data?.countries ?? [];
  const devices = data?.devices ?? [];
  const activity = Array.isArray(data?.activity) ? data.activity : [];

  const summaryRows =
    summaryTab === "referrers"
      ? sources.slice(0, 5).map((s) => ({
          key: s.label ?? "direct",
          label: s.label ?? "Direct",
          value: s.visitors,
          icon: <SourceIcon source={s.label} size={15} />,
        }))
      : summaryTab === "countries"
        ? countries.slice(0, 5).map((c) => ({
            key: c.label ?? "unknown",
            label: countryName(c.label),
            value: c.visitors,
            icon: <Flag cc={c.label} size={13} />,
          }))
        : devices.slice(0, 5).map((d) => ({
            key: d.label ?? "unknown",
            label: d.label ?? "Unknown",
            value: d.visitors,
            icon: <DeviceIcon name={d.label} size={14} />,
          }));

  const maxSummary = Math.max(1, ...summaryRows.map((r) => r.value));

  const filteredEvents = activity
    .filter((e) => {
      if (eventTab === "views") return e.type === "pageview";
      if (eventTab === "events") return e.type === "goal" || e.type === "outbound";
      if (eventTab === "payments") return e.type === "sale";
      return true;
    })
    .slice(0, 18);

  const stageHeight = mapFullscreen ? window.innerHeight : 580;

  return (
    <div className="space-y-4">
      <SaleToasts sales={data?.sales} />

      <div
        ref={mapFrame}
        className="kestrel-map-fullscreen relative overflow-hidden rounded-2xl border border-stone-100"
        style={{
          backgroundColor: "var(--k-deep)",
          minHeight: mapFullscreen ? "100vh" : 560,
        }}
      >
        {/* Full-bleed globe / flat map stage */}
        <div className="w-full">
          <WorldMap points={points} mode={view} height={stageHeight} />
        </div>

        {/* Top-center demo / live pill */}
        <div className="pointer-events-none absolute left-1/2 top-3.5 z-10 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-stone-200 px-3.5 py-1.5 text-[12px] backdrop-blur-md md:flex"
          style={{
            background: "color-mix(in srgb, var(--k-card) 82%, transparent)",
            color: "var(--k-muted)",
          }}
        >
          <span
            className={`h-2 w-2 rounded-full ${live > 0 ? "bg-rust" : "bg-stone-400"}`}
          />
          <span>
            {demoMode
              ? "You are viewing demo data"
              : `${fmtNumber(live)} visitors live right now`}
          </span>
        </div>

        {/* Top-right floating control cluster */}
        <div className="absolute right-3.5 top-3.5 z-10 flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={sound}
            title={
              sound
                ? "Sale sound alerts on (press M to toggle)"
                : "Sale sound alerts off (press M to toggle)"
            }
            className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition ${
              sound
                ? "border-amber-200 bg-amber-50 text-amber-700"
                : "border-stone-200 text-stone-400 hover:text-ink"
            }`}
            style={
              sound
                ? undefined
                : {
                    background:
                      "color-mix(in srgb, var(--k-card) 82%, transparent)",
                  }
            }
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
          </button>

          <div
            className="flex items-center gap-0.5 rounded-full border border-stone-200 p-1 backdrop-blur-md"
            style={{
              background: "color-mix(in srgb, var(--k-card) 82%, transparent)",
            }}
          >
            <button
              type="button"
              onClick={() => setView((v) => (v === "globe" ? "flat" : "globe"))}
              title={view === "globe" ? "Switch to 2D map" : "Switch to 3D globe"}
              className="flex h-7 w-7 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-ink"
            >
              <Icon name="globe" size={14} />
            </button>
            <button
              type="button"
              onClick={refreshLive}
              disabled={loading}
              title="Refresh live data"
              className={`flex h-7 w-7 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-ink ${loading ? "kl-spin-slow" : ""}`}
            >
              <Icon name="refresh" size={14} />
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!mapFrame.current) return;
                if (document.fullscreenElement) await document.exitFullscreen();
                else await mapFrame.current.requestFullscreen?.();
              }}
              title={mapFullscreen ? "Exit fullscreen" : "Fullscreen"}
              className="flex h-7 w-7 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-ink"
            >
              <Icon name="maximize" size={14} />
            </button>
          </div>
        </div>

        {/* Left-top floating summary glass card (desktop) */}
        <div
          className="absolute left-3.5 top-3.5 z-10 hidden w-[274px] rounded-2xl border border-stone-200/80 p-3.5 shadow-2xl backdrop-blur-md lg:block"
          style={{
            background: "color-mix(in srgb, var(--k-card) 88%, transparent)",
          }}
        >
          <div className="flex items-center gap-2">
            <LogoMark size={18} />
            <span className="truncate text-[13.5px] font-semibold text-ink">
              {site.name}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-stone-500">
            <span
              className={`h-2 w-2 rounded-full ${live > 0 ? "bg-rust" : "bg-stone-300"}`}
            />
            <span className="font-semibold tabular-nums text-ink">
              {fmtNumber(live)}
            </span>
            <span>visitors on</span>
            <span className="truncate font-medium text-ink">{site.domain}</span>
          </div>

          <div className="mt-3 flex rounded-full bg-stone-100 p-0.5 text-[11.5px]">
            {(
              [
                { key: "referrers", label: "Referrers" },
                { key: "countries", label: "Countries" },
                { key: "devices", label: "Devices" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSummaryTab(tab.key)}
                className={`flex-1 rounded-full py-1 font-medium transition ${
                  summaryTab === tab.key
                    ? "bg-[var(--k-card-hover)] text-ink"
                    : "text-stone-400 hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="mt-2.5 space-y-1">
            {summaryRows.length === 0 ? (
              <p className="py-4 text-center text-[12px] text-stone-400">
                No active visitors yet.
              </p>
            ) : (
              summaryRows.map((row) => (
                <div
                  key={row.key}
                  className="relative flex h-7 items-center overflow-hidden rounded-lg px-2 text-[12.5px]"
                >
                  <div
                    className="absolute inset-y-0 left-0 rounded-lg"
                    style={{
                      width: `${Math.max(10, (row.value / maxSummary) * 100)}%`,
                      background:
                        "color-mix(in srgb, var(--k-rust) 18%, transparent)",
                    }}
                  />
                  <span className="relative flex min-w-0 flex-1 items-center gap-2">
                    {row.icon}
                    <span className="truncate font-medium text-ink">
                      {row.label}
                    </span>
                  </span>
                  <span className="relative ml-2 text-[12.5px] font-semibold tabular-nums text-ink">
                    {fmtNumber(row.value)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Left-bottom floating events glass card (desktop) */}
        <div
          className="absolute bottom-3.5 left-3.5 z-10 hidden w-[274px] rounded-2xl border border-stone-200/80 p-3.5 shadow-2xl backdrop-blur-md lg:block"
          style={{
            background: "color-mix(in srgb, var(--k-card) 88%, transparent)",
          }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-ink">Events</h3>
            <button
              type="button"
              onClick={() => setAuto((a) => !a)}
              className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] text-stone-400 transition hover:bg-stone-100 hover:text-ink"
            >
              {auto ? (
                <>
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    aria-hidden="true"
                  >
                    <path d="M9 5v14M15 5v14" />
                  </svg>
                  Pause
                </>
              ) : (
                <>
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M8 5v14l11-7z" />
                  </svg>
                  Resume
                </>
              )}
            </button>
          </div>

          <div className="mt-2 flex rounded-full bg-stone-100 p-0.5 text-[11px]">
            {(
              [
                { key: "all", label: "All" },
                { key: "views", label: "Views" },
                { key: "events", label: "Events" },
                { key: "payments", label: "Payments" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setEventTab(tab.key)}
                className={`flex-1 rounded-full py-1 font-medium transition ${
                  eventTab === tab.key
                    ? "bg-[var(--k-card-hover)] text-ink"
                    : "text-stone-400 hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="kl-sidebar mt-2 max-h-[156px] space-y-2 overflow-y-auto pr-1">
            {filteredEvents.length === 0 ? (
              <p className="py-5 text-center text-[11.5px] text-stone-400">
                Waiting for live activity…
              </p>
            ) : (
              filteredEvents.map((e, i) => (
                <div
                  key={e.sale_id ?? `${e.ts}-${i}`}
                  className="flex items-start gap-2.5 text-[11.5px]"
                >
                  <Avatar
                    id={e.visitor_id ?? `sale-${i}`}
                    size={26}
                    className="mt-0.5 shrink-0 rounded-full"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-semibold text-ink">
                          {e.city || countryName(e.country)}
                        </span>
                        <Flag cc={e.country} size={10} />
                      </span>
                      <span className="shrink-0 text-[10px] tabular-nums text-stone-400">
                        {relativeTime(e.ts)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-stone-400">
                      {e.type === "sale" ? (
                        <span className="font-medium text-amber-700">
                          Paid{" "}
                          {fmtMoney(
                            e.amount ?? 0,
                            e.currency ?? site.currency,
                            decimalsFor(e.currency ?? site.currency),
                          )}
                        </span>
                      ) : e.type === "goal" ? (
                        <span className="text-violet-700">{e.name}</span>
                      ) : (
                        <span className="truncate">Viewed {e.path}</span>
                      )}
                      <span className="mx-0.5 opacity-40">·</span>
                      <SourceIcon source={e.source} size={11} />
                      <span className="truncate">{e.source ?? "Direct"}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Bottom-right subtle badge */}
        <div
          className="pointer-events-none absolute bottom-3.5 right-3.5 z-10 hidden items-center gap-1.5 rounded-full border border-stone-200/80 px-3 py-1.5 text-[11.5px] font-medium text-stone-500 backdrop-blur-md sm:flex"
          style={{
            background: "color-mix(in srgb, var(--k-card) 82%, transparent)",
          }}
        >
          <LogoMark size={14} />
          <span>Powered by Kestrel</span>
        </div>
      </div>

      {/* Responsive stacked summary + feed for narrow screens */}
      <div className="grid gap-4 lg:hidden">
        <section className="card p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-ink">
              {fmtNumber(live)} visitors on {site.domain}
            </h3>
          </div>
          <div className="space-y-1.5">
            {summaryRows.map((row) => (
              <div
                key={row.key}
                className="relative flex h-7 items-center overflow-hidden rounded-lg px-2 text-[12.5px]"
              >
                <div
                  className="absolute inset-y-0 left-0 rounded-lg"
                  style={{
                    width: `${Math.max(10, (row.value / maxSummary) * 100)}%`,
                    background:
                      "color-mix(in srgb, var(--k-rust) 18%, transparent)",
                  }}
                />
                <span className="relative flex min-w-0 flex-1 items-center gap-2">
                  {row.icon}
                  <span className="truncate font-medium text-ink">
                    {row.label}
                  </span>
                </span>
                <span className="relative text-[12.5px] font-semibold tabular-nums text-ink">
                  {fmtNumber(row.value)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function playSaleChime() {
  try {
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return;
    const audio = new AudioContextClass();
    const now = audio.currentTime;
    [880, 1175, 1568].forEach((frequency, index) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const start = now + index * 0.075;
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.25);
    });
    window.setTimeout(() => {
      void audio.close();
    }, 500);
  } catch {
    /* Audio is optional and can be blocked by the browser. */
  }
}
