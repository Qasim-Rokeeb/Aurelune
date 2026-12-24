import { Plus } from "lucide-react";
import { SectionHead } from "./SectionHead";

const ITEMS = [
  { q: "Can I lose my deposit?", a: "The draw can't take it: prizes come only from interest. The real risk sits with Blend, the lending pool. If it lost money or froze, you could get back less or have to wait. Losses are not shared: people who withdraw first are paid in full, and the last to leave absorbs the shortfall. That is why this is a testnet demo." },
  { q: "Where does the prize come from?", a: "From interest. All deposits are lent through Blend. The pot is the pool position minus everyone's total deposits, so it grows as interest accrues." },
  { q: "How is the winner chosen?", a: "After the countdown ends, the draw keeper reveals a secret it committed to in advance and the contract mixes it with the network's randomness to pick one depositor, weighted by deposit size and how long it has been in since the last draw. If the keeper doesn't show up in time, anyone can settle the draw using the network's randomness alone. This suits a demo but not large prizes." },
  { q: "How often are draws?", a: "The interval is set on the contract (currently one minute for the testnet demo) and shown in the countdown. A draw only runs when there is a prize to pay." },
  { q: "Can I withdraw any time?", a: "Yes, in full, at any time, even if deposits are paused. If the Blend pool is nearly fully borrowed, free liquidity can limit the size of a withdrawal until borrowers repay." },
  { q: "Why is the prize so small?", a: "Testnet interest on small deposits is a fraction of a cent per hour. On a live network with larger pools, the pot would be meaningful." },
  { q: "Which wallet do I need?", a: "Varial, a Stellar browser wallet (previously called Freighter). Any account on testnet works." },
  { q: "Is this audited or on mainnet?", a: "No. Aurelune runs on Stellar testnet only and has not been audited. Don't use real funds." },
] as const;

export function Faq() {
  return (
    <section aria-labelledby="faq" id="faq" data-testid="faq">
      <SectionHead id="faq" label="Questions" title="Plain answers" />
      <div className="mt-10 divide-y divide-line border-y border-line">
        {ITEMS.map((it) => (
          <details key={it.q} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-xl [&::-webkit-details-marker]:hidden">
              <span className="font-display text-2xl leading-tight">{it.q}</span>
              <Plus className="size-5 shrink-0 text-gold transition-transform duration-500 group-open:rotate-45" aria-hidden />
            </summary>
            <p className="mt-3 max-w-2xl text-muted">{it.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
