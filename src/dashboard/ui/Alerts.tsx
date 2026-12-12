import { useState } from "react";
import { api } from "../lib/api";
import { useDash } from "../lib/context";
import { useApi } from "../lib/useApi";
import { Icon } from "../components/NavIcons";
import { Empty, Panel } from "./primitives";
import { SiteFrame } from "./SiteFrame";

interface AlertRule {
  id: string;
  name: string;
  kind: "uptime" | "error-rate";
  threshold: number;
  enabled: boolean;
  created_at: number;
}

const KINDS: {
  value: AlertRule["kind"];
  label: string;
  unit: string;
  hint: string;
}[] = [
  {
    value: "uptime",
    label: "Uptime below",
    unit: "%",
    hint: "Alert when a monitor drops under this uptime percentage.",
  },
  {
    value: "error-rate",
    label: "Error rate above",
    unit: "%",
    hint: "Alert when more than this share of visitors hit a JS error.",
  },
];

export function Alerts({
  siteId,
  demoMode = false,
}: {
  siteId: string;
  demoMode?: boolean;
}) {
  return (
    <SiteFrame siteId={siteId} active="alerts" demoMode={demoMode}>
      <AlertsBody demoMode={demoMode} />
    </SiteFrame>
  );
}

function AlertsBody({ demoMode }: { demoMode: boolean }) {
  const { apiBase, reloadKey, refresh } = useDash();
  const { data } = useApi<AlertRule[]>(`${apiBase}/alerts`, reloadKey);
  const [localOverrides, setLocalOverrides] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const rules = (data ?? []).map((r) =>
    localOverrides[r.id] !== undefined
      ? { ...r, enabled: localOverrides[r.id] }
      : r,
  );
  const enabledCount = rules.filter((r) => r.enabled).length;

  async function toggleRule(rule: AlertRule) {
    const next = !rule.enabled;
    setLocalOverrides((m) => ({ ...m, [rule.id]: next }));
    if (demoMode) return;
    setBusyId(rule.id);
    try {
      await api(`${apiBase}/alerts/${rule.id}`, {
        method: "PATCH",
        json: { enabled: next },
      });
      refresh();
    } catch {
      // Revert optimistic toggle if the request failed.
      setLocalOverrides((m) => ({ ...m, [rule.id]: rule.enabled }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-[13.5px] text-stone-500">
        Hear about spikes, outages and error surges before your visitors do.
        {demoMode
          ? " Demo mode previews changes locally without saving."
          : ""}
      </p>

      {/* Rules card */}
      <section className="card p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-[16px] font-semibold tracking-tight text-ink">
            Rules
          </h2>
          <p className="mt-0.5 text-[12.5px] text-stone-500">
            {rules.length
              ? `${enabledCount} of ${rules.length} alerts are on for this site.`
              : "No alert rules configured yet."}
          </p>
        </div>

        {!rules.length ? (
          <Empty icon="mail">
            {demoMode
              ? "Sample alert rules appear here in a live deployment."
              : "Create your first rule below to watch uptime or error rates."}
          </Empty>
        ) : (
          <div className="space-y-1">
            {rules.map((r) => {
              const kind = KINDS.find((k) => k.value === r.kind);
              return (
                <div
                  key={r.id}
                  className="flex flex-wrap items-start gap-3.5 rounded-xl px-2 py-3 transition hover:bg-stone-100/60"
                >
                  {/* Interactive toggle switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={r.enabled}
                    disabled={busyId === r.id}
                    onClick={() => toggleRule(r)}
                    className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition disabled:opacity-60 ${
                      r.enabled ? "bg-rust" : "bg-stone-300"
                    }`}
                    aria-label={
                      r.enabled ? `Pause ${r.name}` : `Enable ${r.name}`
                    }
                  >
                    <span
                      className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
                        r.enabled ? "translate-x-4" : ""
                      }`}
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-ink">
                        {r.name}
                      </span>
                      <span className="text-[11.5px] text-stone-400">
                        {r.kind === "uptime" ? "Monitor down" : "Error rate"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-stone-400">
                      {kind?.label} {r.threshold}
                      {kind?.unit} · {kind?.hint}
                    </p>
                  </div>

                  {!demoMode && (
                    <button
                      type="button"
                      className="rounded-full p-1.5 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                      aria-label={`Delete ${r.name}`}
                      onClick={async () => {
                        if (!confirm(`Delete alert "${r.name}"?`)) return;
                        await api(`${apiBase}/alerts/${r.id}`, {
                          method: "DELETE",
                        });
                        refresh();
                      }}
                    >
                      <Icon name="x" size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {!demoMode && <NewRuleForm apiBase={apiBase} onDone={refresh} />}
    </div>
  );
}

function NewRuleForm({
  apiBase,
  onDone,
}: {
  apiBase: string;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<AlertRule["kind"]>("uptime");
  const [threshold, setThreshold] = useState(99);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`${apiBase}/alerts`, {
        method: "POST",
        json: { name, kind, threshold },
      });
      setName("");
      onDone();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create the rule.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Create a rule"
      sub={KINDS.find((k) => k.value === kind)?.hint}
    >
      <form
        onSubmit={submit}
        className="grid gap-3 sm:grid-cols-[2fr_1.4fr_1fr_auto]"
      >
        <input
          className="input"
          placeholder="Rule name, e.g. Checkout uptime"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <select
          className="input"
          value={kind}
          onChange={(e) => setKind(e.target.value as AlertRule["kind"])}
          aria-label="Rule type"
        >
          {KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label} …
            </option>
          ))}
        </select>
        <input
          className="input"
          type="number"
          min={0}
          max={100}
          value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
          aria-label="Threshold percent"
          required
        />
        <button className="btn-dark" disabled={busy}>
          <Icon name="plus" size={15} /> {busy ? "Saving…" : "Add rule"}
        </button>
      </form>
      {error && <p className="mt-2 text-[12.5px] text-red-600">{error}</p>}
    </Panel>
  );
}
