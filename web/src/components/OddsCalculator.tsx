"use client";
import { useState } from "react";

/** Illustrative odds calculator. Whole-USDC integer math only; real odds come from the contract. */
export function OddsCalculator() {
  const [mine, setMine] = useState(100);
  const [others, setOthers] = useState(900);
  const total = mine + others;
  // One decimal place via integers: 1000 = 100.0%.
  const tenths = total > 0 ? Math.round((mine * 1000) / total) : 0;
  const pct = `${Math.floor(tenths / 10)}.${tenths % 10}%`;
  const oneIn = mine > 0 ? Math.max(1, Math.round(total / mine)) : null;

  return (
    <div className="rounded-3xl border border-line bg-panel/70 p-6 shadow-glass sm:p-9" data-testid="odds-calculator">
      <div className="grid gap-8 md:grid-cols-[1fr_auto] md:items-center">
        <div className="space-y-6">
          <Slider id="mine" label="Your deposit" value={mine} max={5000} onChange={setMine} />
          <Slider id="others" label="Everyone else's deposits" value={others} max={20000} onChange={setOthers} />
        </div>
        <div className="md:min-w-[14rem] md:border-l md:border-line md:pl-9">
          <p className="label">Your chance each round</p>
          <p className="mt-2 font-display text-[4.5rem] leading-none tracking-[-0.03em] text-gold" aria-live="polite">{pct}</p>
          <p className="mt-2 text-sm text-muted">{oneIn ? `About 1 in ${oneIn}` : "Deposit to enter"}</p>
        </div>
      </div>
      <p className="mt-6 border-t border-line pt-5 text-sm text-muted">
        Odds equal your deposit divided by the total, when everyone has held their deposit for the same time. Double your deposit and you double your chance; a deposit that has been in for half the round counts half.
        The prize is the interest, never anyone&rsquo;s deposit, so a loss is not possible from the draw itself.
      </p>
    </div>
  );
}

function Slider({ id, label, value, max, onChange }: { id: string; label: string; value: number; max: number; onChange: (n: number) => void }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <label htmlFor={id} className="label">{label}</label>
        <span className="font-mono tabular-nums">{value.toLocaleString("en-US")} <span className="text-muted">USDC</span></span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={max}
        step={10}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--gold)]"
      />
    </div>
  );
}
