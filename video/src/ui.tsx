import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { C, SAFE_BOTTOM, SAFE_X, clamp, easeOut, mono, pathAt, ui, type Pt } from "./design";
import { LEAD, type SceneTiming } from "./timeline";

/** Fades a scene in and out at its edges. */
export const Fade: React.FC<{ dur: number; children: React.ReactNode }> = ({ dur, children }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 9, dur - 9, dur], [0, 1, 1, 0], clamp);
  return <div style={{ position: "absolute", inset: 0, opacity: o }}>{children}</div>;
};

export const Page: React.FC<{ children: React.ReactNode; dim?: number }> = ({ children, dim = 0 }) => (
  <div style={{ position: "absolute", inset: 0, background: C.bg, fontFamily: ui, color: C.ink }}>
    {dim > 0 && <div style={{ position: "absolute", inset: 0, background: `rgba(20,20,20,${dim})` }} />}
    {children}
  </div>
);

export const Pill: React.FC<{ children: React.ReactNode; dark?: boolean; size?: number }> = ({ children, dark, size = 30 }) => (
  <div
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 14,
      padding: "12px 28px",
      borderRadius: 999,
      fontSize: size,
      fontWeight: 700,
      background: dark ? C.ink : "rgba(20,20,20,0.08)",
      color: dark ? C.platinum : C.ink,
      border: `2px solid ${dark ? C.ink : C.line}`,
    }}
  >
    {children}
  </div>
);

export const Logo: React.FC<{ width: number; light?: boolean }> = ({ width, light }) => (
  <Img src={staticFile(light ? "brand/logo-light.svg" : "brand/logo.svg")} style={{ width }} />
);

/** Splits narration into chunks of at most `max` words. */
export function chunk(text: string, max = 7): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur: string[] = [];
  for (const w of words) {
    cur.push(w);
    const endsSentence = /[.?!,]$/.test(w);
    if (cur.length >= max || (endsSentence && cur.length >= 3)) {
      out.push(cur.join(" "));
      cur = [];
    }
  }
  if (cur.length) out.push(cur.join(" "));
  return out;
}

/** Captions: chunks are timed in proportion to their length across the narration. */
export const Captions: React.FC<{ s: SceneTiming }> = ({ s }) => {
  const f = useCurrentFrame();
  const v = f - LEAD;
  const parts = chunk(s.text);
  const total = parts.reduce((a, p) => a + p.length, 0);
  let acc = 0;
  let idx = -1;
  parts.forEach((p, i) => {
    const a = (acc / total) * s.vo;
    acc += p.length;
    if (v >= a - 1) idx = i;
  });
  if (idx < 0 || v > s.vo + 6) return null;
  const startAcc = parts.slice(0, idx).reduce((a, p) => a + p.length, 0);
  const t0 = (startAcc / total) * s.vo;
  const pop = interpolate(v - t0, [0, 6], [0, 1], { ...clamp, easing: easeOut });
  return (
    <div style={{ position: "absolute", left: SAFE_X, right: SAFE_X, bottom: SAFE_BOTTOM, display: "flex", justifyContent: "center" }}>
      <div
        style={{
          background: "rgba(20,20,20,0.92)",
          color: C.platinum,
          fontFamily: ui,
          fontSize: 50,
          fontWeight: 700,
          padding: "18px 40px",
          borderRadius: 22,
          opacity: pop,
          transform: `translateY(${(1 - pop) * 12}px)`,
          letterSpacing: "-0.01em",
        }}
      >
        {parts[idx]}
      </div>
    </div>
  );
};

/** A scripted cursor with a click ripple. `clicks` are frames at which a click happens. */
export const Cursor: React.FC<{ pts: Pt[]; clicks: number[] }> = ({ pts, clicks }) => {
  const f = useCurrentFrame();
  const { x, y } = pathAt(f, pts);
  const near = clicks.find((c) => f >= c && f < c + 18);
  const press = near !== undefined ? interpolate(f - near, [0, 4, 9], [1, 0.82, 1], clamp) : 1;
  const visible = interpolate(f, [pts[0].f - 6, pts[0].f], [0, 1], clamp);
  return (
    <>
      {near !== undefined && (
        <div
          style={{
            position: "absolute",
            left: x - 40,
            top: y - 40,
            width: 80,
            height: 80,
            borderRadius: 999,
            border: `4px solid ${C.slabMint}`,
            opacity: interpolate(f - near, [0, 18], [0.9, 0], clamp),
            transform: `scale(${interpolate(f - near, [0, 18], [0.3, 1.4], clamp)})`,
          }}
        />
      )}
      <svg
        width={54}
        height={54}
        viewBox="0 0 24 24"
        style={{ position: "absolute", left: x - 6, top: y - 4, opacity: visible, transform: `scale(${press})`, filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.35))" }}
      >
        <path d="M5 3l14 8-6 2 4 7-3 1.5-4-7-5 4z" fill={C.platinum} stroke={C.ink} strokeWidth={1.4} strokeLinejoin="round" />
      </svg>
    </>
  );
};

/** A label that points at something on screen (the "zoom callout"). */
export const Callout: React.FC<{ text: string; at: number; until: number; x: number; y: number }> = ({ text, at, until, x, y }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [at, at + 10, until - 8, until], [0, 1, 1, 0], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        opacity: o,
        transform: `translateY(${(1 - o) * 14}px)`,
        background: C.mint,
        color: C.platinum,
        fontSize: 34,
        fontWeight: 900,
        padding: "9px 26px",
        borderRadius: 16,
        boxShadow: "0 12px 30px rgba(0,0,0,0.25)",
      }}
    >
      {text}
    </div>
  );
};

/** Chapter label (top-right) so the pitch structure is visible: HOOK, PROBLEM, SOLUTION, HOW IT WORKS, OPPORTUNITY. */
export const ChapterTag: React.FC<{ text: string }> = ({ text }) => {
  const f = useCurrentFrame();
  if (!text) return null;
  return (
    <div
      style={{
        position: "absolute",
        right: SAFE_X,
        top: 40,
        opacity: interpolate(f, [0, 12], [0, 1], clamp),
        background: C.ink,
        color: C.platinum,
        fontFamily: ui,
        fontSize: 26,
        fontWeight: 900,
        letterSpacing: "0.14em",
        padding: "10px 24px",
        borderRadius: 999,
      }}
    >
      {text}
    </div>
  );
};

export const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 30, color }) => (
  <span style={{ fontFamily: mono, fontSize: size, color }}>{children}</span>
);
