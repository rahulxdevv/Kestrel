import { useEffect, useRef } from "react";
import { countryPoints, geoPoint, geoScatter } from "../../shared/geo";
import { LAND } from "../../shared/world";
import type { LivePoint } from "../lib/api";

/**
 * A globe and a flat world map, drawn on canvas with no mapping service, no API token and no
 * third-party requests. Coastlines come from the public-domain Natural Earth 1:110m dataset,
 * sampled through an orthographic projection so the horizon, poles and rotation are real.
 */

/** roundRect where available, plain rect on older browsers. */
function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

const RAD = Math.PI / 180;
const MASK_W = 720;
const MASK_H = 360;

const COUNTRY_LABEL_CODES = new Set([
  "US",
  "CA",
  "MX",
  "BR",
  "AR",
  "CL",
  "PE",
  "CO",
  "VE",
  "GB",
  "IE",
  "FR",
  "ES",
  "PT",
  "DE",
  "NL",
  "BE",
  "CH",
  "AT",
  "IT",
  "PL",
  "CZ",
  "SK",
  "HU",
  "RO",
  "BG",
  "GR",
  "TR",
  "UA",
  "RU",
  "SE",
  "NO",
  "FI",
  "DK",
  "EE",
  "LV",
  "LT",
  "BY",
  "KZ",
  "IR",
  "IQ",
  "SA",
  "AE",
  "OM",
  "YE",
  "EG",
  "LY",
  "DZ",
  "MA",
  "TN",
  "NG",
  "GH",
  "CI",
  "SN",
  "ML",
  "NE",
  "TD",
  "SD",
  "ET",
  "KE",
  "TZ",
  "AO",
  "ZM",
  "ZW",
  "MZ",
  "MG",
  "ZA",
  "NA",
  "BW",
  "IN",
  "PK",
  "AF",
  "UZ",
  "TM",
  "CN",
  "MN",
  "JP",
  "KR",
  "TW",
  "VN",
  "TH",
  "MM",
  "KH",
  "LA",
  "MY",
  "ID",
  "PH",
  "AU",
  "NZ",
  "PG",
]);

let regionNames: Intl.DisplayNames | null = null;
try {
  regionNames = new Intl.DisplayNames(["en"], { type: "region" });
} catch {
  regionNames = null;
}

const countryName = (code: string) => {
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
};

/** Rasterised coastline: one byte per cell, 1 = land. Built once, reused by both maps. */
let mask: Uint8Array | null = null;

function landMask(): Uint8Array {
  if (mask) return mask;
  mask = new Uint8Array(MASK_W * MASK_H);
  if (typeof document === "undefined") return mask;
  const canvas = document.createElement("canvas");
  canvas.width = MASK_W;
  canvas.height = MASK_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return mask;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  for (const ring of LAND) {
    for (let i = 0; i < ring.length; i++) {
      const x = ((ring[i][0] + 180) / 360) * MASK_W;
      const y = ((90 - ring[i][1]) / 180) * MASK_H;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
  ctx.fill();
  const data = ctx.getImageData(0, 0, MASK_W, MASK_H).data;
  for (let i = 0; i < MASK_W * MASK_H; i++)
    mask[i] = data[i * 4 + 3] > 8 ? 1 : 0;
  return mask;
}

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

type View = {
  yaw: number;
  pitch: number;
  dragging: boolean;
  lastX: number;
  lastY: number;
};

export function LiveGlobe({
  points,
  height = 430,
  spin = true,
}: {
  points: LivePoint[];
  height?: number;
  /** Slow auto-rotation; the Overview geo card keeps the globe still. */
  spin?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointsRef = useRef<LivePoint[]>(points);
  pointsRef.current = points;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const view: View = {
      yaw: -0.55,
      pitch: 0.3,
      dragging: false,
      lastX: 0,
      lastY: 0,
    };
    let width = 0;
    let raf = 0;
    const buffers = new Map<
      number,
      {
        canvas: HTMLCanvasElement;
        ctx: CanvasRenderingContext2D;
        image: ImageData;
      }
    >();

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      width = rect.width || 520;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);

    const bufferFor = (dim: number) => {
      const hit = buffers.get(dim);
      if (hit) return hit;
      const canvas2 = document.createElement("canvas");
      canvas2.width = dim;
      canvas2.height = dim;
      const ctx2 = canvas2.getContext("2d");
      if (!ctx2) throw new Error("no 2d context");
      const made = {
        canvas: canvas2,
        ctx: ctx2,
        image: ctx2.createImageData(dim, dim),
      };
      buffers.set(dim, made);
      return made;
    };

    const project = (
      latAddr: number,
      lonAddr: number,
      radius: number,
      cx: number,
      cy: number,
    ) => {
      const phi = latAddr * RAD;
      const lambda = lonAddr * RAD + view.yaw;
      const cosPhi = Math.cos(phi);
      const sinP = Math.sin(view.pitch);
      const cosP = Math.cos(view.pitch);
      const x = cosPhi * Math.sin(lambda);
      const y = Math.sin(phi) * cosP - cosPhi * Math.cos(lambda) * sinP;
      const z = Math.sin(phi) * sinP + cosPhi * Math.cos(lambda) * cosP;
      return { x: cx + x * radius, y: cy - y * radius, z };
    };

    const drawSphere = (cx: number, cy: number, radius: number) => {
      const land = landMask();
      const dim = Math.max(64, Math.min(420, Math.round(radius * 2)));
      const buffer = bufferFor(dim);
      const data = buffer.image.data;
      const half = dim / 2;
      const scale = dim / (radius * 2);
      const sinP = Math.sin(view.pitch);
      const cosP = Math.cos(view.pitch);
      const yaw = view.yaw;

      for (let py = 0; py < dim; py++) {
        const dy = -(py - half + 0.5) / half;
        for (let px = 0; px < dim; px++) {
          const dx = (px - half + 0.5) / half;
          const rho2 = dx * dx + dy * dy;
          const index = (py * dim + px) * 4;
          if (rho2 > 1) {
            data[index + 3] = 0;
            continue;
          }
          const rho = Math.sqrt(rho2);
          const c = Math.asin(Math.min(1, rho));
          const sinC = Math.sin(c);
          const cosC = Math.cos(c);
          const latRad = Math.asin(
            Math.max(
              -1,
              Math.min(1, cosC * sinP + (rho ? (dy * sinC * cosP) / rho : 0)),
            ),
          );
          const lonRad = rho
            ? Math.atan2(dx * sinC, rho * cosC * cosP - dy * sinC * sinP) - yaw
            : 0;

          const lonDeg = ((lonRad / RAD + 540) % 360) - 180;
          const latDeg = latRad / RAD;
          const mx = ((lonDeg + 180) / 360) * MASK_W;
          const my = ((90 - latDeg) / 180) * MASK_H;
          const mx0 = mx | 0;
          const my0 = my | 0;
          const isLand =
            land[
              Math.min(MASK_H - 1, Math.max(0, my0)) * MASK_W +
                Math.min(MASK_W - 1, Math.max(0, mx0))
            ] === 1;

          // Lambert-ish shading from the upper left, plus limb darkening at the edge of the sphere.
          const nz = Math.sqrt(Math.max(0, 1 - rho2));
          const light = Math.max(0, dx * -0.42 + dy * 0.52 + nz * 0.78);
          const limb = 0.55 + 0.45 * nz;
          const texture = ((hash(`${mx0},${my0}`) % 11) - 5) / 100;

          let r: number;
          let g: number;
          let b: number;
          if (isLand) {
            // Continents read as a warm speckle, a touch brighter than the ocean
            // so geography is legible against the dark theme.
            const grain = ((hash(`${mx0},${my0}`) % 7) - 3) * 1.8;
            r = 74 + grain;
            g = 68 + grain;
            b = 60 + grain;
          } else {
            // The ocean well: dark charcoal, clearly below land brightness.
            r = 36;
            g = 34;
            b = 30;
          }
          const shade = (0.72 + 0.5 * light) * limb * (1 + texture);
          data[index] = Math.max(0, Math.min(255, r * shade));
          data[index + 1] = Math.max(0, Math.min(255, g * shade));
          data[index + 2] = Math.max(0, Math.min(255, b * shade));
          data[index + 3] = 255;
        }
      }

      buffer.ctx.putImageData(buffer.image, 0, 0);
      ctx.drawImage(
        buffer.canvas,
        cx - radius,
        cy - radius,
        radius * 2,
        radius * 2,
      );
      void scale;
    };

    const drawLabels = (cx: number, cy: number, radius: number) => {
      ctx.font = "600 9px ui-sans-serif, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const country of countryPoints()) {
        if (!COUNTRY_LABEL_CODES.has(country.code)) continue;
        const p = project(country.lat, country.lon, radius, cx, cy);
        if (p.z < 0.34) continue;
        ctx.fillStyle = `rgba(240,238,234,${0.3 + p.z * 0.42})`;
        ctx.shadowColor = "rgba(0,0,0,0.55)";
        ctx.shadowBlur = 3;
        ctx.fillText(countryName(country.code), p.x, p.y);
      }
      ctx.shadowBlur = 0;
    };

    const drawMarkers = (
      cx: number,
      cy: number,
      radius: number,
      time: number,
      list: LivePoint[],
    ) => {
      // Group by country so each one gets a scatter of dots spread across
      // its area, sized by how many visitors it has. Dots prefer real city
      // coordinates and fall back to a seeded scatter inside the country.
      const byCountry = new Map<string, LivePoint[]>();
      for (const p of list) {
        const key = p.country || "??";
        const arr = byCountry.get(key) ?? [];
        arr.push(p);
        byCountry.set(key, arr);
      }
      for (const [country, group] of byCountry) {
        const total = group.reduce((n, p) => n + p.visitors, 0);
        // Cap the dot count so a big country stays legible.
        const count = Math.min(
          32,
          Math.max(2, Math.round(Math.sqrt(total) * 2.2)),
        );
        for (let i = 0; i < count; i++) {
          const source = group[i % group.length];
          const spot =
            geoPoint(source.country, source.city) ??
            geoScatter(country, `${country}#${i}`) ??
            geoPoint(source.country);
          if (!spot) continue;
          const p = project(spot.lat, spot.lon, radius, cx, cy);
          if (p.z <= 0.06) continue;
          const scale = 0.72 + p.z * 0.36;
          const r = 2.6 * scale;
          const alpha = 0.5 + p.z * 0.5;

          const halo = ctx.createRadialGradient(
            p.x,
            p.y,
            r * 0.4,
            p.x,
            p.y,
            r * 4,
          );
          halo.addColorStop(0, `rgba(255,122,46,${0.28 * alpha})`);
          halo.addColorStop(1, "rgba(255,122,46,0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 4, 0, Math.PI * 2);
          ctx.fill();

          // One pulse per country keeps the animation calm with many dots.
          if (i === 0) {
            const pulse = (time / 2200) % 1;
            ctx.strokeStyle = `rgba(255,122,46,${(1 - pulse) * 0.4 * alpha})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r + pulse * 18, 0, Math.PI * 2);
            ctx.stroke();
          }

          // A soft orange glow behind the country cloud keeps the map a dark
          // surface that only lights up where visitors are.
          if (i === 0) {
            const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 16);
            glow.addColorStop(0, `rgba(255,122,46,${0.16 * alpha})`);
            glow.addColorStop(1, "rgba(255,122,46,0)");
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fillStyle = "#ff7a2e";
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "rgba(240,238,234,0.45)";
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    const draw = (time: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = width || rect.width || 520;
      const h = rect.height || height;
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w * 0.46, h * 0.45);

      // The globe sits straight on the card: only the sphere and its orange
      // marker glow are painted, nothing behind them.
      ctx.clearRect(0, 0, w, h);

      drawSphere(cx, cy, radius);

      drawLabels(cx, cy, radius);
      drawMarkers(cx, cy, radius, time, pointsRef.current);
    };

    // ~30 frames per second is plenty for a slow rotation and keeps laptops cool.
    let lastDraw = 0;
    const tick = (time: number) => {
      if (!view.dragging && !reduceMotion && spin) view.yaw += 0.0014;
      if (time - lastDraw > 32) {
        draw(time);
        lastDraw = time;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const onDown = (event: PointerEvent) => {
      view.dragging = true;
      view.lastX = event.clientX;
      view.lastY = event.clientY;
      canvas.setPointerCapture?.(event.pointerId);
      canvas.style.cursor = "grabbing";
    };
    const onMove = (event: PointerEvent) => {
      if (!view.dragging) return;
      view.yaw += (event.clientX - view.lastX) * 0.006;
      view.pitch = Math.max(
        -0.95,
        Math.min(0.95, view.pitch + (event.clientY - view.lastY) * 0.005),
      );
      view.lastX = event.clientX;
      view.lastY = event.clientY;
    };
    const onUp = () => {
      view.dragging = false;
      canvas.style.cursor = "grab";
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onUp);
    canvas.style.cursor = "grab";
    canvas.style.touchAction = "none";

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onUp);
    };
  }, [height, spin]);

  return (
    <canvas
      ref={canvasRef}
      height={height}
      style={{ height }}
      className="w-full cursor-grab select-none active:cursor-grabbing"
      role="img"
      aria-label={`World map with ${points.length} active locations`}
    />
  );
}

/** The same data on a flat equirectangular map: faster to read when you just want "where". */
export function LiveMap2D({
  points,
  height = 430,
}: {
  points: LivePoint[];
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointsRef = useRef<LivePoint[]>(points);
  pointsRef.current = points;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let width = 0;
    let raf = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      width = rect.width || 520;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);

    const xy = (lon: number, lat: number, w: number, h: number) => ({
      x: ((lon + 180) / 360) * w,
      y: ((90 - lat) / 180) * h,
    });

    const draw = (time: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = width || rect.width || 520;
      const h = rect.height || height;
      const pad = 0.12;
      const mapW = w - 8;
      const mapH = Math.min(h - 8, mapW * 0.5);
      const ox = 4;
      const oy = (h - mapH) / 2;

      ctx.clearRect(0, 0, w, h);
      const ocean = ctx.createLinearGradient(0, oy, 0, oy + mapH);
      ocean.addColorStop(0, "#1a1917");
      ocean.addColorStop(0.5, "#23211e");
      ocean.addColorStop(1, "#1a1917");
      ctx.fillStyle = ocean;
      ctx.beginPath();
      roundRectPath(ctx, ox, oy, mapW, mapH, 12);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      roundRectPath(ctx, ox, oy, mapW, mapH, 12);
      ctx.clip();

      // Graticule
      ctx.strokeStyle = "rgba(240,238,234,0.07)";
      ctx.lineWidth = 1;
      for (let lon = -150; lon <= 150; lon += 30) {
        const x = ox + ((lon + 180) / 360) * mapW;
        ctx.beginPath();
        ctx.moveTo(x, oy);
        ctx.lineTo(x, oy + mapH);
        ctx.stroke();
      }
      for (let lat = -60; lat <= 60; lat += 30) {
        const y = oy + ((90 - lat) / 180) * mapH;
        ctx.beginPath();
        ctx.moveTo(ox, y);
        ctx.lineTo(ox + mapW, y);
        ctx.stroke();
      }

      // Land
      ctx.beginPath();
      for (const ring of LAND) {
        for (let i = 0; i < ring.length; i++) {
          const p = xy(ring[i][0], ring[i][1], mapW, mapH);
          if (i === 0) ctx.moveTo(ox + p.x, oy + p.y);
          else ctx.lineTo(ox + p.x, oy + p.y);
        }
        ctx.closePath();
      }
      const landGradient = ctx.createLinearGradient(0, oy, 0, oy + mapH);
      landGradient.addColorStop(0, "#4c4740");
      landGradient.addColorStop(0.5, "#565049");
      landGradient.addColorStop(1, "#4c4740");
      ctx.fillStyle = landGradient;
      ctx.fill();
      ctx.strokeStyle = "rgba(240,238,234,0.16)";
      ctx.lineWidth = 0.7;
      ctx.stroke();

      // Visitor dots: group by country and scatter across its area instead of
      // stacking markers on one coordinate.
      const byCountry = new Map<string, LivePoint[]>();
      for (const point of pointsRef.current) {
        const key = point.country || "??";
        const arr = byCountry.get(key) ?? [];
        arr.push(point);
        byCountry.set(key, arr);
      }
      for (const [country, group] of byCountry) {
        const total = group.reduce((n, p) => n + p.visitors, 0);
        const count = Math.min(
          30,
          Math.max(2, Math.round(Math.sqrt(total) * 2.2)),
        );
        for (let i = 0; i < count; i++) {
          const source = group[i % group.length];
          const spot =
            geoPoint(source.country, source.city) ??
            geoScatter(country, `${country}#${i}`);
          if (!spot) continue;
          const p = xy(spot.lon, spot.lat, mapW, mapH);
          const x = ox + p.x;
          const y = oy + p.y;
          if (i === 0) {
            // A soft orange glow behind the country cloud lights the dark map
            // only where visitors are.
            const glow = ctx.createRadialGradient(x, y, 0, x, y, 18);
            glow.addColorStop(0, "rgba(255,122,46,0.15)");
            glow.addColorStop(1, "rgba(255,122,46,0)");
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(x, y, 18, 0, Math.PI * 2);
            ctx.fill();
          }
          const r = 2.4;
          const halo = ctx.createRadialGradient(x, y, 0.5, x, y, r * 3.5);
          halo.addColorStop(0, "rgba(255,122,46,0.32)");
          halo.addColorStop(1, "rgba(255,122,46,0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(x, y, r * 3.5, 0, Math.PI * 2);
          ctx.fill();

          if (i === 0) {
            const pulse = (time / 1800 + (hash(country) % 10) / 10) % 1;
            ctx.strokeStyle = `rgba(255,122,46,${(1 - pulse) * 0.5})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(x, y, r + pulse * 10, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = "#ff7a2e";
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "rgba(240,238,234,0.45)";
          ctx.stroke();
        }
      }

      // Labels for the countries that actually have visitors
      const active = new Map<string, { lat: number; lon: number }>();
      for (const country of countryPoints()) {
        if (pointsRef.current.some((p) => p.country === country.code))
          active.set(country.code, country);
      }
      ctx.font = "600 10px ui-sans-serif, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const [code, pos] of active) {
        const p = xy(pos.lon, pos.lat, mapW, mapH);
        ctx.fillStyle = "rgba(255,255,255,0.72)";
        ctx.shadowColor = "rgba(0,0,0,0.7)";
        ctx.shadowBlur = 4;
        ctx.fillText(countryName(code), ox + p.x, oy + p.y - 14);
      }
      ctx.shadowBlur = 0;
      ctx.restore();

      void pad;
    };

    const tick = (time: number) => {
      draw(time);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [height]);

  return (
    <canvas
      ref={canvasRef}
      height={height}
      style={{ height }}
      className="w-full select-none"
      role="img"
      aria-label={`Flat world map with ${points.length} active locations`}
    />
  );
}
