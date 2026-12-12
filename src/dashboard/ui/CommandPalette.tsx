import { useEffect, useMemo, useState } from "react";
import { navigate } from "../lib/router";
import { Icon } from "../components/NavIcons";
import { useTheme } from "./theme";

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  shortcut?: string;
  icon: string;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  siteId,
  onToggleSidebar,
  onOpenShortcuts,
  demoMode,
}: {
  open: boolean;
  onClose: () => void;
  siteId: string;
  onToggleSidebar: () => void;
  onOpenShortcuts: () => void;
  demoMode: boolean;
}) {
  const { theme, toggle } = useTheme();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const items: PaletteItem[] = useMemo(
    () => [
      { id: "go-overview", group: "Go to", label: "Overview", shortcut: "G O", icon: "overview", onSelect: () => navigate(`/site/${siteId}`) },
      { id: "go-live", group: "Go to", label: "Live", shortcut: "G L", icon: "pulse", onSelect: () => navigate(`/site/${siteId}/realtime`) },
      { id: "go-revenue", group: "Go to", label: "Revenue", shortcut: "G R", icon: "dollar", onSelect: () => navigate(`/site/${siteId}/revenue`) },
      { id: "go-audience", group: "Go to", label: "Audience", shortcut: "G V", icon: "users", onSelect: () => navigate(`/site/${siteId}/audience`) },
      { id: "go-ai", group: "Go to", label: "AI visitors", shortcut: "G I", icon: "sparkles", onSelect: () => navigate(`/site/${siteId}/ai`) },
      { id: "go-content", group: "Go to", label: "Content", shortcut: "G C", icon: "file", onSelect: () => navigate(`/site/${siteId}/content`) },
      { id: "go-funnels", group: "Go to", label: "Goals & funnels", shortcut: "G F", icon: "target", onSelect: () => navigate(`/site/${siteId}/funnels`) },
      { id: "go-events", group: "Go to", label: "Events", shortcut: "G E", icon: "layers", onSelect: () => navigate(`/site/${siteId}/events`) },
      { id: "go-retention", group: "Go to", label: "Retention", shortcut: "G T", icon: "refresh", onSelect: () => navigate(`/site/${siteId}/retention`) },
      { id: "go-perf", group: "Go to", label: "Performance", shortcut: "G P", icon: "zap", onSelect: () => navigate(`/site/${siteId}/performance`) },
      { id: "go-errors", group: "Go to", label: "Errors", shortcut: "G B", icon: "shield", onSelect: () => navigate(`/site/${siteId}/errors`) },
      { id: "go-uptime", group: "Go to", label: "Uptime", shortcut: "G U", icon: "server", onSelect: () => navigate(`/site/${siteId}/uptime`) },
      { id: "go-alerts", group: "Go to", label: "Alerts", shortcut: "G A", icon: "mail", onSelect: () => navigate(`/site/${siteId}/alerts`) },
      { id: "go-ask", group: "Go to", label: "Ask Kestrel", shortcut: "G Q", icon: "compass", onSelect: () => navigate(`/site/${siteId}/ask`) },
      ...(!demoMode
        ? [
            { id: "go-settings", group: "Go to", label: "Settings", shortcut: "G S", icon: "settings", onSelect: () => navigate(`/site/${siteId}/settings`) },
            { id: "go-sites", group: "Go to", label: "All websites", icon: "globe", onSelect: () => navigate("/") },
          ]
        : []),
      { id: "act-theme", group: "Actions", label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", shortcut: "T", icon: "sparkles", onSelect: toggle },
      { id: "act-sidebar", group: "Actions", label: "Toggle sidebar", shortcut: "[", icon: "layers", onSelect: onToggleSidebar },
      { id: "act-keys", group: "Actions", label: "Keyboard shortcuts", shortcut: "?", icon: "compass", onSelect: onOpenShortcuts },
    ],
    [demoMode, onOpenShortcuts, onToggleSidebar, siteId, theme, toggle],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q),
    );
  }, [items, query]);

  const groups = useMemo(() => {
    const map = new Map<string, PaletteItem[]>();
    for (const item of filtered) {
      if (!map.has(item.group)) map.set(item.group, []);
      map.get(item.group)!.push(item);
    }
    return Array.from(map.entries());
  }, [filtered]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-stone-100 px-3.5 py-2.5">
          <Icon name="search" size={16} className="text-stone-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages and actions…"
            className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-stone-400"
          />
          <kbd className="rounded border border-stone-200 px-1.5 py-0.5 font-mono text-[10px] text-stone-400">
            Esc
          </kbd>
        </div>

        <div className="kl-sidebar max-h-[360px] overflow-y-auto p-1.5">
          {groups.map(([group, list]) => (
            <div key={group} className="mb-2">
              <div className="px-2.5 py-1 text-[11px] font-medium text-stone-400">
                {group}
              </div>
              {list.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.onSelect();
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] text-stone-700 transition hover:bg-stone-100 hover:text-ink"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon name={item.icon} size={15} className="text-stone-400" />
                    <span>{item.label}</span>
                  </span>
                  {item.shortcut && (
                    <kbd className="rounded border border-stone-200 px-1.5 py-0.5 font-mono text-[10px] text-stone-400">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              ))}
            </div>
          ))}
          {groups.length === 0 && (
            <div className="py-8 text-center text-sm text-stone-400">
              No matches for &ldquo;{query}&rdquo;
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ShortcutsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  const general = [
    { keys: ["Ctrl", "K"], desc: "Open command palette" },
    { keys: ["/"], desc: "Quick search" },
    { keys: ["T"], desc: "Toggle light / dark theme" },
    { keys: ["["], desc: "Collapse / expand sidebar" },
    { keys: ["?"], desc: "Keyboard shortcuts" },
    { keys: ["Esc"], desc: "Close dialog" },
  ];

  const nav = [
    { keys: ["G", "O"], desc: "Overview" },
    { keys: ["G", "L"], desc: "Live" },
    { keys: ["G", "R"], desc: "Revenue" },
    { keys: ["G", "V"], desc: "Audience" },
    { keys: ["G", "I"], desc: "AI visitors" },
    { keys: ["G", "C"], desc: "Content" },
    { keys: ["G", "F"], desc: "Goals & funnels" },
    { keys: ["G", "E"], desc: "Events" },
    { keys: ["G", "T"], desc: "Retention" },
    { keys: ["G", "P"], desc: "Performance" },
    { keys: ["G", "B"], desc: "Errors" },
    { keys: ["G", "U"], desc: "Uptime" },
    { keys: ["G", "A"], desc: "Alerts" },
    { keys: ["G", "S"], desc: "Settings" },
  ];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] rounded-xl border border-stone-200 bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">Keyboard shortcuts</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-stone-400 hover:bg-stone-100 hover:text-ink"
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              General
            </div>
            <div className="space-y-2">
              {general.map((s) => (
                <div key={s.desc} className="flex items-center justify-between text-[12.5px]">
                  <span className="text-stone-500">{s.desc}</span>
                  <span className="flex gap-1">
                    {s.keys.map((k) => (
                      <kbd key={k} className="rounded border border-stone-200 px-1.5 py-0.5 font-mono text-[10.5px]">
                        {k}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              Navigation
            </div>
            <div className="space-y-1.5">
              {nav.map((s) => (
                <div key={s.desc} className="flex items-center justify-between text-[12.5px]">
                  <span className="text-stone-500">{s.desc}</span>
                  <span className="flex gap-1">
                    {s.keys.map((k) => (
                      <kbd key={k} className="rounded border border-stone-200 px-1.5 py-0.5 font-mono text-[10.5px]">
                        {k}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
