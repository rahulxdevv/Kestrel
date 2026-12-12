import { useState, type ReactNode } from "react";
import { createAvatar } from "@dicebear/core";
import * as lorelei from "@dicebear/lorelei";
import {
  siAndroid,
  siApple,
  siArc,
  siBaidu,
  siBluesky,
  siBrave,
  siClaude,
  siDeepseek,
  siDevdotto,
  siDiscord,
  siDuckduckgo,
  siEcosia,
  siFacebook,
  siFirefoxbrowser,
  siGmail,
  siGithub,
  siGithubcopilot,
  siGoogle,
  siGooglechrome,
  siGooglegemini,
  siInstagram,
  siIos,
  siLinux,
  siMacos,
  siMastodon,
  siMedium,
  siOpera,
  siPerplexity,
  siPinterest,
  siProducthunt,
  siReddit,
  siSafari,
  siSubstack,
  siTelegram,
  siThreads,
  siTiktok,
  siVivaldi,
  siWhatsapp,
  siX,
  siYcombinator,
  siYoutube,
} from "simple-icons";
import { FcGoogle, FcLinux } from "react-icons/fc";
import {
  FaAndroid,
  FaApple,
  FaBrave,
  FaChrome,
  FaEdge,
  FaFirefoxBrowser,
  FaLinkedin,
  FaOpera,
  FaSafari,
  FaWindows,
  FaYahoo,
} from "react-icons/fa6";
import { RiEdgeNewFill, RiOpenaiFill } from "react-icons/ri";
import { domainForSource } from "../../shared/sources";
import { Icon } from "./NavIcons";

export function Favicon({
  domain,
  size = 18,
  fallback,
}: {
  domain?: string | null;
  size?: number;
  fallback?: ReactNode;
}) {
  const [broken, setBroken] = useState(false);
  if (!domain) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded text-stone-400"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        {fallback ?? <LinkIcon size={size} />}
      </span>
    );
  }
  const host = domain.split("/")[0].replace(/^www\./, "");
  if (!broken && host.includes(".") && !host.includes("localhost")) {
    return (
      <img
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`}
        width={size}
        height={size}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
        className="shrink-0 rounded-[4px] object-contain"
        style={{ width: size, height: size }}
        aria-hidden="true"
      />
    );
  }
  const label = (host.split(".")[0] || host).slice(0, 1).toUpperCase();
  const hash =
    [...host].reduce(
      (value, character) => value * 31 + character.charCodeAt(0),
      0,
    ) >>> 0;
  const colors = [
    ["#e8f1fb", "#2862a8"],
    ["#e9f4ed", "#2c7650"],
    ["#f8eee6", "#a75b35"],
    ["#f0ebf8", "#7254a2"],
    ["#fff4dc", "#956b17"],
  ];
  const [background, foreground] = colors[hash % colors.length];
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-md font-semibold"
      style={{
        width: size,
        height: size,
        backgroundColor: background,
        color: foreground,
        fontSize: Math.max(9, Math.round(size * 0.62)),
      }}
      aria-hidden="true"
    >
      {label}
    </span>
  );
}

export function LinkIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    >
      <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
    </svg>
  );
}

export function SourceIcon({
  source,
  domain,
  size,
}: {
  source: string | null;
  domain?: string | null;
  size?: number;
}) {
  const s = size ?? 16;
  const raw = (source ?? "").trim();
  const lower = raw.toLowerCase();
  if (!raw || lower === "direct/none" || lower === "direct") {
    return <Favicon size={s} />;
  }
  if (lower === "google" || lower.includes("google.")) {
    return <FcGoogle size={s} className="shrink-0" aria-label="Google" />;
  }
  if (lower === "yahoo" || lower.includes("yahoo.com")) {
    return <FaYahoo size={s} color="#6001D2" className="shrink-0" aria-label="Yahoo" />;
  }
  if (lower.includes("linkedin")) {
    return <FaLinkedin size={s} color="#0A66C2" className="shrink-0" aria-label="LinkedIn" />;
  }
  if (lower.includes("chatgpt") || lower.includes("openai")) {
    return <RiOpenaiFill size={s} className="shrink-0 text-ink" aria-label="ChatGPT" />;
  }
  if (lower === "bing" || lower.includes("bing.com")) {
    return <Favicon domain="bing.com" size={s} />;
  }
  const local = LOCAL_SOURCE_ICONS[raw] ?? findBrand(LOCAL_SOURCE_ICONS, lower);
  if (local) return <LocalBrandIcon icon={local} size={s} />;
  const brand = SOURCE_BRANDS[raw];
  if (brand)
    return (
      <SourceBrandIcon
        key={raw}
        slug={brand.slug}
        color={brand.color}
        source={raw}
        domain={domain}
        size={s}
      />
    );
  return (
    <Favicon
      domain={
        domainForSource(raw) ??
        domain ??
        (raw.includes(".") ? raw : null)
      }
      size={s}
    />
  );
}

/** Official Bing geometric blue mark. */
function BingColorMark({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className="shrink-0"
      role="img"
      aria-label="Bing"
    >
      <path fill="#008373" d="M5 3v16.5l4.2 2.4 9.8-5.6v-4.2l-6.4-2.3 1.4 3.5 2.4 1.1-7.2 4.1V5.2L5 3z" />
    </svg>
  );
}

/** Official Yahoo purple Y! mark. */
function YahooColorMark({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className="shrink-0"
      role="img"
      aria-label="Yahoo"
    >
      <path fill="#6001D2" d="M3 5h4.2l3.1 7.1L13.5 5H17l-5.6 11.4V20H8.1v-3.6L3 5zm14.5 9.2 2.5-7h2.4l-2.5 7h-2.4zm-.4 3.3a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0z" />
    </svg>
  );
}

/** Official 4-color Google G mark. */
function GoogleColorMark({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className="shrink-0"
      role="img"
      aria-label="Google"
    >
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46c-.28 1.5-1.12 2.77-2.39 3.62v3.01h3.87c2.26-2.08 3.58-5.15 3.58-8.84z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.89l-3.87-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29a7.17 7.17 0 0 1 0-4.58V6.6H1.27a12 12 0 0 0 0 10.8l4-3.11z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4 3.11c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

/**
 * Check if a hex brand color is too dark to be seen on a dark charcoal surface.
 * Those marks render with `currentColor` so they adapt cleanly to both themes.
 */
function isDarkHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum < 55;
}

const SOURCE_BRANDS: Record<string, { slug: string; color: string }> = {
  DuckDuckGo: { slug: "duckduckgo", color: "de5833" },
  Yandex: { slug: "yandex", color: "fc3f1d" },
  Baidu: { slug: "baidu", color: "2932e1" },
  Ecosia: { slug: "ecosia", color: "008009" },
  "Brave Search": { slug: "brave", color: "fb542b" },
  Copilot: { slug: "githubcopilot", color: "258ffa" },
  Grok: { slug: "x", color: "111111" },
  LinkedIn: { slug: "linkedin", color: "0a66c2" },
  Facebook: { slug: "facebook", color: "0866ff" },
  Bluesky: { slug: "bluesky", color: "0285ff" },
  "Dev.to": { slug: "devdotto", color: "0a0a0a" },
  Gmail: { slug: "gmail", color: "ea4335" },
  Outlook: { slug: "microsoftoutlook", color: "0078d4" },
  WhatsApp: { slug: "whatsapp", color: "25d366" },
  Telegram: { slug: "telegram", color: "2aabee" },
  Discord: { slug: "discord", color: "5865f2" },
  "Product Hunt": { slug: "producthunt", color: "da552f" },
};

/**
 * A bundled simple-icons glyph in the brand's own colour. Rendering the path
 * locally (instead of fetching a CDN image) keeps every mark crisp, offline
 * and identical to the platform's real icon.
 */
function SourceBrandIcon({
  slug,
  color,
  source,
  domain,
  size,
}: {
  slug: string;
  color: string;
  source: string;
  domain?: string | null;
  size: number;
}) {
  const brand = SIMPLE_ICON_BRANDS[slug];
  if (brand)
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        className={`shrink-0 ${isDarkHex(color) ? "text-ink" : ""}`}
        role="img"
        aria-label={source}
      >
        <path
          fill={isDarkHex(color) ? "currentColor" : `#${color}`}
          d={brand.path}
        />
      </svg>
    );
  // Brands simple-icons 16 does not ship (LinkedIn, Bing, Yahoo…): a favicon
  // tile keeps the row uniform instead of an edited or missing mark.
  return (
    <Favicon domain={domainForSource(source) ?? domain ?? null} size={size} />
  );
}

/**
 * The LinkedIn wordmark as one path, so the platform renders a real mark
 * instead of a generic tile. simple-icons 16 no longer ships it.
 */
const LINKEDIN_MARK: LocalBrand = {
  title: "LinkedIn",
  hex: "0a66c2",
  path: "M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.55V9h3.57v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.72v20.55C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.72C24 .77 23.2 0 22.22 0z",
};

/** Simple-icons paths for brands not already bundled as local marks. */
const SIMPLE_ICON_BRANDS: Record<string, { path: string }> = {
  linkedin: { path: LINKEDIN_MARK.path },
  duckduckgo: { path: siDuckduckgo.path },
  ecosia: { path: siEcosia.path },
  baidu: { path: siBaidu.path },
  brave: { path: siBrave.path },
  githubcopilot: { path: siGithubcopilot.path },
  facebook: { path: siFacebook.path },
  bluesky: { path: siBluesky.path },
  devdotto: { path: siDevdotto.path },
  gmail: { path: siGmail.path },
  whatsapp: { path: siWhatsapp.path },
  telegram: { path: siTelegram.path },
  discord: { path: siDiscord.path },
  producthunt: { path: siProducthunt.path },
};

/** One glyph per acquisition channel, so rows stay legible without a favicon request. */
const CHANNEL_ICON: Record<string, string> = {
  Direct: "globe",
  "Organic Search": "search",
  "Organic Social": "message",
  AI: "sparkles",
  Referral: "externalLink",
  Email: "mail",
  Paid: "creditCard",
};

export function ChannelIcon({
  channel,
  size = 17,
}: {
  channel: string | null;
  size?: number;
}) {
  const name = CHANNEL_ICON[channel ?? ""] ?? "globe";
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center text-stone-500"
      aria-hidden="true"
    >
      <Icon name={name} size={size} />
    </span>
  );
}

export function BrowserIcon({
  name,
  size,
}: {
  name: string | null;
  size?: number;
}) {
  const s = size ?? 18;
  const key = (name ?? "").trim().toLowerCase();
  if (key.includes("chrome") || key.includes("chromium")) {
    return <FaChrome size={s} color="#4285F4" className="shrink-0" aria-label="Chrome" />;
  }
  if (key.includes("edge")) {
    return <RiEdgeNewFill size={s} color="#0078D4" className="shrink-0" aria-label="Edge" />;
  }
  if (key.includes("firefox")) {
    return <FaFirefoxBrowser size={s} color="#FF7139" className="shrink-0" aria-label="Firefox" />;
  }
  if (key.includes("safari")) {
    return <FaSafari size={s} color="#006CFF" className="shrink-0" aria-label="Safari" />;
  }
  if (key.includes("brave")) {
    return <FaBrave size={s} color="#FB542B" className="shrink-0" aria-label="Brave" />;
  }
  if (key.includes("opera")) {
    return <FaOpera size={s} color="#FF1B2D" className="shrink-0" aria-label="Opera" />;
  }
  const brand = key ? findBrand(LOCAL_BROWSER_ICONS, key) : null;
  return brand ? (
    <LocalBrandIcon icon={brand} size={s} />
  ) : (
    <Favicon size={s} fallback={<Icon name="browser" size={s} />} />
  );
}

export function OSIcon({ name, size }: { name: string | null; size?: number }) {
  const s = size ?? 18;
  const key = (name ?? "").trim().toLowerCase();
  if (key.includes("windows")) {
    return <FaWindows size={s} color="#00A4EF" className="shrink-0" aria-label="Windows" />;
  }
  if (key.includes("mac") || key === "ios" || key.includes("ipados") || key.includes("iphone") || key.includes("ipad")) {
    return <FaApple size={s} className="shrink-0 text-ink" aria-label={name ?? "Apple"} />;
  }
  if (key.includes("android")) {
    return <FaAndroid size={s} color="#3DDC84" className="shrink-0" aria-label="Android" />;
  }
  if (key.includes("linux") || key.includes("ubuntu")) {
    return <FcLinux size={s} className="shrink-0" aria-label="Linux" />;
  }
  const brand = key ? findBrand(LOCAL_OS_ICONS, key) : null;
  return brand ? (
    <LocalBrandIcon icon={brand} size={s} />
  ) : (
    <Favicon size={s} fallback={<Icon name="cpu" size={s} />} />
  );
}

function findBrand(
  map: Record<string, LocalBrand>,
  lowerKey: string,
): LocalBrand | null {
  for (const [k, v] of Object.entries(map)) {
    const lk = k.toLowerCase();
    if (lowerKey === lk || lowerKey.includes(lk)) return v;
  }
  return null;
}

/** OpenAI's mark is not in simple-icons 16; drawn from the official logo geometry. */
const OPENAI_MARK: LocalBrand = {
  title: "ChatGPT",
  hex: "000000",
  path: "M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6 6 0 0 0 10.74 0a6.06 6.06 0 0 0-5.78 4.21 6 6 0 0 0-4 2.9 6.06 6.06 0 0 0 .75 7.07 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A6 6 0 0 0 13.24 24a6.06 6.06 0 0 0 5.78-4.22 6 6 0 0 0 4-2.9 6.06 6.06 0 0 0-.74-7.06zm-9.06 12.61a4.5 4.5 0 0 1-2.9-1.05l.14-.08 4.78-2.76a.78.78 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.52 4.52 0 0 1-4.47 4.51zM3.6 18.31a4.47 4.47 0 0 1-.54-3.02l.14.09 4.78 2.76a.78.78 0 0 0 .78 0l5.84-3.37v2.33a.07.07 0 0 1-.03.06l-4.83 2.79a4.5 4.5 0 0 1-6.14-1.64zM2.34 6.37a4.5 4.5 0 0 1 2.36-1.97v5.68a.78.78 0 0 0 .39.68l5.81 3.35-2.02 1.17a.07.07 0 0 1-.07 0l-4.83-2.79a4.5 4.5 0 0 1-1.64-6.12zm16.69 3.88-5.84-3.38 2.02-1.16a.07.07 0 0 1 .07 0l4.83 2.79a4.51 4.51 0 0 1-.68 8.1v-5.67a.79.79 0 0 0-.4-.68zm2.01-3.02-.14-.09-4.77-2.77a.78.78 0 0 0-.79 0L9.5 7.74V5.41a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66zM8.31 12.86l-2.02-1.17a.07.07 0 0 1-.04-.05V6.06a4.5 4.5 0 0 1 2.33-3.94v5.68a.78.78 0 0 0 .39.67l5.84 3.37-2.02 1.17a.07.07 0 0 1-.07 0zm1.1-2.36 2.91-1.68 2.92 1.68v3.37l-2.92 1.68-2.91-1.68z",
};

type LocalBrand = { path: string; hex: string; title: string };
const LOCAL_SOURCE_ICONS: Record<string, LocalBrand> = {
  X: siX,
  Google: siGoogle,
  GitHub: siGithub,
  Instagram: siInstagram,
  Reddit: siReddit,
  YouTube: siYoutube,
  LinkedIn: LINKEDIN_MARK,
  // AI assistants and social platforms get crisp bundled marks instead of CDN images.
  ChatGPT: OPENAI_MARK,
  Claude: siClaude,
  Perplexity: siPerplexity,
  Gemini: siGooglegemini,
  DeepSeek: siDeepseek,
  Threads: siThreads,
  TikTok: siTiktok,
  Pinterest: siPinterest,
  Mastodon: siMastodon,
  Medium: siMedium,
  Substack: siSubstack,
  "Hacker News": siYcombinator,
};
const LOCAL_BROWSER_ICONS: Record<string, LocalBrand> = {
  Chrome: siGooglechrome,
  "Chrome WebView": siGooglechrome,
  Firefox: siFirefoxbrowser,
  "Mobile Safari": siSafari,
  Safari: siSafari,
  Opera: siOpera,
  Brave: siBrave,
  Arc: siArc,
  Vivaldi: siVivaldi,
};
const LOCAL_OS_ICONS: Record<string, LocalBrand> = {
  "Mac OS": siApple,
  macOS: siApple,
  iOS: siApple,
  iPadOS: siApple,
  Android: siAndroid,
  Linux: siLinux,
};

function LocalBrandIcon({ icon, size }: { icon: LocalBrand; size: number }) {
  const adapt = isDarkHex(icon.hex);
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`shrink-0 ${adapt ? "text-ink" : ""}`}
      role="img"
      aria-label={icon.title}
    >
      <path fill={adapt ? "currentColor" : `#${icon.hex}`} d={icon.path} />
    </svg>
  );
}

const DEVICE_ICON: Record<string, string> = {
  Mobile: "smartphone",
  Tablet: "tablet",
  Desktop: "monitor",
};

export function DeviceIcon({
  name,
  size = 18,
}: {
  name: string | null;
  size?: number;
}) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center text-stone-500"
      aria-hidden="true"
    >
      <Icon name={DEVICE_ICON[name ?? ""] ?? "monitor"} size={size} />
    </span>
  );
}

/**
 * Every country gets a real flag. The image comes from flagcdn (public-domain flag artwork), and
 * the hand-drawn shapes below are only the offline fallback when that request fails.
 */
export function Flag({ cc, size = 18 }: { cc: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  const code =
    cc && cc.length === 2 && cc !== "XX" && cc !== "T1"
      ? cc.toUpperCase()
      : null;
  const width = Math.round(size * 1.5);
  if (!code) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center text-stone-400"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <Icon name="globe" size={size - 3} />
      </span>
    );
  }
  if (broken) {
    if (FLAG_SHAPES[code]) {
      return (
        <svg
          viewBox="0 0 24 16"
          width={width}
          height={size}
          className="shrink-0 rounded-[2px] border border-black/10"
          role="img"
          aria-label={`${code} flag`}
        >
          {FLAG_SHAPES[code]}
        </svg>
      );
    }
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center text-stone-400"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <Icon name="globe" size={size - 3} />
      </span>
    );
  }
  return (
    <img
      src={`https://flagcdn.com/w80/${code.toLowerCase()}.png`}
      width={width}
      height={size}
      className="shrink-0 rounded-[2px] border border-black/10 object-cover"
      alt=""
      loading="lazy"
      onError={() => setBroken(true)}
    />
  );
}

const FLAG_SHAPES: Record<string, ReactNode> = {
  US: (
    <g>
      {Array.from({ length: 13 }, (_, i) => (
        <rect
          key={i}
          y={(16 / 13) * i}
          width="24"
          height={16 / 13}
          fill={i % 2 ? "#fff" : "#b22234"}
        />
      ))}
      <rect width="10.5" height="8.6" fill="#3c3b6e" />
      {[
        [2, 2],
        [5, 2],
        [8, 2],
        [3.5, 4.4],
        [6.5, 4.4],
        [2, 6.8],
        [5, 6.8],
        [8, 6.8],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r=".55" fill="#fff" />
      ))}
    </g>
  ),
  CA: (
    <g>
      <rect width="24" height="16" fill="#fff" />
      <rect width="5.2" height="16" fill="#d80621" />
      <rect x="18.8" width="5.2" height="16" fill="#d80621" />
      <path
        d="m12 3 1.1 2.2 1.8-.5-.9 2 2 1.1-2 .8.8 2.1-1.7-.8-.7 2.8-.8-2.8-1.7.8.7-2.1-1.9-.8 1.9-1.1-.8-2 1.8.5Z"
        fill="#d80621"
      />
    </g>
  ),
  IN: (
    <g>
      <rect width="24" height="5.34" fill="#ff9933" />
      <rect y="5.33" width="24" height="5.34" fill="#fff" />
      <rect y="10.66" width="24" height="5.34" fill="#138808" />
      <circle
        cx="12"
        cy="8"
        r="2.15"
        fill="none"
        stroke="#000080"
        strokeWidth=".45"
      />
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          d="M12 5.9v4.2"
          stroke="#000080"
          strokeWidth=".2"
          transform={`rotate(${i * 30} 12 8)`}
        />
      ))}
    </g>
  ),
  DE: (
    <g>
      <rect width="24" height="5.34" fill="#000" />
      <rect y="5.33" width="24" height="5.34" fill="#dd0000" />
      <rect y="10.66" width="24" height="5.34" fill="#ffce00" />
    </g>
  ),
  GB: (
    <g>
      <rect width="24" height="16" fill="#012169" />
      <path d="m0 0 24 16m0-16L0 16" stroke="#fff" strokeWidth="4" />
      <path d="m0 0 24 16m0-16L0 16" stroke="#c8102e" strokeWidth="1.5" />
      <path d="M12 0v16M0 8h24" stroke="#fff" strokeWidth="6" />
      <path d="M12 0v16M0 8h24" stroke="#c8102e" strokeWidth="2.6" />
    </g>
  ),
  BR: (
    <g>
      <rect width="24" height="16" fill="#009739" />
      <path d="m12 2 9 6-9 6-9-6Z" fill="#ffdf00" />
      <circle cx="12" cy="8" r="3.1" fill="#002776" />
      <path
        d="M9 7.2c2-.7 4.8-.4 6.5.7"
        fill="none"
        stroke="#fff"
        strokeWidth=".4"
      />
    </g>
  ),
  AU: (
    <g>
      <rect width="24" height="16" fill="#00008b" />
      <path d="M0 0 12 8m0-8L0 8" stroke="#fff" strokeWidth="2.4" />
      <path d="M0 0 12 8m0-8L0 8" stroke="#c8102e" strokeWidth=".9" />
      <path d="M6 0v8M0 4h12" stroke="#fff" strokeWidth="3" />
      <path d="M6 0v8M0 4h12" stroke="#c8102e" strokeWidth="1.2" />
      <path
        d="m17 2 .45 1.2 1.3.05-1 .8.35 1.2-1.1-.7-1.1.7.35-1.2-1-.8 1.3-.05Z M21 8l.4 1 1.1.05-.85.65.3 1-.95-.6-.95.6.3-1-.85-.65 1.1-.05Z M16 11l.4 1.1 1.2.05-.9.7.3 1.1-1-.65-1 .65.3-1.1-.9-.7 1.2-.05Z"
        fill="#fff"
      />
    </g>
  ),
  FR: (
    <g>
      <rect width="8" height="16" fill="#002395" />
      <rect x="8" width="8" height="16" fill="#fff" />
      <rect x="16" width="8" height="16" fill="#ed2939" />
    </g>
  ),
  IT: (
    <g>
      <rect width="8" height="16" fill="#009246" />
      <rect x="8" width="8" height="16" fill="#fff" />
      <rect x="16" width="8" height="16" fill="#ce2b37" />
    </g>
  ),
  JP: (
    <g>
      <rect width="24" height="16" fill="#fff" />
      <circle cx="12" cy="8" r="4.2" fill="#bc002d" />
    </g>
  ),
  CN: (
    <g>
      <rect width="24" height="16" fill="#de2910" />
      <path
        d="m4 2 .6 1.8 1.9.1-1.5 1.1.5 1.8L4 5.7 2.5 6.8 3 5 1.5 3.9l1.9-.1Z"
        fill="#ffde00"
      />
    </g>
  ),
  NL: (
    <g>
      <rect width="24" height="5.34" fill="#ae1c28" />
      <rect y="5.33" width="24" height="5.34" fill="#fff" />
      <rect y="10.66" width="24" height="5.34" fill="#21468b" />
    </g>
  ),
  ES: (
    <g>
      <rect width="24" height="4" fill="#aa151b" />
      <rect y="4" width="24" height="8" fill="#f1bf00" />
      <rect y="12" width="24" height="4" fill="#aa151b" />
    </g>
  ),
};

/* ------------------------------------------------------------------ *
 * Profile pictures
 *
 * Every visitor gets their own illustrated face, derived from their id: skin tone, hairstyle,
 * hair colour, glasses, beard and shirt are all picked by a hash, so one person always looks
 * the same across the dashboard and no two people share a picture.
 * ------------------------------------------------------------------ */

const AV_BG = [
  "#17181c",
  "#1c2129",
  "#241d2c",
  "#16222a",
  "#1f2629",
  "#1b2621",
  "#272019",
  "#1a2130",
];
const AV_SKIN = [
  "#f6d3b3",
  "#f0c49d",
  "#e5b189",
  "#d69c71",
  "#c0875a",
  "#9d6a45",
  "#7c5033",
  "#5e3c27",
];
const AV_HAIR = [
  "#141414",
  "#241a14",
  "#3d2a1c",
  "#5c3a20",
  "#8a5c2b",
  "#b8813f",
  "#d9c07a",
  "#9a9a9a",
  "#e9e6e0",
  "#a34a24",
  "#7b4bd6",
  "#c74f7a",
];
const AV_SHIRT = [
  "#3f6fb5",
  "#4a8f6f",
  "#b45f4a",
  "#7a5fc0",
  "#c9a24a",
  "#3f9aa8",
  "#c46b8a",
  "#586474",
  "#2f3b4a",
  "#a9563f",
];

const hashId = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

/** The pieces one id always maps to, so the same visitor looks the same everywhere. */
export function avatarTraits(id: string) {
  const h = hashId(id || "guest");
  const pick = (arr: string[], salt: number) =>
    arr[Math.floor(h / salt) % arr.length];
  return {
    bg: pick(AV_BG, 1),
    skin: pick(AV_SKIN, 7),
    hair: pick(AV_HAIR, 3),
    shirt: pick(AV_SHIRT, 13),
    hairStyle: Math.floor(h / 5) % 8,
    beard: Math.floor(h / 17) % 3,
    glasses: Math.floor(h / 29) % 3 === 0,
    smile: Math.floor(h / 37) % 3,
  };
}

/** SVG inner markup for a face. Shared by the React avatar and the map markers. */
export function avatarInner(id: string): string {
  const t = avatarTraits(id);
  const esc = (s: string) => s.replace(/[^#a-z0-9()., ]/gi, "");
  const skin = esc(t.skin);
  const hair = esc(t.hair);
  const parts: string[] = [];

  parts.push(`<rect width="64" height="64" rx="${18}" fill="${esc(t.bg)}"/>`);

  // Long hair sits behind the head.
  if (t.hairStyle === 3)
    parts.push(`<ellipse cx="32" cy="33" rx="18.5" ry="19" fill="${hair}"/>`);
  if (t.hairStyle === 7)
    parts.push(`<circle cx="32" cy="23" r="17.5" fill="${hair}"/>`);

  // Shoulders, neck, head.
  parts.push(
    `<path d="M6 64c1.6-12 11-17.5 26-17.5S56.4 52 58 64Z" fill="${esc(t.shirt)}"/>`,
  );
  parts.push(`<path d="M27.5 40h9v9.5c0 2.5-9 2.5-9 0Z" fill="${skin}"/>`);
  parts.push(`<ellipse cx="32" cy="30" rx="15" ry="16.5" fill="${skin}"/>`);
  parts.push(
    `<circle cx="17.6" cy="32" r="3.3" fill="${skin}"/><circle cx="46.4" cy="32" r="3.3" fill="${skin}"/>`,
  );

  // Hair on top: a crescent hairline, with per-style extras.
  const hairline = `M16.8 30c0-12.5 6.6-18.5 15.2-18.5S47.2 17.5 47.2 30c-1.6-7.6-6.2-11-15.2-11S18.4 22.4 16.8 30Z`;
  if (t.hairStyle !== 6) parts.push(`<path d="${hairline}" fill="${hair}"/>`);
  if (t.hairStyle === 1)
    parts.push(
      `<path d="M17.6 26.5c1.4-7.6 7-12 14.4-12s13 4.4 14.4 12c-3-5.4-8-7.6-14.4-7.6S20.6 21.1 17.6 26.5Z" fill="${hair}" opacity=".75"/>`,
    );
  if (t.hairStyle === 2)
    parts.push(
      `<circle cx="22" cy="16" r="6" fill="${hair}"/><circle cx="32" cy="13" r="6.6" fill="${hair}"/><circle cx="42" cy="16" r="6" fill="${hair}"/><circle cx="27" cy="11" r="5" fill="${hair}"/><circle cx="37" cy="11" r="5" fill="${hair}"/>`,
    );
  if (t.hairStyle === 4)
    parts.push(`<circle cx="45.5" cy="14.5" r="7" fill="${hair}"/>`);
  if (t.hairStyle === 5)
    parts.push(
      `<path d="M17.5 24.5c3-8 10-12.5 19-11.5-6 1.5-11 5-13.5 10.5Z" fill="${hair}"/>`,
    );
  if (t.hairStyle === 6)
    parts.push(
      `<path d="M17.4 28.5c1-9.6 7-15 14.6-15s13.6 5.4 14.6 15c-3.4-6.4-8.4-9-14.6-9s-11.2 2.6-14.6 9Z" fill="${hair}" opacity=".25"/>`,
    );

  // Brows, eyes, nose.
  parts.push(
    `<path d="M23 26.4q3.6-2.2 7.2-.2" stroke="${hair}" stroke-width="2.1" fill="none" stroke-linecap="round"/>`,
  );
  parts.push(
    `<path d="M33.8 26.2q3.6-2 7.2.2" stroke="${hair}" stroke-width="2.1" fill="none" stroke-linecap="round"/>`,
  );
  parts.push(
    `<circle cx="26.6" cy="31" r="2.3" fill="#1a1a1e"/><circle cx="37.4" cy="31" r="2.3" fill="#1a1a1e"/>`,
  );
  parts.push(
    `<circle cx="27.4" cy="30.2" r=".8" fill="#fff"/><circle cx="38.2" cy="30.2" r=".8" fill="#fff"/>`,
  );
  parts.push(
    `<path d="M31.6 34.4c0 2.2-1.4 3.4-3 3.6" stroke="rgba(0,0,0,.22)" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
  );

  // Beard before the mouth, so the smile stays visible.
  if (t.beard)
    parts.push(
      `<ellipse cx="32" cy="41.5" rx="12.6" ry="9.6" fill="${hair}" opacity="${t.beard === 1 ? ".38" : ".92"}"/><ellipse cx="32" cy="37" rx="9.4" ry="6" fill="${skin}"/>`,
    );

  const mouth =
    t.smile === 0
      ? `<path d="M28.4 41.6q3.6 3.2 7.2 0" stroke="#8a4a44" stroke-width="2" fill="none" stroke-linecap="round"/>`
      : t.smile === 1
        ? `<path d="M28.6 42h6.8" stroke="#8a4a44" stroke-width="2" fill="none" stroke-linecap="round"/>`
        : `<path d="M28.4 41.2q3.6 4.4 7.2 0" stroke="#8a4a44" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  parts.push(mouth);

  if (t.glasses)
    parts.push(
      `<g stroke="#1d1d21" stroke-width="1.7" fill="rgba(255,255,255,.14)"><rect x="20.6" y="26.6" width="10.4" height="8.6" rx="3.4"/><rect x="33" y="26.6" width="10.4" height="8.6" rx="3.4"/><path d="M31 30.2h2" fill="none"/></g>`,
    );

  return parts.join("");
}

/** The illustrated profile picture every visitor keeps across the dashboard. */
export function Avatar({
  id,
  size = 40,
  className = "",
}: {
  id: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={`block shrink-0 overflow-hidden rounded-full ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label="Visitor profile"
      dangerouslySetInnerHTML={{ __html: profileSvg(id, size) }}
    />
  );
}

/** Same face as a plain HTML string, for map marker elements that are not React. */
export function avatarMarkup(id: string, size: number): string {
  return profileSvg(id, size);
}

function profileSvg(id: string, size: number): string {
  const backgrounds = [
    "dbeafe",
    "dcfce7",
    "fef3c7",
    "fce7f3",
    "ede9fe",
    "cffafe",
    "ffedd5",
  ];
  return createAvatar(lorelei, {
    seed: id || "anonymous-visitor",
    size,
    radius: 18,
    backgroundType: ["solid"],
    backgroundColor: [
      backgrounds[hashId(id || "anonymous-visitor") % backgrounds.length],
    ],
  }).toString();
}
