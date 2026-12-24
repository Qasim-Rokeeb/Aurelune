// Design tokens copied from the app (web/src/app/globals.css) so the video matches the real product.
import { loadFont as loadAbril } from "@remotion/google-fonts/AbrilFatface";
import { loadFont as loadChivo } from "@remotion/google-fonts/Chivo";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { Easing, interpolate } from "remotion";

export const display = loadAbril("normal", { weights: ["400"], subsets: ["latin"] }).fontFamily;
export const ui = loadChivo("normal", { weights: ["400", "700", "900"], subsets: ["latin"] }).fontFamily;
export const mono = loadMono("normal", { weights: ["400", "700"], subsets: ["latin"] }).fontFamily;

export const C = {
  bg: "#eec643", // saffron field
  panel: "#e2b52f",
  panel2: "#d8a925",
  ink: "#141414", // onyx type
  muted: "#514621",
  mint: "#0b5d3b",
  platinum: "#eef0f2",
  line: "rgba(20,20,20,0.22)",
  // the dark deposit "slab" (.theme-slab)
  slab: "#141414",
  slab2: "#262626",
  slabPanel2: "#2f2f2f",
  slabLine: "rgba(238,240,242,0.2)",
  slabLineStrong: "rgba(238,240,242,0.45)",
  slabMuted: "#b9bcc0",
  slabMint: "#7be0b8",
} as const;

export const FPS = 30;
export const W = 1920;
export const H = 1080;
/** Safe margins: nothing important closer than this to the frame edge. */
export const SAFE_X = 120;
export const SAFE_BOTTOM = 96;

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** The app's --ease-out-expo. */
export const easeOut = Easing.bezier(0.22, 1, 0.36, 1);

export function tween(frame: number, from: number, to: number, a: number, b: number): number {
  return interpolate(frame, [from, to], [a, b], { ...clamp, easing: easeOut });
}

export interface Pt {
  f: number;
  x: number;
  y: number;
}

/** Position along a list of timed waypoints, eased between each pair. */
export function pathAt(frame: number, pts: Pt[]): { x: number; y: number } {
  if (frame <= pts[0].f) return { x: pts[0].x, y: pts[0].y };
  for (let i = 1; i < pts.length; i++) {
    if (frame <= pts[i].f) {
      const a = pts[i - 1];
      const b = pts[i];
      const t = easeOut((frame - a.f) / (b.f - a.f));
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
  }
  const last = pts[pts.length - 1];
  return { x: last.x, y: last.y };
}
