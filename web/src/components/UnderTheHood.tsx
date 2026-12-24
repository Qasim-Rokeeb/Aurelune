import { ArrowRight, ExternalLink, Lock, Scale, ShieldCheck, Unlock } from "lucide-react";
import { BLEND_POOL_ID, LOTTERY_CONTRACT_ID, NETWORK, USDC_CONTRACT_ID } from "@/lib/config";
import { formatUsdc, shortAddress } from "@/lib/format";
import type { LotteryState } from "@/lib/lottery";
import { SectionHead } from "./SectionHead";

const FLOW = [
  { title: "Savers", body: "Deposit USDC into the Aurelune contract." },
  { title: "Aurelune contract", body: "Records each balance and supplies everything to Blend." },
  { title: "Blend pool", body: "Lends the USDC to borrowers and pays interest." },
  { title: "Prize", body: "Interest above total deposits is paid to one saver." },
] as const;

const GUARANTEES = [
  { icon: Lock, title: "Principal is sacred", body: "A draw can only withdraw the prize pot: the pool position minus total deposits. Deposits are never touched." },
  { icon: Unlock, title: "Always withdrawable", body: "Withdrawals are never blocked, including when deposits are paused. Liquidity in the Blend pool is the only limit." },
  { icon: ShieldCheck, title: "Fixed pool", body: "The Blend pool is set when the contract is created. No admin function can redirect funds somewhere else." },
  { icon: Scale, title: "Proportional draw", body: "Winners are weighted by deposit size and time held since the last draw. Each draw mixes a secret the keeper committed to in advance with the network's randomness; if the secret isn't revealed in time, anyone can settle the draw. Up to 300 savers per contract." },
] as const;

export function UnderTheHood({ state }: { state: LotteryState | null }) {
  const contracts = [
    { label: "Aurelune contract", id: LOTTERY_CONTRACT_ID },
    { label: "Blend pool (TestnetV2)", id: BLEND_POOL_ID },
    { label: "USDC token", id: USDC_CONTRACT_ID },
  ];
  return (
    <section aria-labelledby="hood" id="hood" data-testid="under-the-hood">
      <SectionHead
        id="hood"
        label="Under the hood"
        title="Open contracts, no custody"
        intro="Aurelune is a Soroban smart contract on Stellar. Nobody holds your money but the contract and the lending pool it uses."
      />

      <ol className="mt-10 grid gap-3 md:grid-cols-4" aria-label="Where the money flows">
        {FLOW.map((f, i) => (
          <li key={f.title} className="relative rounded-3xl border border-line bg-panel/70 p-6 shadow-glass">
            <p className="label">Step 0{i + 1}</p>
            <h3 className="mt-3 text-2xl leading-tight">{f.title}</h3>
            <p className="mt-2 text-[0.9375rem] text-muted">{f.body}</p>
            {i < FLOW.length - 1 && (
              <ArrowRight className="absolute -right-[1.1rem] top-1/2 z-10 hidden size-5 -translate-y-1/2 rounded-full bg-bg text-gold md:block" aria-hidden />
            )}
          </li>
        ))}
      </ol>

      <ul className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {GUARANTEES.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex gap-4 border-t border-line pt-6">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-soft text-gold">
              <Icon className="size-5" aria-hidden />
            </span>
            <div>
              <h3 className="text-2xl leading-tight">{title}</h3>
              <p className="mt-2 text-[0.9375rem] text-muted">{body}</p>
            </div>
          </li>
        ))}
      </ul>

      <dl className="mt-12 grid gap-3 sm:grid-cols-3" aria-label="Live safety limits" data-testid="live-limits">
        {[
          {
            id: "pool-utilization",
            label: "Blend pool utilization",
            value: state?.poolUtilizationBps == null ? "—" : `${(state.poolUtilizationBps / 100).toFixed(1)}%`,
            note: "Share of the pool's USDC that is lent out. High values can delay withdrawals.",
          },
          {
            id: "deposit-cap",
            label: "Deposit cap",
            value: !state ? "—" : state.depositCap === null ? "None" : `${formatUsdc(state.depositCap, 0)} USDC`,
            note: "Limits total exposure to the lending pool. Never blocks withdrawals.",
          },
          {
            id: "draw-secret",
            label: "Next draw secret",
            value: !state ? "—" : state.drawCommitted ? "Committed" : "Not yet committed",
            note: `Without a reveal, anyone can settle ${state ? Math.round(state.fallbackGrace / 60) : "a few"} min after the draw is due.`,
          },
        ].map((x) => (
          <div key={x.id} className="rounded-3xl border border-line bg-panel/70 p-6 shadow-glass">
            <dt className="label">{x.label}</dt>
            <dd className="mt-3 font-mono text-2xl" data-testid={x.id}>{x.value}</dd>
            <p className="mt-2 text-sm text-muted">{x.note}</p>
          </div>
        ))}
      </dl>

      <div className="mt-4 rounded-3xl border border-line bg-panel/70 p-6 shadow-glass sm:p-8">
        <p className="label">Verify it yourself</p>
        <ul className="mt-4 divide-y divide-line">
          {contracts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>{c.label}</span>
              <a
                href={`${NETWORK.explorer}/contract/${c.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-mono text-sm text-muted transition-colors hover:text-gold"
              >
                {shortAddress(c.id)} <ExternalLink className="size-3" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">
          Building a bot or an agent? Live state is at{" "}
          <a href="/api/lottery" className="font-mono text-ink underline underline-offset-4">/api/lottery</a>{" "}
          and a plain-text summary is at{" "}
          <a href="/llms.txt" className="font-mono text-ink underline underline-offset-4">/llms.txt</a>.
        </p>
      </div>
    </section>
  );
}
