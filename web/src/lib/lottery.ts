// Contract client for the no-loss lottery. Safe to import on the server and in the browser.
// Reads use simulateTransaction (no wallet needed). Writes build a transaction, hand it to a
// `sign` callback (the wallet), submit it and wait for the result.
import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  SorobanDataBuilder,
  Transaction,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import {
  BLEND_POOL_ID,
  LOTTERY_CONTRACT_ID,
  NETWORK,
  RECENT_WINNERS,
  USDC_CONTRACT_ID,
} from "./config";

const server = new rpc.Server(NETWORK.rpcUrl);

export interface RoundResult {
  round: number;
  winner: string;
  amount: bigint;
  timestamp: number; // unix seconds
  /** True if the admin's committed secret was mixed in; false for the host-PRNG fallback. */
  committed: boolean;
}

export interface LotteryState {
  /** Sum of everyone's deposits (USDC stroops). Never used for prizes. */
  totalPrincipal: bigint;
  /** Interest earned in Blend minus principal (USDC stroops). What `draw` pays out. */
  prizePot: bigint;
  /** Unix seconds after which a draw is due. */
  nextDrawTime: number;
  round: number;
  paused: boolean;
  depositorCount: number;
  /** Max total principal (USDC stroops) the contract accepts, or null if unlimited. */
  depositCap: bigint | null;
  /** True when the admin has committed a secret for the next draw. */
  drawCommitted: boolean;
  /** The committed sha256 (hex), or null. Lets a keeper check that it still holds the matching secret. */
  drawCommitment: string | null;
  /** Seconds after a draw is due before anyone can settle without the admin's secret. */
  fallbackGrace: number;
  /** Blend USDC reserve utilization in basis points (borrowed / supplied), or null if unreadable. */
  poolUtilizationBps: number | null;
  recentWinners: RoundResult[];
  /** Present only when a user address was passed. */
  user?: {
    address: string;
    deposited: bigint;
    walletUsdc: bigint;
    /** Chance (basis points) to win a draw settled right now: balance x time held, vs everyone. */
    chanceBps: number;
  };
  fetchedAt: number; // unix ms
}

const addr = (a: string) => nativeToScVal(a, { type: "address" });
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });

async function read<T>(contractId: string, method: string, args: xdr.ScVal[] = []): Promise<T> {
  // Simulation doesn't need a real account; any valid key with sequence 0 works.
  const source = new Account(Keypair.random().publicKey(), "0");
  const tx = new TransactionBuilder(source, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK.passphrase,
  })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  if (!sim.result) throw new Error(`No result from ${method}`);
  return scValToNative(sim.result.retval) as T;
}

interface RawRoundResult {
  winner: string;
  amount: bigint;
  timestamp: bigint;
  committed: boolean;
}

interface RawReserve {
  data: { b_rate: bigint; d_rate: bigint; b_supply: bigint; d_supply: bigint };
}

/** Anything at or above this is treated as "no cap" (the contract default is i128::MAX). */
const NO_CAP_FROM = BigInt(1) << BigInt(100);
const RATE_SCALE = BigInt(1_000_000_000_000);

/** Borrowed / supplied for the Blend USDC reserve, in basis points. Null if it can't be read. */
async function readPoolUtilization(): Promise<number | null> {
  try {
    const r = await read<RawReserve>(BLEND_POOL_ID, "get_reserve", [addr(USDC_CONTRACT_ID)]);
    const supplied = (r.data.b_supply * r.data.b_rate) / RATE_SCALE;
    const borrowed = (r.data.d_supply * r.data.d_rate) / RATE_SCALE;
    if (supplied <= BigInt(0)) return null;
    return Number((borrowed * BigInt(10_000)) / supplied);
  } catch {
    return null;
  }
}

export async function getLotteryState(userAddress?: string): Promise<LotteryState> {
  const c = LOTTERY_CONTRACT_ID;
  const [totalPrincipal, prizePot, nextDrawTime, round, paused, depositors, cap, commitment, fallbackGrace, poolUtilizationBps] =
    await Promise.all([
    read<bigint>(c, "total_principal"),
    read<bigint>(c, "prize_pot"),
    read<bigint>(c, "next_draw_time"),
    read<number>(c, "round"),
    read<boolean>(c, "is_paused"),
    read<string[]>(c, "depositors"),
    read<bigint>(c, "deposit_cap"),
    read<Uint8Array | null | undefined>(c, "commitment"),
    read<bigint>(c, "fallback_grace"),
    readPoolUtilization(),
  ]);

  const first = Math.max(1, round - RECENT_WINNERS + 1);
  const rounds = Array.from({ length: Math.max(0, round - first + 1) }, (_, i) => round - i);
  const recentWinners = (
    await Promise.all(
      rounds.map(async (n): Promise<RoundResult | null> => {
        const r = await read<RawRoundResult | null | undefined>(c, "round_result", [
          nativeToScVal(n, { type: "u32" }),
        ]);
        return r ? { round: n, winner: r.winner, amount: r.amount, timestamp: Number(r.timestamp), committed: Boolean(r.committed) } : null;
      }),
    )
  ).filter((r): r is RoundResult => r !== null);

  let user: LotteryState["user"];
  if (userAddress) {
    const [deposited, walletUsdc, chanceBps] = await Promise.all([
      read<bigint>(c, "balance_of", [addr(userAddress)]),
      // A missing trustline makes the token read fail; treat that as a zero balance.
      read<bigint>(USDC_CONTRACT_ID, "balance", [addr(userAddress)]).catch(() => BigInt(0)),
      read<number>(c, "win_chance_bps", [addr(userAddress)]).catch(() => 0),
    ]);
    user = { address: userAddress, deposited, walletUsdc, chanceBps: Number(chanceBps) };
  }

  return {
    totalPrincipal,
    prizePot,
    nextDrawTime: Number(nextDrawTime),
    round,
    paused,
    depositorCount: depositors.length,
    depositCap: cap >= NO_CAP_FROM ? null : cap,
    drawCommitted: commitment != null,
    drawCommitment: commitment == null ? null : Buffer.from(commitment).toString("hex"),
    fallbackGrace: Number(fallbackGrace),
    poolUtilizationBps,
    recentWinners,
    user,
    fetchedAt: Date.now(),
  };
}

/** Signs a transaction envelope XDR and returns the signed XDR. Provided by the wallet. */
export type SignFn = (xdrToSign: string) => Promise<string>;

/** Deposit or withdraw `amount` (USDC stroops) as `user`. Resolves with the transaction hash. */
export async function submitLotteryAction(
  user: string,
  method: "deposit" | "withdraw",
  amount: bigint,
  sign: SignFn,
): Promise<string> {
  const account = await server.getAccount(user);
  const built = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK.passphrase,
  })
    .addOperation(new Contract(LOTTERY_CONTRACT_ID).call(method, addr(user), i128(amount)))
    .setTimeout(60)
    .build();

  // Simulates, then adds the resource footprint, fees and auth entries.
  const prepared = withResourceMargin(await server.prepareTransaction(built));
  const signedXdr = await sign(prepared.toXDR());
  const signed = TransactionBuilder.fromXDR(signedXdr, NETWORK.passphrase);

  const sent = await server.sendTransaction(signed);
  if (sent.status !== "PENDING") {
    throw new Error(`Network rejected the transaction (${sent.status}).`);
  }
  const result = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (result.status === "SUCCESS") return sent.hash;
  if (result.status === "NOT_FOUND") {
    throw new Error(`Still pending after 30 checks. Check ${sent.hash} on the explorer before retrying.`);
  }
  let code = "";
  try {
    code = result.resultXdr.result.type;
  } catch {
    // keep the generic message
  }
  throw new Error(`The transaction failed on-chain${code ? ` (${code})` : ""}. Nothing was changed; try again.`);
}

// Simulation measures resources at one instant. The keeper's draw touches the same Blend pool
// state, so a call can land a little heavier than it simulated. Pad the limits so that does not
// fail the transaction. Unused resource fee is refunded; only the declared limits are charged.
const MARGIN_NUM = BigInt(125);
const FEE_MARGIN_NUM = BigInt(130);
const HUNDRED = BigInt(100);
function withResourceMargin(tx: Transaction): Transaction {
  const env = tx.toEnvelope();
  if (env.type !== "envelopeTypeTx") return tx;
  const ext = env.v1.tx.ext;
  if (ext.type !== "sorobanData") return tx;
  const sd = ext.sorobanData;
  const pad = (n: number) => Number((BigInt(n) * MARGIN_NUM) / HUNDRED);
  const oldFee = sd.resourceFee;
  const newFee = (oldFee * FEE_MARGIN_NUM) / HUNDRED;
  const data = new SorobanDataBuilder(sd).setResources(
    pad(sd.resources.instructions),
    pad(sd.resources.diskReadBytes),
    pad(sd.resources.writeBytes),
  );
  data.setResourceFee(newFee);
  return TransactionBuilder.cloneFrom(tx, {
    fee: (BigInt(tx.fee) + (newFee - oldFee)).toString(),
    sorobanData: data.build(),
    networkPassphrase: NETWORK.passphrase,
  }).build();
}

export { Address };
