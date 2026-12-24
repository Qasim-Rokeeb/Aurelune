// End-to-end check of the web client's contract code against the live testnet deployment.
// Deposits then withdraws a small amount using a secret key instead of a wallet.
//
//   SK=$(stellar keys secret lottery-alice) npx tsx scripts/e2e-testnet.mts [amount, default 10.5]
//
// The account needs testnet XLM and test USDC (see AGENTS.md). Testnet keys only.
import { Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";
import { friendlyError } from "../src/lib/errors";
import { formatUsdc, parseUsdc } from "../src/lib/format";
import { getLotteryState, submitLotteryAction } from "../src/lib/lottery";

const secret = process.env.SK;
if (!secret) throw new Error("Set SK to a testnet secret key (S...).");
const kp = Keypair.fromSecret(secret);
const me = kp.publicKey();
const amount = parseUsdc(process.argv[2] ?? "10.5");
if (amount === null) throw new Error("Invalid amount.");

const sign = async (x: string) => {
  const tx = TransactionBuilder.fromXDR(x, Networks.TESTNET);
  tx.sign(kp);
  return tx.toXDR();
};

const show = async (label: string) => {
  const s = await getLotteryState(me);
  console.log(
    `${label}: principal=${formatUsdc(s.totalPrincipal)} mine=${formatUsdc(s.user!.deposited)} ` +
      `wallet=${formatUsdc(s.user!.walletUsdc)} pot=${formatUsdc(s.prizePot)} depositors=${s.depositorCount}`,
  );
  return s;
};

await show("before");
console.log("deposit tx", await submitLotteryAction(me, "deposit", amount, sign));
await show("after deposit");
console.log("withdraw tx", await submitLotteryAction(me, "withdraw", amount, sign));
const end = await show("after withdraw");

// Withdrawing more than is deposited must produce the friendly contract error.
try {
  await submitLotteryAction(me, "withdraw", end.user!.deposited + amount, sign);
  console.log("UNEXPECTED: over-withdraw succeeded");
  process.exitCode = 1;
} catch (e) {
  console.log("over-withdraw rejected ->", friendlyError(e));
}
