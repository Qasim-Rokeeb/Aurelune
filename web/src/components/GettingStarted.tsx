import { NETWORK } from "@/lib/config";
import { SectionHead } from "./SectionHead";

const STEPS = [
  { title: "Install Varial", body: "Add the Varial browser extension and create or import a Stellar account.", href: "https://docs.varialwallet.com/", cta: "Varial docs" },
  { title: "Switch to testnet", body: "In Varial, set the network to Testnet. Aurelune will tell you if it is on the wrong one." },
  { title: "Get test USDC", body: "Claim free testnet USDC from the Blend faucet. It has no real value.", href: NETWORK.blendFaucetUrl, cta: "Blend testnet app" },
  { title: "Deposit and wait", body: "Deposit above, then check back after the next draw. Withdraw whenever you like." },
] as const;

export function GettingStarted() {
  return (
    <section aria-labelledby="start" id="start">
      <SectionHead id="start" label="Get started" title="Four steps, about two minutes" />
      <ol className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s, i) => {
          const link = "href" in s ? s : null;
          return (
            <li key={s.title} className="border-t border-line pt-6">
              <p className="font-display text-5xl leading-none text-gold/80">{i + 1}</p>
              <h3 className="mt-5 text-2xl leading-tight">{s.title}</h3>
              <p className="mt-2 text-[0.9375rem] text-muted">{s.body}</p>
              {link && (
                <a href={link.href} target="_blank" rel="noreferrer" className="link-rule label mt-4 inline-block text-ink">
                  {link.cta}
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
