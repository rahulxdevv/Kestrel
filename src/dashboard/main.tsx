import React from "react";
import { createRoot } from "react-dom/client";
import { Agentation } from "agentation";
import { App } from "./App";
import { initTheme } from "./ui/theme";
import "./styles.css";

// Set data-theme before first paint so the page never flashes the wrong palette.
initTheme();

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    {/* Visual annotation tool for AI-assisted UI iteration; dev builds only. */}
    {import.meta.env.DEV && <Agentation appName="Kestrel dashboard" />}
  </React.StrictMode>,
);
