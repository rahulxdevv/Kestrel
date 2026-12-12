import type { ReactNode } from "react";
import { fmtNumber } from "../lib/format";
import { Delta } from "../components/Sparkline";
import { Icon } from "../components/NavIcons";
import { Sparkline } from "./charts";

/** Small shared pieces for the dashboard pages: panels, KPI cards, badges. */

export function PageHead({
  title,
  sub,
  right,
}: {
  title: string;
  sub?: string;
  right?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-stone-500">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Panel({
  title,
  sub,
  right,
  className = "",
  children,
  pad = true,
}: {
  title?: ReactNode;
  sub?: string;
  right?: ReactNode;
  className?: string;
  children: ReactNode;
  pad?: boolean;
}) {
  return (
    <section className={`card overflow-hidden ${className}`}>
      {(title || right) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            {title && (
              <h2 className="truncate text-[14px] font-semibold">{title}</h2>
            )}
            {sub && <p className="mt-0.5 text-[12px] text-stone-500">{sub}</p>}
          </div>
          {right && (
            <div className="flex shrink-0 items-center gap-2">{right}</div>
          )}
        </div>
      )}
      <div className={pad ? "p-4" : ""}>{children}</div>
    </section>
  );
}

export function KpiCard({
  label,
  value,
  delta,
  previous,
  current,
  spark,
  color,
  hint,
}: {
  label: string;
  value: string;
  /** Percent change to show; omit when `previous`/`current` are provided. */
  delta?: number | null;
  previous?: number;
  current?: number;
  spark?: number[];
  color?: string;
  hint?: string;
}) {
  return (
    <div className="card px-4 pb-2 pt-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-stone-500">{label}</span>
        {previous !== undefined && current !== undefined ? (
          <Delta current={current} previous={previous} compact />
        ) : delta !== undefined && delta !== null ? (
          <span
            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums ${
              delta >= 0
                ? "bg-emerald-50 text-emerald-700"
                : "bg-red-50 text-red-600"
            }`}
          >
            {delta >= 0 ? "↑" : "↓"} {Math.abs(Math.round(delta * 10) / 10)}%
          </span>
        ) : null}
      </div>
      <div className="mt-1 text-[22px] font-semibold leading-tight tabular-nums">
        {value}
      </div>
      {hint && <div className="mt-0.5 text-[11px] text-stone-400">{hint}</div>}
      {spark && spark.length > 1 && (
        <div className="-mx-1 mt-2">
          <Sparkline values={spark} color={color} height={30} />
        </div>
      )}
    </div>
  );
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "good" | "warn" | "bad" | "neutral";
  children: ReactNode;
}) {
  const cls = {
    good: "bg-emerald-50 text-emerald-700",
    warn: "bg-amber-50 text-amber-700",
    bad: "bg-red-50 text-red-600",
    neutral: "bg-stone-100 text-stone-600",
  }[tone];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide ${cls}`}
    >
      {children}
    </span>
  );
}

export function StatusDot({ status }: { status: "up" | "down" | "unknown" }) {
  const cls =
    status === "up"
      ? "bg-emerald-500"
      : status === "down"
        ? "bg-red-500"
        : "bg-stone-300";
  return (
    <span
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${cls} ${status === "up" ? "" : ""}`}
    />
  );
}

export function Empty({
  children,
  icon = "database",
}: {
  children: ReactNode;
  icon?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100 text-stone-400">
        <Icon name={icon} size={19} />
      </span>
      <p className="max-w-sm text-sm text-stone-500">{children}</p>
    </div>
  );
}

export function Table({
  head,
  children,
}: {
  head: ReactNode[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[12px] text-stone-400">
            {head.map((h, i) => (
              <th
                key={i}
                className="whitespace-nowrap pb-2 pr-4 font-medium last:pr-0 last:text-right"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Td({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <td
      className={`max-w-[320px] truncate py-2 pr-4 align-middle ${className}`}
    >
      {children}
    </td>
  );
}

export function Num({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <td
      className={`py-2 pr-0 text-right align-middle tabular-nums ${className}`}
    >
      {children}
    </td>
  );
}

export function fmt(n: number) {
  return fmtNumber(n);
}
