// Contract error codes from contracts/lottery/src/lib.rs (enum Error).
const CONTRACT_ERRORS: Record<number, string> = {
  1: "Enter an amount greater than zero.",
  2: "You can't withdraw more than you've deposited.",
  3: "The lottery is paused. Withdrawals still work.",
  4: "The next draw isn't ready yet.",
  5: "There's no prize to draw yet.",
  6: "There are no depositors yet.",
  7: "The lottery is full (300 depositors max on this demo).",
  8: "The Blend reserve is disabled.",
  9: "Arithmetic overflow.",
  10: "The draw secret doesn't match the committed value.",
  11: "The draw is due but still waiting for the admin's reveal. Anyone can settle after the grace period.",
  12: "Deposits are capped right now. Try a smaller amount, or withdraw-only for the moment.",
  13: "There is no pending admin change.",
  14: "Nobody has held a deposit long enough to count yet. The draw will work a little later.",
  15: "The minimum deposit is 1 USDC.",
  16: "That would leave less than 1 USDC. Leave at least 1 USDC, or withdraw everything.",
  17: "That setting is outside the allowed range.",
};

/** Turn SDK, wallet and RPC errors into one short sentence for the UI. */
export function friendlyError(e: unknown): string {
  const raw = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
  const code = raw.match(/Error\(Contract, #(\d+)\)/);
  if (code && CONTRACT_ERRORS[Number(code[1])]) return CONTRACT_ERRORS[Number(code[1])];
  if (/trustline|trust line/i.test(raw)) {
    return "Your account needs a testnet USDC trustline. Claim test USDC from the Blend testnet faucet first.";
  }
  if (/declined|rejected|denied|cancel/i.test(raw)) return "You cancelled the request in your wallet.";
  if (/insufficient|balance is not sufficient|underfunded/i.test(raw)) {
    return "Not enough USDC in your wallet for that amount.";
  }
  if (/Account not found|account.*not.*found|404/i.test(raw)) {
    return "This account isn't funded on testnet yet. Fund it with Friendbot first.";
  }
  return raw.length > 220 ? `${raw.slice(0, 220)}…` : raw;
}
