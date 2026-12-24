"use client";
import { LogOut, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { APP_NAME, NETWORK } from "@/lib/config";
import { shortAddress } from "@/lib/format";

interface Props {
  address: string | null;
  connecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}

// Nav pattern from DESIGN_BRIEF.md section 6: transparent at the top, a floating blurred pill after
// scrolling. Transitions are 600 ms on the expo-out curve (measured on the reference).
const SCROLL_THRESHOLD = 24;

export function Header({ address, connecting, onConnect, onDisconnect }: Props) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > SCROLL_THRESHOLD);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div
        data-scrolled={scrolled}
        className={clsx(
          "mx-auto flex items-center justify-between transition-[margin,padding,background-color,backdrop-filter,border-radius,box-shadow,max-width] duration-[600ms] ease-[var(--ease-out-expo)]",
          scrolled
            ? "mt-3 max-w-[1100px] rounded-full bg-panel/75 px-4 py-2.5 shadow-glass backdrop-blur-xl sm:px-6"
            : "mt-0 max-w-[1440px] rounded-none bg-transparent px-5 py-6 sm:px-8 lg:px-[72px] lg:py-7",
        )}
      >
        <a href="#top" className="flex items-center gap-2.5" aria-label={`${APP_NAME} home`}>
          <Logo />
          <span className="font-display text-2xl leading-none tracking-tight">{APP_NAME}</span>
          <span
            className="label ml-1 hidden rounded-full border border-line-strong px-2 py-0.5 sm:inline"
            data-testid="network-badge"
          >
            {NETWORK.name}
          </span>
        </a>

        <nav aria-label="Sections" className="hidden items-center gap-2 lg:flex">
          {[["#how", "How it works"], ["#odds", "Odds"], ["#hood", "Under the hood"], ["#faq", "FAQ"], ["#winners", "Winners"]].map(([href, text]) => (
            <a key={href} href={href} className="rounded-full border-2 border-ink px-4 py-1.5 text-[13px] font-medium transition-colors duration-300 hover:bg-ink hover:text-on-accent">
              {text}
            </a>
          ))}
        </nav>

        {address ? (
          <div className="flex items-center gap-2" data-testid="wallet-connected">
            <span className="rounded-full bg-ink/[0.06] px-3.5 py-2 font-mono text-sm shadow-[inset_0_0_0_1px_var(--line-strong)]">
              {shortAddress(address)}
            </span>
            <button
              onClick={onDisconnect}
              className="grid size-9 place-items-center rounded-full text-muted shadow-[inset_0_0_0_1px_var(--line-strong)] transition-colors duration-300 hover:text-ink"
              aria-label="Disconnect wallet"
            >
              <LogOut className="size-4" aria-hidden />
            </button>
          </div>
        ) : (
          <button
            onClick={onConnect}
            disabled={connecting}
            data-testid="connect-wallet"
            className="btn-ghost"
          >
            <Wallet className="size-4" aria-hidden />
            {connecting ? "Connecting…" : "Connect wallet"}
          </button>
        )}
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg width="26" height="30" viewBox="10 6 44 52" fill="none" aria-hidden>
      <path d="M12 56V28a20 20 0 0 1 40 0V56H41V28a9 9 0 0 0-18 0V56Z" fill="var(--gold)" />
      <circle cx="32" cy="45" r="5" fill="var(--gold)" />
    </svg>
  );
}
