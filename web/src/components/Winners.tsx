import { SectionHead } from "./SectionHead";
import { ExternalLink } from "lucide-react";
import { NETWORK } from "@/lib/config";
import { formatUsdc, shortAddress } from "@/lib/format";
import type { LotteryState } from "@/lib/lottery";

export function Winners({ state, me }: { state: LotteryState | null; me: string | null }) {
  const winners = state?.recentWinners ?? [];
  return (
    <section aria-labelledby="winners" id="winners" data-testid="winners">
      <SectionHead id="winners" label="On-chain results" title="Recent winners" />
      <div className="mt-10 overflow-x-auto rounded-3xl border border-line bg-panel/70 shadow-glass">
        {!state ? (
          <p className="p-6 text-muted">Loading…</p>
        ) : winners.length === 0 ? (
          <p className="p-6 text-muted">No draws yet. The first winner will show up here.</p>
        ) : (
          <table className="w-full min-w-[20rem] text-left text-sm">
            <thead className="border-b border-line label">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">Round</th>
                <th scope="col" className="px-5 py-3 font-medium">Winner</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Prize</th>
                <th scope="col" className="hidden px-5 py-3 text-right font-medium sm:table-cell">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {winners.map((w) => (
                <tr key={w.round} data-testid="winner-row">
                  <td className="px-5 py-3.5 font-mono">#{w.round}</td>
                  <td className="px-5 py-3.5 font-mono">
                    <a
                      href={`${NETWORK.explorer}/account/${w.winner}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 hover:text-gold"
                    >
                      {shortAddress(w.winner)}
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                    {me === w.winner && (
                      <span className="ml-2 rounded-full bg-gold-soft px-2 py-0.5 font-sans text-xs text-gold">You</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums text-gold">
                    {formatUsdc(w.amount)} <span className="text-muted">USDC</span>
                  </td>
                  <td className="hidden px-5 py-3.5 text-right text-muted sm:table-cell">
                    <time dateTime={new Date(w.timestamp * 1000).toISOString()} suppressHydrationWarning>
                      {new Date(w.timestamp * 1000).toLocaleString("en-US", {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
