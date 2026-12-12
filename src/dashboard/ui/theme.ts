import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "kestrel:theme";

function read(): Theme {
  const saved =
    typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
  if (saved === "dark" || saved === "light") return saved;
  return typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? "#1E1D1A" : "#F5F4F1");
}

/** The dashboard theme: persisted choice, applied to <html data-theme>. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(read);

  useEffect(() => {
    apply(theme);
  }, [theme]);

  const toggle = useCallback(
    () => setTheme((t) => (t === "dark" ? "light" : "dark")),
    [],
  );
  return { theme, toggle, setTheme };
}

/** Apply the saved theme before first paint so there is no light flash. */
export function initTheme() {
  apply(read());
}
