import { useEffect, useState, type ReactNode } from "react";
import { api, type Site } from "../lib/api";
import { navigate } from "../lib/router";
import { Chevron, Dropdown, itemCls } from "../components/Dropdown";
import { Favicon } from "../components/Icons";
import { LanguagePicker } from "../components/LanguagePicker";
import { Logo, LogoMark } from "../components/Logo";
import { Icon } from "../components/NavIcons";
import { CommandPalette, ShortcutsDialog } from "./CommandPalette";
import { useTheme } from "./theme";

export type Page =
  | "overview"
  | "realtime"
  | "revenue"
  | "audience"
  | "ai"
  | "content"
  | "funnels"
  | "events"
  | "retention"
  | "performance"
  | "errors"
  | "uptime"
  | "alerts"
  | "ask"
  | "settings";

interface NavItem {
  key: Page;
  label: string;
  icon: string;
  path: string;
}

const ANALYTICS: NavItem[] = [
  { key: "overview", label: "Overview", icon: "overview", path: "" },
  { key: "realtime", label: "Live", icon: "pulse", path: "/realtime" },
  { key: "revenue", label: "Revenue", icon: "dollar", path: "/revenue" },
  { key: "audience", label: "Audience", icon: "users", path: "/audience" },
  { key: "ai", label: "AI visitors", icon: "sparkles", path: "/ai" },
  { key: "content", label: "Content", icon: "file", path: "/content" },
];

const CONVERSION: NavItem[] = [
  {
    key: "funnels",
    label: "Goals & funnels",
    icon: "target",
    path: "/funnels",
  },
  { key: "events", label: "Events", icon: "layers", path: "/events" },
  { key: "retention", label: "Retention", icon: "refresh", path: "/retention" },
];

const HEALTH: NavItem[] = [
  {
    key: "performance",
    label: "Performance",
    icon: "zap",
    path: "/performance",
  },
  { key: "errors", label: "Errors", icon: "shield", path: "/errors" },
  { key: "uptime", label: "Uptime", icon: "server", path: "/uptime" },
  { key: "alerts", label: "Alerts", icon: "mail", path: "/alerts" },
];

const TOOLS: NavItem[] = [
  { key: "ask", label: "Quick answers", icon: "compass", path: "/ask" },
];

function SiteSwitcher({
  site,
  sites,
  compact = false,
}: {
  site: Site;
  sites: Site[];
  compact?: boolean;
}) {
  return (
    <Dropdown
      className="w-full"
      button={
        <span
          className={`flex w-full items-center justify-center gap-2 rounded-xl px-2 py-1.5 text-center transition hover:bg-stone-100 ${
            compact ? "max-w-[200px]" : ""
          }`}
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-100 ring-1 ring-stone-200">
            <Favicon domain={site.domain} size={15} />
          </span>
          <span className="min-w-0 truncate text-[13.5px] font-semibold leading-tight text-ink">
            {site.name}
          </span>
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0 text-stone-400"
            aria-hidden="true"
          >
            <path d="m7 15 5 5 5-5" />
            <path d="m7 9 5-5 5 5" />
          </svg>
        </span>
      }
    >
      {(close) => (
        <>
          <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            Websites
          </div>
          {sites.map((s) => (
            <button
              key={s.id}
              className={itemCls(s.id === site.id)}
              onClick={() => {
                close();
                navigate(`/site/${s.id}`);
              }}
            >
              <Favicon domain={s.domain} size={16} />
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
              {s.id === site.id && (
                <Icon name="check" size={14} className="text-stone-400" />
              )}
            </button>
          ))}
          <div className="my-1" />
          <button
            className={itemCls(false)}
            onClick={() => {
              close();
              navigate("/");
            }}
          >
            <Icon name="globe" size={15} /> All websites
          </button>
          <button
            className={itemCls(false)}
            onClick={() => {
              close();
              navigate(`/site/${site.id}/settings`);
            }}
          >
            <Icon name="settings" size={15} /> Site settings
          </button>
        </>
      )}
    </Dropdown>
  );
}

function DemoSiteBadge({
  site,
  compact = false,
}: {
  site: Site;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex w-full items-center gap-2 rounded-xl px-1.5 py-1.5 ${compact ? "max-w-[200px]" : ""}`}
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-100 ring-1 ring-stone-200">
        <Favicon domain={site.domain} size={15} />
      </span>
      <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold leading-tight text-ink">
        {site.name}
      </span>
      <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-700">
        Demo
      </span>
    </div>
  );
}

function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
      className={
        compact
          ? "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-ink"
          : "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] text-stone-600 transition hover:bg-white/70 hover:text-ink"
      }
    >
      {/* Sun in light mode, moon in dark: the button shows the theme you are on. */}
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        className={dark ? "text-amber-400" : "text-stone-400"}
        aria-hidden="true"
      >
        {dark ? (
          <path d="M20.4 14.2A8.5 8.5 0 0 1 9.8 3.6a8.5 8.5 0 1 0 10.6 10.6Z" />
        ) : (
          <path d="M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0-13v2m0 13v2m9.5-9.5h-2m-15 0h-2m16.3-6-1.5 1.5M6.2 17.8l-1.5 1.5m0-14.6 1.5 1.5m11.6 11.6 1.5 1.5" />
        )}
      </svg>
      {!compact && (dark ? "Dark theme" : "Light theme")}
      {!compact && (
        <span
          className={`ml-auto flex h-[18px] w-8 items-center rounded-full p-0.5 transition ${dark ? "bg-stone-500" : "bg-stone-300"}`}
        >
          <span
            className={`h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${dark ? "translate-x-[14px]" : ""}`}
          />
        </span>
      )}
    </button>
  );
}

function Group({
  title,
  items,
  siteId,
  active,
  online = 0,
  collapsed = false,
  mobile = false,
}: {
  title?: string;
  items: NavItem[];
  siteId: string;
  active: Page;
  online?: number;
  collapsed?: boolean;
  mobile?: boolean;
}) {
  return (
    <div
      className={mobile ? "flex shrink-0 items-center gap-1" : "space-y-0.5"}
    >
      {title && !mobile && !collapsed && (
        <div className="px-3 pb-1 pt-4 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-stone-400/80">
          {title}
        </div>
      )}
      {items.map((item) => {
        const isActive = active === item.key;
        const cls = mobile
          ? `flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] transition ${
              isActive
                ? "bg-stone-100 font-semibold text-ink"
                : "text-stone-500 hover:text-ink"
            }`
          : `flex w-full items-center ${collapsed ? "justify-center px-2" : "justify-between px-3"} rounded-xl py-[6px] text-[13px] transition ${
              isActive
                ? "border border-stone-200/80 bg-[var(--k-card-hover)] font-semibold text-ink"
                : "border border-transparent text-stone-500 hover:bg-stone-100/60 hover:text-ink"
            }`;
        return (
          <button
            key={item.key}
            title={collapsed ? item.label : undefined}
            className={cls}
            onClick={() => navigate(`/site/${siteId}${item.path}`)}
          >
            <span className="flex items-center gap-2.5">
              <Icon
                name={item.icon}
                size={16}
                strokeWidth={isActive ? 2 : 1.7}
                className={isActive ? "text-ink" : "text-stone-400"}
              />
              {!collapsed && <span>{item.label}</span>}
            </span>
            {item.key === "realtime" && !mobile && !collapsed && (
              <span className="flex items-center gap-1.5 text-[12px] font-medium tabular-nums text-stone-500">
                <span
                  className={`h-2 w-2 rounded-full ${online > 0 ? "bg-rust" : "bg-stone-300"}`}
                />
                <span>{online}</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Shell({
  site,
  sites,
  active,
  online,
  demoMode = false,
  children,
}: {
  site: Site;
  sites: Site[];
  active: Page;
  online: number;
  demoMode?: boolean;
  children: ReactNode;
}) {
  const { toggle: toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    let gPending = false;
    let gTimer: number | null = null;
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const inInput =
        t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setShortcutsOpen(false);
        return;
      }
      if (inInput) return;
      if (e.key === "/") {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (e.key === "[") {
        e.preventDefault();
        setCollapsed((c) => !c);
        return;
      }
      if (e.key.toLowerCase() === "t" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        toggleTheme();
        return;
      }
      if (gPending) {
        gPending = false;
        if (gTimer) window.clearTimeout(gTimer);
        const map: Record<string, string> = {
          o: "",
          l: "/realtime",
          r: "/revenue",
          v: "/audience",
          i: "/ai",
          c: "/content",
          f: "/funnels",
          e: "/events",
          t: "/retention",
          p: "/performance",
          b: "/errors",
          u: "/uptime",
          a: "/alerts",
          q: "/ask",
          s: "/settings",
        };
        const sub = map[e.key.toLowerCase()];
        if (sub !== undefined && (sub !== "/settings" || !demoMode)) {
          e.preventDefault();
          navigate(`/site/${site.id}${sub}`);
        }
        return;
      }
      if (e.key.toLowerCase() === "g" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        gPending = true;
        gTimer = window.setTimeout(() => {
          gPending = false;
        }, 900);
      }
    };
    const onToggleSidebar = () => setCollapsed((c) => !c);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("kestrel:toggle-sidebar", onToggleSidebar);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("kestrel:toggle-sidebar", onToggleSidebar);
      if (gTimer) window.clearTimeout(gTimer);
    };
  }, [demoMode, site.id, toggleTheme]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.dispatchEvent(new Event("kestrel:logout"));
  }

  return (
    <div className="kl-stage min-h-screen text-ink">
      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col px-3 py-3.5 transition-all duration-200 lg:flex ${
          collapsed ? "w-[60px]" : "w-[236px]"
        }`}
        style={{ backgroundColor: "var(--k-deep)" }}
      >
        <div
          className={`flex items-center ${collapsed ? "justify-center" : "gap-1"}`}
        >
          {collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              title="Expand sidebar ([)"
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-stone-100"
            >
              <LogoMark size={22} />
            </button>
          ) : (
            <SiteSwitcher site={site} sites={sites} />
          )}
        </div>

        {/* Quick Search / Command Palette trigger */}
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          title="Search (Ctrl+K)"
          className={`mt-3 flex items-center rounded-full px-3 py-2 text-[13.5px] text-stone-500 transition hover:bg-stone-100/60 hover:text-ink ${
            collapsed ? "justify-center px-2" : "justify-between"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Icon name="search" size={16} strokeWidth={1.7} className="text-stone-400" />
            {!collapsed && <span>Search</span>}
          </span>
          {!collapsed && (
            <span className="flex items-center gap-1">
              <kbd className="rounded-full border border-stone-200 px-2 py-0.5 font-sans text-[10px] font-medium text-stone-400">
                Ctrl
              </kbd>
              <kbd className="rounded-full border border-stone-200 px-1.5 py-0.5 font-sans text-[10px] font-medium text-stone-400">
                K
              </kbd>
            </span>
          )}
        </button>

        {/* Top quick link (Quick answers / Ask Kestrel) */}
        <div className="mt-0.5">
          <Group items={TOOLS} siteId={site.id} active={active} collapsed={collapsed} />
        </div>

        {/* Scrollable grouped navigation with subtle bottom fade */}
        <div className="relative mt-1 min-h-0 flex-1">
          <nav
            className="kl-sidebar h-full overflow-y-auto pb-8"
            aria-label="Dashboard"
          >
            <Group
              title="Analytics"
              items={[...ANALYTICS, ...CONVERSION]}
              siteId={site.id}
              active={active}
              online={online}
              collapsed={collapsed}
            />
            <Group
              title="Health"
              items={HEALTH}
              siteId={site.id}
              active={active}
              collapsed={collapsed}
            />
          </nav>
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-8"
            style={{
              background:
                "linear-gradient(to bottom, transparent, var(--k-deep))",
            }}
          />
        </div>

        {/* Clean pinned footer */}
        <div className="mt-2 space-y-1 pt-1">
          {!demoMode && (
            <button
              onClick={() => navigate(`/site/${site.id}/settings`)}
              title={collapsed ? "Settings" : undefined}
              className={`flex w-full items-center ${collapsed ? "justify-center px-2" : "gap-2.5 px-3"} rounded-xl py-[6px] text-[13px] transition ${
                active === "settings"
                  ? "border border-stone-200/80 bg-[var(--k-card-hover)] font-semibold text-ink"
                  : "border border-transparent text-stone-500 hover:bg-stone-100/60 hover:text-ink"
              }`}
            >
              <Icon
                name="settings"
                size={16}
                strokeWidth={active === "settings" ? 2 : 1.7}
                className={active === "settings" ? "text-ink" : "text-stone-400"}
              />
              {!collapsed && "Settings"}
            </button>
          )}

          {!collapsed && (
            <div className="flex items-center justify-between px-1 pt-0.5">
              <LanguagePicker />
              <ThemeToggle compact />
            </div>
          )}

          {collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              title="Expand sidebar ([)"
              className="flex w-full justify-center rounded-full p-2 text-stone-400 hover:bg-stone-100/60 hover:text-ink"
            >
              <Icon name="chevronRight" size={15} />
            </button>
          ) : (
            <div className="flex items-center justify-between rounded-full px-2 py-1.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-400 ring-1 ring-stone-200">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="8" r="4" />
                    <path d="M5 20a7 7 0 0 1 14 0" />
                  </svg>
                </span>
                <span className="truncate text-[13px] font-medium text-ink">
                  {demoMode ? "Guest" : "Admin"}
                </span>
              </div>
              {!demoMode && (
                <button
                  onClick={logout}
                  className="rounded-full px-2 py-1 text-[11px] text-stone-400 transition hover:bg-stone-100 hover:text-ink"
                  title="Sign out"
                >
                  Log out
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      <div className={`transition-all duration-200 lg:p-2 ${collapsed ? "lg:pl-[60px]" : "lg:pl-[236px]"}`}>
        <div className="kl-panel-frame min-h-screen overflow-hidden lg:min-h-[calc(100vh-16px)] lg:rounded-[16px] lg:border">
          {/* Mobile header */}
        <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-paper/90 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-2.5">
            <a
              href="/app"
              onClick={(e) => {
                e.preventDefault();
                navigate("/");
              }}
              className="flex items-center gap-2"
            >
              <LogoMark size={24} />
              <span className="text-sm font-semibold">Kestrel</span>
            </a>
            <div className="flex items-center gap-2">
              {demoMode ? (
                <DemoSiteBadge site={site} compact />
              ) : (
                <SiteSwitcher site={site} sites={sites} compact />
              )}
              <ThemeToggle compact />
            </div>
          </div>
          <nav
            className="flex gap-1 overflow-x-auto px-2 pb-2"
            aria-label="Dashboard"
          >
            {[...ANALYTICS, ...CONVERSION, ...HEALTH, ...TOOLS].map((item) => {
              const isActive = active === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => navigate(`/site/${site.id}${item.path}`)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] ${
                    isActive
                      ? "bg-white font-medium text-ink shadow-card"
                      : "text-stone-500 hover:text-ink"
                  }`}
                >
                  <Icon name={item.icon} size={15} /> {item.label}
                </button>
              );
            })}
            {!demoMode && (
              <button
                onClick={() => navigate(`/site/${site.id}/settings`)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] ${
                  active === "settings"
                    ? "bg-white font-medium text-ink shadow-card"
                    : "text-stone-500 hover:text-ink"
                }`}
              >
                <Icon name="settings" size={16} /> Settings
              </button>
            )}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-3 pb-16 pt-3 sm:px-5 lg:px-6 lg:pt-5">
          {children}
        </main>
        </div>
      </div>

      {demoMode && (
        <div
          className="pointer-events-none fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-stone-200/80 px-3.5 py-1.5 text-[11.5px] font-medium text-stone-500 shadow-lg backdrop-blur-md"
          style={{
            background: "color-mix(in srgb, var(--k-card) 72%, transparent)",
          }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-rust" />
          <span>Demo Showcase</span>
        </div>
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        siteId={site.id}
        onToggleSidebar={() => setCollapsed((c) => !c)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        demoMode={demoMode}
      />
      <ShortcutsDialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}
