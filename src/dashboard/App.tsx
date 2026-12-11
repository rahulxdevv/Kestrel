import { useEffect, useState } from "react";
import { api } from "./lib/api";
import { usePath } from "./lib/router";
import { LogoMark } from "./components/Logo";
import { Login } from "./pages/Login";
import { Settings } from "./pages/Settings";
import { ShareView } from "./pages/ShareView";
import { Sites } from "./pages/Sites";
import { AiVisitors } from "./ui/AiVisitors";
import { Alerts } from "./ui/Alerts";
import { AskKestrel } from "./ui/AskKestrel";
import { Audience } from "./ui/Audience";
import { Content } from "./ui/Content";
import { Errors } from "./ui/Errors";
import { Events } from "./ui/Events";
import { Funnels } from "./ui/Funnels";
import { Overview } from "./ui/Overview";
import { Performance } from "./ui/Performance";
import { Realtime } from "./ui/Realtime";
import { Revenue } from "./ui/Revenue";
import { Retention } from "./ui/Retention";
import { Uptime } from "./ui/Uptime";

/** Every site-scoped page, keyed by the URL segment after /site/:id. */
const PAGES = {
  "": Overview,
  realtime: Realtime,
  revenue: Revenue,
  audience: Audience,
  ai: AiVisitors,
  content: Content,
  funnels: Funnels,
  events: Events,
  retention: Retention,
  performance: Performance,
  errors: Errors,
  uptime: Uptime,
  alerts: Alerts,
  ask: AskKestrel,
} as const;

type PageKey = keyof typeof PAGES;
const PAGE_KEYS = Object.keys(PAGES) as PageKey[];

const pagePattern = new RegExp(
  `^/site/([\\w-]+)(?:/(${[...PAGE_KEYS.filter(Boolean), "settings"].join("|")}))?/?$`,
);

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper">
      <div className="flex animate-pulse items-center gap-2.5 text-stone-400">
        <LogoMark size={28} />
        <span className="text-sm font-medium">Loading Kestrel…</span>
      </div>
    </div>
  );
}

export function App() {
  const path = usePath();
  const share = /^\/share\/([\w-]+)\/?$/.exec(path);
  const [auth, setAuth] = useState<{
    loggedIn: boolean;
    demoMode: boolean;
  } | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.key.toLowerCase() !== "m" ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        target?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "")
      )
        return;
      const enabled = localStorage.getItem("kestrel:sale-sound") !== "on";
      localStorage.setItem("kestrel:sale-sound", enabled ? "on" : "off");
      window.dispatchEvent(
        new CustomEvent("kestrel:sale-sound", { detail: { enabled } }),
      );
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    api<{ loggedIn: boolean; demoMode?: boolean }>("/api/auth/me")
      .then((r) =>
        setAuth({ loggedIn: r.loggedIn, demoMode: Boolean(r.demoMode) }),
      )
      .catch(() => setAuth({ loggedIn: false, demoMode: false }));
    const out = () => setAuth({ loggedIn: false, demoMode: false });
    window.addEventListener("kestrel:logout", out);
    return () => window.removeEventListener("kestrel:logout", out);
  }, []);

  if (auth === null) return <Splash />;
  if (share && !auth.demoMode) return <ShareView token={share[1]} />;

  const demoSiteId = "kestrel-demo";
  const route = pagePattern.exec(path);
  if (auth.demoMode) {
    const demoPage = route?.[1] === demoSiteId ? (route[2] ?? "") : undefined;
    if (demoPage === undefined)
      return <Overview siteId={demoSiteId} demoMode />;
    if (demoPage === "settings") return <Settings siteId={demoSiteId} />;
    const Page = PAGES[demoPage as PageKey] ?? Overview;
    return <Page siteId={demoSiteId} demoMode />;
  }

  if (!auth.loggedIn)
    return (
      <Login onLogin={() => setAuth({ loggedIn: true, demoMode: false })} />
    );

  const site = route;
  if (site) {
    const [, siteId, page] = site;
    if (page === "settings") return <Settings siteId={siteId} />;
    const Page = PAGES[(page ?? "") as PageKey] ?? Overview;
    return <Page siteId={siteId} />;
  }
  return <Sites />;
}
