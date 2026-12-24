import { SectionHead } from "./SectionHead";
import { Coins, Dices, ShieldCheck } from "lucide-react";

const STEPS = [
  {
    icon: Coins,
    title: "Deposit USDC",
    body: "Your USDC is lent out through Blend, a lending protocol on Stellar, and starts earning interest.",
  },
  {
    icon: Dices,
    title: "Interest becomes the prize",
    body: "Each round the contract pays out only the interest earned, to one depositor. Bigger deposits held for longer get better odds.",
  },
  {
    icon: ShieldCheck,
    title: "Take your money back",
    body: "Your deposit is never used for prizes. Withdraw it whenever you like, even if the lottery is paused.",
  },
] as const;

export function HowItWorks() {
  return (
    <section aria-labelledby="how" id="how">
      <SectionHead id="how" label="The idea" title="How it works" />
      <ol className="mt-10 grid gap-4 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, body }, i) => (
          <li key={title} className="card-hover rounded-3xl border border-line bg-panel/70 p-7 shadow-glass">
            <div className="flex items-center justify-between">
              <span className="grid size-10 place-items-center rounded-full bg-gold-soft text-gold">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="label">0{i + 1}</span>
            </div>
            <h3 className="mt-6 font-display text-2xl leading-tight">{title}</h3>
            <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted">{body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
