"use client";
import { useEffect, useRef, useState } from "react";
import { useNow } from "@/hooks/useNow";
import { formatDuration, formatUsdc, shortAddress } from "@/lib/format";
import type { LotteryState } from "@/lib/lottery";

// Hero ("scoreboard", chosen from the Kombai variants; see DESIGN_BRIEF.md): hook headline, a huge live
// pot with a pulsing LIVE DRAW pill, a platinum ticker of real recent winners, and the three live stats.
// Only transform and opacity animate. Data bindings and test ids are unchanged.

const TRUST = ["Built on Blend", "Open Soroban contract", "Withdraw any time", "Testnet demo"] as const;

export function PrizeHero({ state }: { state: LotteryState | null }) {
  const pot = state ? formatUsdc(state.prizePot) : null;
  const [whole, frac] = pot ? pot.split(".") : ["—", ""];

  // Pulse the number whenever the pot changes after the first load.
  const prev = useRef<string | null>(null);
  const [flash, setFlash] = useState(0);
  useEffect(() => {
    if (pot && prev.current && prev.current !== pot) setFlash((n) => n + 1);
    prev.current = pot;
  }, [pot]);

  return (
    <section id="top" className="relative [container-type:inline-size]">
      <p className="fade-in text-[0.8125rem] font-bold tracking-wide" style={{ ["--d" as string]: "0.1s" }}>
        Your deposit is never spent on prizes
      </p>

      <h1 className="mt-3 text-[clamp(2.75rem,9.4cqw,5.25rem)] leading-[1.0] tracking-[-0.01em]">
        <span className="line-mask">
          <span style={{ ["--d" as string]: "0.15s" }}>A lottery with</span>
        </span>
        <span className="line-mask">
          <span style={{ ["--d" as string]: "0.205s" }}>no ticket to lose.</span>
        </span>
      </h1>

      <p className="rise mt-6 max-w-[36rem] text-ink/80" style={{ ["--d" as string]: "0.4s" }}>
        Save USDC and it keeps earning interest on Blend. Each round, all that interest goes to one
        saver, picked by how much they put in. Everyone else gets their full deposit back, any time.
      </p>

      <div className="rise mt-9 flex flex-wrap items-center gap-3" style={{ ["--d" as string]: "0.5s" }}>
        <a
          href="#deposit"
          className="inline-flex items-center gap-2 rounded-full bg-gold px-6 py-3.5 text-base font-bold text-on-accent transition duration-500 hover:bg-gold-deep"
          data-testid="hero-cta"
        >
          Start saving
          <span aria-hidden>→</span>
        </a>
        <a href="#how" className="btn-ghost" data-testid="hero-secondary">
          See how it works
        </a>
      </div>

      <div className="mt-12" data-testid="draw-dial">
        <span className="live-pill inline-flex items-center gap-2 rounded-full bg-gold px-3.5 py-1.5 text-[0.6875rem] font-bold tracking-[0.18em] text-on-accent">
          <span className="size-2 rounded-full bg-bg" aria-hidden />
          LIVE DRAW
        </span>
        <p
          key={flash}
          className={`mt-2 flex items-baseline whitespace-nowrap font-display leading-none tracking-[-0.02em] ${flash ? "pot-flash" : ""}`}
          style={{ fontSize: "min(9.25rem, 18.4cqw)" }}
          aria-live="polite"
          data-testid="prize-pot"
        >
          <span>{whole}</span>
          {frac && <span>.{frac}</span>}
        </p>
        <p className="label mt-3 !text-ink">USDC prize pot, paid to one saver each round</p>
      </div>

      <Ticker state={state} />

      <dl className="rise mt-10 grid grid-cols-1 gap-3 sm:grid-cols-3" style={{ ["--d" as string]: "0.8s" }} data-testid="prize-card">
        <Tile label="Next draw">
          <Countdown state={state} />
        </Tile>
        <Tile label="Rounds played">
          <span data-testid="round-count">{state ? state.round : "—"}</span>
        </Tile>
        <Tile label="Total saved">
          <span data-testid="total-principal">{state ? formatUsdc(state.totalPrincipal, 2) : "—"}</span>
          <span className="ml-2 text-[0.6875rem] font-bold tracking-[0.16em]">USDC</span>
          <span className="sr-only"> across {state?.depositorCount ?? 0} savers</span>
        </Tile>
      </dl>

      <ul
        className="fade-in mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[0.8125rem] font-medium"
        style={{ ["--d" as string]: "0.9s" }}
        aria-label="Why you can trust it"
      >
        {TRUST.map((t) => (
          <li key={t} className="inline-flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-gold" aria-hidden />
            {t}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Platinum strip that scrolls the real recent draws (decorative: the same data is in the Winners section). */
function Ticker({ state }: { state: LotteryState | null }) {
  const items =
    state && state.recentWinners.length > 0
      ? state.recentWinners.map((w) => `Round ${w.round}: ${shortAddress(w.winner)} won ${formatUsdc(w.amount)} USDC`)
      : [state ? "Waiting for the first draw" : "Loading draws"];
  // Repeat so the track is always wider than the strip, then twice over for a seamless loop.
  const run = Array.from({ length: 4 }, () => items).flat();
  return (
    <div
      className="ticker mt-8 overflow-hidden bg-platinum text-[#141414] shadow-[8px_8px_0_var(--text)]"
      aria-hidden
      data-testid="ticker"
    >
      <div className="ticker-track py-4">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 gap-14 pr-14 text-[0.9375rem] font-medium">
            {run.map((t, i) => (
              <span key={`${copy}-${i}`} className="whitespace-nowrap">
                <b className="mr-2 text-[0.6875rem] tracking-[0.16em]">●</b>
                {t}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-ink/[0.07] px-5 py-5 shadow-glass">
      <dt className="label !text-ink">{label}</dt>
      <dd className="mt-2 font-display text-4xl leading-none tabular-nums">{children}</dd>
    </div>
  );
}

function Countdown({ state }: { state: LotteryState | null }) {
  const now = useNow();
  if (!state || now === null) return <span data-testid="countdown">—</span>;
  const left = state.nextDrawTime - now;
  // Progress rule: one fill per draw period, inferred from the last round when there is one.
  const last = state.recentWinners[0]?.timestamp;
  const period = last ? Math.min(3600, Math.max(30, state.nextDrawTime - last)) : 60;
  const progress = left <= 0 ? 1 : 1 - Math.min(1, left / period);
  return (
    <>
      <span data-testid="countdown" className={left <= 0 ? "text-mint" : undefined}>
        {left <= 0 ? "Ready" : formatDuration(left)}
      </span>
      <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-ink/20" aria-hidden>
        <span
          className="block h-full origin-left rounded-full bg-ink"
          style={{ transform: `scaleX(${Math.max(0.02, progress)})`, transition: "transform 1s linear" }}
        />
      </span>
    </>
  );
}
