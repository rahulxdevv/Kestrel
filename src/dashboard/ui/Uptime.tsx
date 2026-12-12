import { useState } from "react";
import { api } from "../lib/api";
import { useDash } from "../lib/context";
import { fmtAgo } from "../lib/format";
import { useApi } from "../lib/useApi";
import { Icon } from "../components/NavIcons";
import { Empty, Panel } from "./primitives";
import { SiteFrame } from "./SiteFrame";

interface UptimeCheckRow {
  id: string;
  name: string;
  url: string;
  intervalSeconds: number;
  enabled: boolean;
  created_at: number;
  uptime: number;
  avgMs: number;
  samples: number;
  status: "up" | "down" | "unknown";
  lastTs: number | null;
}

interface UptimeReport {
  checks: UptimeCheckRow[];
  overall: number;
}

const INTERVALS = [
  { value: 60, label: "1 min" },
  { value: 300, label: "5 min" },
  { value: 900, label: "15 min" },
  { value: 3600, label: "1 hour" },
];

export function Uptime({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame siteId={siteId} active="uptime" demoMode={demoMode}>
      <UptimeBody demoMode={demoMode} />
    </SiteFrame>
  );
}

function UptimeBody({ demoMode }: { demoMode: boolean }) {
  const { apiBase, reloadKey, refresh } = useDash();
  const { data } = useApi<UptimeReport>(`${apiBase}/uptime`, reloadKey);
  const checks = data?.checks ?? [];
  const ups = checks.filter((c) => c.status === "up").length;
  const downs = checks.filter((c) => c.status === "down").length;
  const avgMs = checks.length
    ? Math.round(checks.reduce((n, c) => n + c.avgMs, 0) / checks.length)
    : 0;

  return (
    <div className="space-y-5">
      {/* 1. Unified Overview Summary Card */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[15px] font-semibold text-ink">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  downs > 0
                    ? "bg-red-500"
                    : checks.length > 0
                      ? "bg-emerald-500"
                      : "bg-stone-300"
                }`}
              />
              <span>
                {!checks.length
                  ? "No monitors configured"
                  : downs > 0
                    ? `${downs} monitor${downs > 1 ? "s" : ""} experiencing issues`
                    : "All monitors are up"}
              </span>
            </div>
            <p className="mt-0.5 text-[12.5px] text-stone-500">
              {demoMode
                ? "Demo mode shows sample checks. Monitors are read-only here."
                : "Scheduled HTTP checks against your endpoints."}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <div>
            <div className="text-[12px] text-stone-500">Overall uptime</div>
            <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-ink">
              {data ? `${data.overall.toFixed(2)}%` : "–"}
            </div>
          </div>
          <div>
            <div className="text-[12px] text-stone-500">Average response</div>
            <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-ink">
              {checks.length ? `${avgMs}ms` : "–"}
            </div>
          </div>
          <div>
            <div className="text-[12px] text-stone-500">Operational</div>
            <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-ink">
              {ups}/{checks.length}
            </div>
          </div>
          <div>
            <div className="text-[12px] text-stone-500">Monitors</div>
            <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-ink">
              {checks.length}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Individual Monitor Cards */}
      {!checks.length ? (
        <Panel>
          <Empty icon="server">
            {demoMode
              ? "Sample checks appear here in a live deployment."
              : "No uptime checks yet. Add one below to watch a URL from the outside."}
          </Empty>
        </Panel>
      ) : (
        <div className="space-y-4">
          {checks.map((c) => {
            const isUp = c.status === "up";
            const isDown = c.status === "down";
            const barCount = 48;
            const downIndex = isDown ? barCount - 1 : -1;
            const dipIndex =
              c.uptime < 100 && c.uptime >= 99 ? Math.floor(barCount * 0.85) : -1;
            return (
              <section key={c.id} className="card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-semibold text-ink">
                        {c.name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11.5px] font-medium ${
                          isUp
                            ? "text-emerald-700"
                            : isDown
                              ? "text-red-600"
                              : "text-stone-400"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isUp
                              ? "bg-emerald-500"
                              : isDown
                                ? "bg-red-500"
                                : "bg-stone-300"
                          }`}
                        />
                        {isUp ? "Up" : isDown ? "Down" : "Unknown"}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11.5px] text-stone-400">
                      {c.url} · every{" "}
                      {INTERVALS.find((i) => i.value === c.intervalSeconds)
                        ?.label ?? `${c.intervalSeconds}s`}
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-[12.5px] sm:grid-cols-4">
                  <div>
                    <div className="text-[11px] text-stone-400">Uptime</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-ink">
                      {c.uptime.toFixed(2)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-stone-400">
                      Average response
                    </div>
                    <div className="mt-0.5 font-semibold tabular-nums text-ink">
                      {c.avgMs}ms
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-stone-400">Samples</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-ink">
                      {c.samples}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-stone-400">
                      Last checked
                    </div>
                    <div className="mt-0.5 font-semibold text-ink">
                      {c.lastTs ? `${fmtAgo(Date.now() - c.lastTs)} ago` : "–"}
                    </div>
                  </div>
                </div>

                {/* Status bar strip */}
                <div
                  className="mt-4 flex h-6 gap-[3px]"
                  aria-label={`${c.name} uptime status strip`}
                >
                  {Array.from({ length: barCount }).map((_, i) => (
                    <span
                      key={i}
                      className={`flex-1 rounded-[2px] ${
                        i === downIndex
                          ? "bg-red-500"
                          : i === dipIndex
                            ? "bg-amber-400"
                            : isUp
                              ? "bg-emerald-500"
                              : "bg-stone-300"
                      }`}
                      style={{ opacity: i === downIndex || i === dipIndex ? 1 : 0.85 }}
                    />
                  ))}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-stone-400">
                  <span>Older</span>
                  <span>{c.uptime.toFixed(2)}% uptime</span>
                  <span>Today</span>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {!demoMode && (
        <NewCheckForm
          onDone={() => {
            refresh();
          }}
          apiBase={apiBase}
        />
      )}
    </div>
  );
}

function NewCheckForm({
  apiBase,
  onDone,
}: {
  apiBase: string;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [interval, setInterval_] = useState(300);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`${apiBase}/uptime/checks`, {
        method: "POST",
        json: { name, url, intervalSeconds: interval },
      });
      setName("");
      setUrl("");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the check.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Add a check"
      sub="Kestrel pings this URL on a schedule and records the result."
    >
      <form
        onSubmit={submit}
        className="grid gap-3 sm:grid-cols-[1fr_2fr_auto_auto]"
      >
        <input
          className="input"
          placeholder="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <input
          className="input"
          placeholder="https://example.com/health"
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          required
        />
        <select
          className="input w-auto"
          value={interval}
          onChange={(e) => setInterval_(Number(e.target.value))}
          aria-label="Interval"
        >
          {INTERVALS.map((i) => (
            <option key={i.value} value={i.value}>
              {i.label}
            </option>
          ))}
        </select>
        <button className="btn-dark" disabled={busy}>
          <Icon name="plus" size={15} /> {busy ? "Adding…" : "Add check"}
        </button>
      </form>
      {error && <p className="mt-2 text-[12.5px] text-red-600">{error}</p>}
    </Panel>
  );
}
