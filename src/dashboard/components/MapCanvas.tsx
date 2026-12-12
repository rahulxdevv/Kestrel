import { Map as MapLibreMap, Marker, setWorkerUrl } from "maplibre-gl";
// @ts-ignore - Vite emits the worker as an asset and hands us its URL.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import type { LivePoint } from "../lib/api";
import { countryName } from "../lib/format";

setWorkerUrl(workerUrl);

/**
 * OpenFreeMap serves OpenStreetMap vector tiles with no account, no API key and no bill, and the
 * style carries the attribution MapLibre paints in the corner, which is the licence's only demand.
 * Our own data (the markers) is layered on top; nothing about Kestrel's own numbers leaves the app.
 */
const STYLE = "https://tiles.openfreemap.org/styles/bright";

/**
 * Repaint the whole style as warm charcoal: every symbol layer (labels) is hidden,
 * while land, ocean and borders have clear tonal separation so the globe reads
 * as a solid Earth instead of blending into the panel background.
 *
 * Note: OpenFreeMap's `bright` style uses the `background` layer as the base
 * landmass and paints `water` polygons on top, so `background` must be land.
 */
const CHARCOAL_LAND = "#38332c";
const CHARCOAL_WATER = "#151412";
const CHARCOAL_LINE = "#524c44";

function repaintDark(map: MapLibreMap) {
  const style = map.getStyle();
  for (const layer of style?.layers ?? []) {
    if (layer.type === "symbol") {
      try {
        map.setLayoutProperty(layer.id, "visibility", "none");
      } catch {
        /* layer type without a visibility layout property; skip */
      }
      continue;
    }
    const id = layer.id.toLowerCase();
    if (layer.type === "background") {
      try {
        map.setPaintProperty(layer.id, "background-color", CHARCOAL_LAND);
      } catch {
        /* skip */
      }
      continue;
    }
    const isWater =
      id.includes("water") ||
      id.includes("ocean") ||
      id.includes("river") ||
      id.includes("lake") ||
      id.includes("sea");
    try {
      if (layer.type === "fill") {
        map.setPaintProperty(
          layer.id,
          "fill-color",
          isWater ? CHARCOAL_WATER : CHARCOAL_LAND,
        );
      } else if (layer.type === "line") {
        map.setPaintProperty(
          layer.id,
          "line-color",
          isWater ? "#26231f" : CHARCOAL_LINE,
        );
      }
    } catch {
      /* layer does not carry this paint property; skip it */
    }
  }
}

export interface MapCanvasProps {
  points: LivePoint[];
  mode: "globe" | "flat";
  height: number;
  onFail: () => void;
}

/** A marker: a plain orange dot for a place, sized by how many visitors it has. */
function markerElement(point: LivePoint): HTMLElement {
  const el = document.createElement("div");
  el.className = "kl-chip kl-chip-dot";
  const label = `${point.city ? `${point.city}, ` : ""}${countryName(point.country)}`;
  el.title = `${label} · ${point.visitors} ${point.visitors === 1 ? "visitor" : "visitors"}`;
  const size = point.visitors > 8 ? 8 : point.visitors > 3 ? 6 : 5;
  el.innerHTML = `<span class="kl-chip-dot-mark" style="width:${size}px;height:${size}px"></span>`;
  return el;
}

export default function MapCanvas({
  points,
  mode,
  height,
  onFail,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const failRef = useRef(onFail);
  failRef.current = onFail;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: STYLE,
        center: mode === "globe" ? [14, 20] : [10, 22],
        zoom: mode === "globe" ? 1.35 : 1.05,
        minZoom: 0.4,
        maxZoom: 9,
        attributionControl: { compact: true },
        dragRotate: mode === "globe",
        pitchWithRotate: mode === "globe",
        fadeDuration: 220,
      });
    } catch {
      onFail();
      return;
    }
    mapRef.current = map;

    const onFullscreenChange = () =>
      window.requestAnimationFrame(() => map.resize());
    document.addEventListener("fullscreenchange", onFullscreenChange);

    let loaded = false;
    let errors = 0;
    const onLoad = () => {
      loaded = true;
      repaintDark(map);
      if (mode === "globe") {
        try {
          map.setProjection({ type: "globe" });
          map.setSky({
            "sky-color": "#1e1d1a",
            "horizon-color": "#3c3730",
            "atmosphere-blend": 0.35,
          } as any);
        } catch {
          /* older browsers keep the flat projection, still a real map */
        }
      }
    };
    const onError = () => {
      if (loaded) return;
      if (++errors >= 3) onFail();
    };
    map.on("load", onLoad);
    map.on("error", onError);
    // No tiles in a reasonable window means the map is useless here: let the caller fall back.
    const giveUp = window.setTimeout(() => {
      if (!loaded) onFail();
    }, 15_000);

    // Slow self-rotation, paused while the visitor is dragging the map around.
    const reduce =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let raf = 0;
    let last = 0;
    const tick = (time: number) => {
      raf = requestAnimationFrame(tick);
      if (reduce || mode !== "globe" || time - last < 50) return;
      last = time;
      if (map.isMoving()) return;
      const c = map.getCenter();
      map.setCenter([c.lng + 0.09, c.lat]);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(giveUp);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      map.off("load", onLoad);
      map.off("error", onError);
      for (const marker of markersRef.current) marker.remove();
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Markers follow the data without rebuilding the map and refetching every tile.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const marker of markersRef.current) marker.remove();
    const totals = new Map<string, number>();
    for (const point of points) {
      const key = `${point.lat.toFixed(5)},${point.lon.toFixed(5)}`;
      totals.set(key, (totals.get(key) ?? 0) + 1);
    }
    const indexes = new Map<string, number>();
    markersRef.current = points.map((point) => {
      const key = `${point.lat.toFixed(5)},${point.lon.toFixed(5)}`;
      const index = indexes.get(key) ?? 0;
      indexes.set(key, index + 1);
      const total = totals.get(key) ?? 1;
      const angle = index * 2.399963;
      const radius = total > 1 ? Math.min(48, 18 + Math.sqrt(index) * 8) : 0;
      const offset: [number, number] = [
        Math.cos(angle) * radius,
        Math.sin(angle) * radius,
      ];
      const el = markerElement(point);
      return new Marker({ element: el, anchor: "center", offset })
        .setLngLat([point.lon, point.lat])
        .addTo(map);
    });
    return () => {
      for (const marker of markersRef.current) marker.remove();
      markersRef.current = [];
    };
  }, [points, mode]);

  return (
    <div
      ref={containerRef}
      className="kl-map cursor-grab active:cursor-grabbing"
      style={{ height }}
      role="img"
      aria-label="World map with live visitor locations"
    />
  );
}
