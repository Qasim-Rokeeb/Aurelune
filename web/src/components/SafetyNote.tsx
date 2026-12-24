import { AlertTriangle } from "lucide-react";

export function SafetyNote() {
  return (
    <aside
      className="flex gap-4 rounded-3xl border border-gold/20 bg-gold-soft p-7"
      aria-label="Risks"
      data-testid="safety-note"
    >
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
      <div className="text-[0.9375rem] leading-relaxed">
        <p className="font-display text-2xl leading-tight text-ink">&ldquo;No-loss&rdquo; has limits. This is a testnet demo.</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-muted">
          <li>Your deposit is lent through Blend. If that pool lost money or froze, you could get back less or have to wait. Losses are not shared: people who withdraw first are paid in full, and the last to leave absorbs the shortfall.</li>
          <li>Withdrawals depend on free liquidity in the pool, which can run low when most USDC is borrowed.</li>
          <li>Each draw mixes a secret committed in advance by the draw keeper with the network&rsquo;s own randomness. If the keeper doesn&rsquo;t reveal in time, anyone can settle the draw using the network&rsquo;s randomness alone, which validators can influence. That is fine for a demo but not for large prizes.</li>
          <li>Testnet tokens have no value.</li>
        </ul>
      </div>
    </aside>
  );
}
