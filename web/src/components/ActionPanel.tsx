"use client";
import { ArrowDownToLine, ArrowUpFromLine, ExternalLink, Loader2 } from "lucide-react";
import { useState } from "react";
import clsx from "clsx";
import { NETWORK } from "@/lib/config";
import { friendlyError } from "@/lib/errors";
import { MIN_DEPOSIT } from "@/lib/config";
import { formatUsdc, parseUsdc } from "@/lib/format";
import { submitLotteryAction, type LotteryState } from "@/lib/lottery";

type Mode = "deposit" | "withdraw";
type Status =
  | { kind: "idle" }
  | { kind: "working"; step: string }
  | { kind: "success"; hash: string; message: string }
  | { kind: "error"; message: string };

interface Props {
  address: string | null;
  connecting: boolean;
  walletError: string | null;
  state: LotteryState | null;
  onConnect: () => void;
  sign: (xdr: string) => Promise<string>;
  onDone: () => Promise<void> | void;
}

export function ActionPanel({ address, connecting, walletError, state, onConnect, sign, onDone }: Props) {
  const [mode, setMode] = useState<Mode>("deposit");
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const deposited = state?.user?.deposited ?? BigInt(0);
  const wallet = state?.user?.walletUsdc ?? BigInt(0);
  const max = mode === "deposit" ? wallet : deposited;
  const amount = parseUsdc(input);
  const tooMuch = amount !== null && amount > max;
  const belowMin = mode === "deposit" && amount !== null && amount > BigInt(0) && amount < MIN_DEPOSIT;
  const leavesDust =
    mode === "withdraw" && amount !== null && !tooMuch && deposited - amount > BigInt(0) && deposited - amount < MIN_DEPOSIT;
  const working = status.kind === "working";
  const canSubmit = !!address && amount !== null && !tooMuch && !belowMin && !leavesDust && !working && !(mode === "deposit" && state?.paused);

  async function submit() {
    if (!address || amount === null) return;
    setStatus({ kind: "working", step: "Preparing transaction…" });
    try {
      const hash = await submitLotteryAction(address, mode, amount, async (x) => {
        setStatus({ kind: "working", step: "Approve in your wallet…" });
        const signed = await sign(x);
        setStatus({ kind: "working", step: "Confirming on Stellar…" });
        return signed;
      });
      setStatus({
        kind: "success",
        hash,
        message: `${mode === "deposit" ? "Deposited" : "Withdrew"} ${formatUsdc(amount, 2)} USDC.`,
      });
      setInput("");
      await onDone();
      // The RPC can lag a ledger behind a confirmed transaction, so read once more shortly after.
      setTimeout(() => void onDone(), 4000);
    } catch (e) {
      setStatus({ kind: "error", message: friendlyError(e) });
    }
  }

  return (
    <section
      className="rise theme-slab slab-chamfer rounded-[32px] bg-panel p-6 text-ink shadow-float sm:p-8 lg:sticky lg:top-28"
      style={{ animationDelay: "0.12s" }}
      id="deposit"
      data-testid="action-panel"
      aria-label="Deposit or withdraw"
    >
      <div role="tablist" aria-label="Action" className="grid grid-cols-2 gap-1 rounded-full bg-ink/10 p-1">
        {(["deposit", "withdraw"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setInput("");
              setStatus({ kind: "idle" });
            }}
            data-testid={`tab-${m}`}
            className={clsx(
              "inline-flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-medium capitalize transition duration-500",
              mode === m ? "bg-ink text-panel" : "text-ink/80 hover:text-ink",
            )}
          >
            {m === "deposit" ? <ArrowDownToLine className="size-4" aria-hidden /> : <ArrowUpFromLine className="size-4" aria-hidden />}
            {m}
          </button>
        ))}
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between text-sm">
          <label htmlFor="amount" className="label">Amount</label>
          <span className="text-muted" data-testid="available">
            {mode === "deposit" ? "In wallet" : "Deposited"}:{" "}
            <span className="font-mono text-ink">{address ? formatUsdc(max, 2) : "—"}</span> USDC
          </span>
        </div>
        <div
          className={clsx(
            "flex items-center gap-3 rounded-xl border bg-bg px-4 py-3.5 transition focus-within:border-ink",
            tooMuch ? "border-danger/60" : "border-line-strong",
          )}
        >
          <input
            id="amount"
            data-testid="amount-input"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (status.kind !== "working") setStatus({ kind: "idle" });
            }}
            className="min-w-0 flex-1 bg-transparent font-mono text-2xl tabular-nums outline-none placeholder:text-muted/50"
            aria-invalid={tooMuch}
            aria-describedby="amount-help"
          />
          <button
            type="button"
            disabled={!address || max <= BigInt(0)}
            onClick={() => setInput(formatUsdc(max).replace(/,/g, "").replace(/\.?0+$/, ""))}
            className="rounded-full border border-line-strong px-3 py-1 text-xs font-semibold uppercase tracking-wider text-gold transition hover:bg-gold-soft disabled:opacity-40"
            data-testid="max-button"
          >
            Max
          </button>
          <span className="text-sm font-medium text-muted">USDC</span>
        </div>
        <p id="amount-help" className="mt-2 min-h-5 text-sm text-danger" role="status">
          {tooMuch
            ? `That's more than your ${mode === "deposit" ? "wallet balance" : "deposit"}.`
            : belowMin
              ? "The minimum deposit is 1 USDC."
              : leavesDust
                ? "Leave at least 1 USDC, or use Max to withdraw everything."
                : ""}
        </p>
      </div>

      {!address ? (
        <button
          onClick={onConnect}
          disabled={connecting}
          data-testid="panel-connect"
          className="mt-1 w-full rounded-full bg-gold py-3.5 text-base font-medium text-on-accent transition duration-500 hover:brightness-110 disabled:opacity-60"
        >
          {connecting ? "Connecting…" : "Connect Varial to start"}
        </button>
      ) : (
        <button
          onClick={submit}
          disabled={!canSubmit}
          data-testid="submit-button"
          className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gold py-3.5 text-base font-medium capitalize text-on-accent transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {working && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {working ? status.step : mode}
        </button>
      )}

      <div aria-live="polite" className="mt-4 min-h-6 text-sm" data-testid="status">
        {walletError && <p className="text-danger">{walletError}</p>}
        {status.kind === "error" && <p className="text-danger">{status.message}</p>}
        {status.kind === "success" && (
          <p className="text-mint">
            {status.message}{" "}
            <a
              href={`${NETWORK.explorer}/tx/${status.hash}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 underline underline-offset-2"
            >
              View transaction <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </p>
        )}
        {state?.paused && mode === "deposit" && (
          <p className="text-gold">Deposits are paused. You can still withdraw.</p>
        )}
      </div>

      {address && mode === "deposit" && wallet === BigInt(0) && state && (
        <p className="mt-2 rounded-xl border border-line bg-panel2 p-3 text-sm text-muted" data-testid="faucet-hint">
          No testnet USDC yet? Connect your wallet on the{" "}
          <a href={NETWORK.blendFaucetUrl} target="_blank" rel="noreferrer" className="text-gold underline underline-offset-2">
            Blend testnet app
          </a>{" "}
          and claim from its faucet, then come back.
        </p>
      )}
    </section>
  );
}
