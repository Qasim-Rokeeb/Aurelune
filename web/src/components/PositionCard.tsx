import { formatUsdc } from "@/lib/format";
import type { LotteryState } from "@/lib/lottery";

/** Shows the connected user's deposit and their share of the draw. */
export function PositionCard({ state }: { state: LotteryState | null }) {
  const user = state?.user;
  const bps = user?.chanceBps ?? 0;
  const share = bps <= 0 ? "0%" : `${(bps / 100).toFixed(bps < 100 ? 2 : 1)}%`;
  const pct = bps / 100;

  return (
    <section
      className="card-hover rounded-3xl border border-line bg-panel/70 p-6 shadow-glass"
      aria-label="Your position"
      data-testid="position-card"
    >
      <h2 className="text-3xl leading-none">Your position</h2>
      {!user ? (
        <p className="mt-3 text-muted">Connect a wallet to see your deposit and your chance to win.</p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <p className="label">You&rsquo;ve saved</p>
              <p className="mt-1 font-mono text-2xl tabular-nums" data-testid="user-deposit">
                {formatUsdc(user.deposited, 2)}
                <span className="ml-1 text-sm text-muted">USDC</span>
              </p>
            </div>
            <div>
              <p className="label">Chance each round</p>
              <p className="mt-1 font-mono text-2xl tabular-nums text-gold" data-testid="user-odds">
                {share}
              </p>
            </div>
          </div>
          <div
            className="mt-5 h-2 overflow-hidden rounded-full bg-ink/15"
            role="img"
            aria-label={`Your current chance to win is ${share}`}
          >
            <div className="h-full rounded-full bg-gold transition-all duration-700" style={{ width: `${Math.max(pct, user.deposited > BigInt(0) ? 2 : 0)}%` }} />
          </div>
          <p className="mt-3 text-sm text-muted">
            Your odds are your deposit multiplied by how long it has been in since the last draw, compared with everyone
            else. Deposit earlier and keep it in to raise them; a deposit made just before a draw counts for very little.
          </p>
        </>
      )}
    </section>
  );
}
