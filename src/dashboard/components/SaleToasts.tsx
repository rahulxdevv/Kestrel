import { useEffect, useRef, useState } from "react";
import { Avatar } from "./Icons";
import { Icon } from "./NavIcons";
import type { LiveActivity } from "../lib/api";

/**
 * Top-right sale toasts, the way Quillbook pops "Cha-ching!" cards when a
 * payment lands. Sales arrive from the realtime feed; each id is announced
 * once, then the card fades after a few seconds.
 */
export function SaleToasts({ sales }: { sales: LiveActivity[] | undefined }) {
  const [toasts, setToasts] = useState<LiveActivity[]>([]);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!sales?.length) return;
    if (!seen.current) seen.current = new Set();
    const fresh = sales.filter(
      (s) => !seen.current!.has(s.sale_id ?? `${s.ts}-${s.visitor_id}`),
    );
    // The first poll of a session only marks what is already history.
    if (
      seen.current.size === 0 &&
      fresh.length === sales.length &&
      sales.length > 1
    )
      return;
    fresh.forEach((s) =>
      seen.current!.add(s.sale_id ?? `${s.ts}-${s.visitor_id}`),
    );
    if (!fresh.length) return;
    setToasts((prev) => [...prev, ...fresh].slice(-3));
    const ids = new Set(
      fresh.map((s) => s.sale_id ?? `${s.ts}-${s.visitor_id}`),
    );
    window.setTimeout(
      () =>
        setToasts((prev) =>
          prev.filter((s) => !ids.has(s.sale_id ?? `${s.ts}-${s.visitor_id}`)),
        ),
      5200,
    );
  }, [sales]);

  if (!toasts.length) return null;

  return (
    <div
      className="pointer-events-none fixed right-4 top-4 z-[60] flex w-[320px] flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((s) => {
        const id = s.sale_id ?? `${s.ts}-${s.visitor_id}`;
        const amount = new Intl.NumberFormat("en", {
          style: "currency",
          currency: s.currency ?? "USD",
        }).format((s.amount ?? 0) / 100);
        return (
          <div
            key={id}
            className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-stone-200/80 bg-white/95 p-3.5 shadow-lg shadow-stone-900/10 backdrop-blur"
            style={{
              animation: "kl-toast-in 0.28s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <span className="relative shrink-0">
              <Avatar
                id={s.visitor_id ?? "sale"}
                size={40}
                className="rounded-xl"
              />
              <span className="absolute -bottom-1 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white">
                <Icon name="dollar" size={10} />
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[13px] font-semibold text-ink">
                  {s.name ?? "New customer"}
                </span>
                <span className="shrink-0 text-[10.5px] text-stone-400">
                  now
                </span>
              </span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-stone-600">
                Cha-ching!{" "}
                {s.renewal ? "Another renewal for Team monthly" : "New payment"}
                : <b className="font-semibold text-ink">{amount}</b>
              </span>
            </span>
          </div>
        );
      })}
      <style>{`@keyframes kl-toast-in { from { opacity: 0; transform: translateY(-8px) scale(0.97); } to { opacity: 1; transform: none; } }`}</style>
    </div>
  );
}
