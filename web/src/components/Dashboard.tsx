"use client";
// Client root. Owns wallet + contract state and passes them to the presentational sections.
import { useLottery } from "@/hooks/useLottery";
import { useWallet } from "@/hooks/useWallet";
import { ActionPanel } from "./ActionPanel";
import { Compare } from "./Compare";
import { Faq } from "./Faq";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { GettingStarted } from "./GettingStarted";
import { HowItWorks } from "./HowItWorks";
import { Odds } from "./Odds";
import { PositionCard } from "./PositionCard";
import { PrizeHero } from "./PrizeHero";
import { SafetyNote } from "./SafetyNote";
import { Reveal } from "./Reveal";
import { UnderTheHood } from "./UnderTheHood";
import { Winners } from "./Winners";

export function Dashboard() {
  const wallet = useWallet();
  const { state, error, refresh } = useLottery(wallet.address);

  return (
    <>
      <Header
        address={wallet.address}
        connecting={wallet.connecting}
        onConnect={wallet.connect}
        onDisconnect={wallet.disconnect}
      />
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 pb-10 pt-28 sm:px-8 sm:pt-32 lg:px-[72px]">
        {error && (
          <p role="alert" className="mb-6 rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" data-testid="load-error">
            Couldn&rsquo;t read the contract: {error}. Retrying every few seconds.
          </p>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
          <PrizeHero state={state} />
          <div className="min-w-0 space-y-5">
            <ActionPanel
              address={wallet.address}
              connecting={wallet.connecting}
              walletError={wallet.error}
              state={state}
              onConnect={wallet.connect}
              sign={wallet.sign}
              onDone={refresh}
            />
            <PositionCard state={state} />
          </div>
        </div>
        <div className="mt-24 min-w-0 space-y-28">
          <Reveal><HowItWorks /></Reveal>
          <Reveal><Odds /></Reveal>
          <Reveal><Compare /></Reveal>
          <Reveal><UnderTheHood state={state} /></Reveal>
          <Reveal><GettingStarted /></Reveal>
          <Reveal><Winners state={state} me={wallet.address} /></Reveal>
          <Reveal><Faq /></Reveal>
          <Reveal><SafetyNote /></Reveal>
        </div>
      </main>
      <Footer />
    </>
  );
}
