// Keeper: commits a draw secret, then reveals it and calls `draw` when a draw is due.
//
//   KEEPER_SK=$(stellar keys secret lottery-keeper) npx tsx scripts/keeper.mts            # one check, then exit
//   KEEPER_SK=$(stellar keys secret lottery-keeper) npx tsx scripts/keeper.mts --watch    # keep checking
//   npx tsx scripts/keeper.mts --dry-run --watch                                          # decide only, no key needed
//
// Each round: (1) generate a random 32-byte secret, save it to a 0600 file, THEN send
// `commit_draw(sha256(secret))`; (2) when the draw is due, send `draw(Some(secret))`. If the secret is
// lost or does not match the on-chain commitment, the keeper commits a fresh one and retries; if the
// grace period has already passed it settles with `draw(None)` (host PRNG only). `commit_draw` is keeper-only (the admin
// cannot call it), so KEEPER_SK must be the keeper account's secret key (testnet only), NOT the admin's;
// `draw` itself is open to anyone. The key is read
// from the environment, never from argv, and never logged. The secret file is never logged either.
// Each check reads the contract first and only sends a transaction when it is needed.
//
// Second keeper (backup): run with --settle-only on another host. It never commits or reveals; it waits until a
// draw is overdue past the fallback grace (the primary keeper missed it) and then calls `draw(None)`. It needs no
// privileged key: KEEPER_SK can be ANY funded testnet account, ideally not the keeper's or the admin's.
//
// Environment: KEEPER_SK              keeper secret key, the contract's `keeper()` (any funded account with --settle-only; not needed with --dry-run)
//              KEEPER_SECRET_FILE     where to keep the draw secret (default ~/.local/state/aurelune-keeper/draw-secret.json)
//              KEEPER_ALERT_WEBHOOK   optional URL; gets a JSON {"text": "..."} POST after 3 failures in a row and on recovery
//
// Options:  --settle-only      backup mode: only settle draws that are overdue past the grace period
//           --watch            loop forever (default: check once)
//           --dry-run          log what would happen, send nothing
//           --poll <seconds>   max wait between checks in watch mode (default 30)
//           --min-prize <usdc> skip draws smaller than this many USDC (default 0; contract needs > 0)
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { BASE_FEE, Contract, Keypair, TransactionBuilder, nativeToScVal, rpc, xdr } from "@stellar/stellar-sdk";
import { LOTTERY_CONTRACT_ID, NETWORK } from "../src/lib/config";
import { friendlyError } from "../src/lib/errors";
import { formatUsdc, parseUsdc } from "../src/lib/format";
import { getLotteryState } from "../src/lib/lottery";
import { restoreFootprint } from "./restore.mjs";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const watch = flag("watch");
const dryRun = flag("dry-run");
const settleOnly = flag("settle-only");
const pollSeconds = Math.max(5, Number(opt("poll") ?? 30));
const minPrizeArg = opt("min-prize");
const parsedMin = minPrizeArg === undefined ? BigInt(0) : parseUsdc(minPrizeArg);
if (parsedMin === null) throw new Error("--min-prize must be a positive number of USDC, e.g. 0.01");
const minPrize: bigint = parsedMin;

const secret = process.env.KEEPER_SK;
if (!secret && !dryRun) throw new Error("Set KEEPER_SK to the keeper's testnet secret key (S...), or use --dry-run.");
const keypair = secret ? Keypair.fromSecret(secret) : null;

const server = new rpc.Server(NETWORK.rpcUrl);
const log = (msg: string) => console.log(`${new Date().toISOString()} ${msg}`);

const secretFile = process.env.KEEPER_SECRET_FILE ?? join(homedir(), ".local/state/aurelune-keeper/draw-secret.json");
const alertWebhook = process.env.KEEPER_ALERT_WEBHOOK;

interface StoredSecret {
  contractId: string;
  secretHex: string;
  commitmentHex: string;
}

const sha256Hex = (hex: string) => createHash("sha256").update(Buffer.from(hex, "hex")).digest("hex");

function loadSecret(): StoredSecret | null {
  if (!existsSync(secretFile)) return null;
  try {
    const v = JSON.parse(readFileSync(secretFile, "utf8")) as StoredSecret;
    const ok =
      v.contractId === LOTTERY_CONTRACT_ID &&
      /^[0-9a-f]{64}$/.test(v.secretHex) &&
      sha256Hex(v.secretHex) === v.commitmentHex;
    return ok ? v : null;
  } catch {
    return null;
  }
}

/** Writes the new secret to disk (0600) BEFORE it is committed, so a crash cannot lose it. */
function saveSecret(v: StoredSecret) {
  mkdirSync(dirname(secretFile), { recursive: true, mode: 0o700 });
  writeFileSync(secretFile, JSON.stringify(v), { mode: 0o600 });
  chmodSync(secretFile, 0o600);
}

async function notify(text: string) {
  if (!alertWebhook) return;
  try {
    await fetch(alertWebhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: `[aurelune-keeper${settleOnly ? " backup" : ""}] ${text}` }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    log("could not deliver the alert webhook");
  }
}

/** Builds, signs and submits one contract call as the keeper. Throws on any failure. */
async function send(method: string, ...callArgs: xdr.ScVal[]): Promise<string> {
  return sendOnce(false, method, callArgs);
}

async function sendOnce(restored: boolean, method: string, callArgs: xdr.ScVal[]): Promise<string> {
  if (!keypair) throw new Error("No keeper key.");
  const account = await server.getAccount(keypair.publicKey());
  const built = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(new Contract(LOTTERY_CONTRACT_ID).call(method, ...callArgs))
    .setTimeout(60)
    .build();
  // Archived entries (lifetime ran out, e.g. after a long pause) must be restored before the call
  // can run. Simulation tells us; restore, then rebuild with a fresh sequence number.
  const sim = await server.simulateTransaction(built);
  if (rpc.Api.isSimulationRestore(sim)) {
    if (restored) throw new Error(`${method}: entries are still archived after a restore.`);
    log(`${method}: some contract entries were archived, restoring them first`);
    const hash = await restoreFootprint({
      server,
      keypair,
      networkPassphrase: NETWORK.passphrase,
      data: sim.restorePreamble.transactionData,
      minResourceFee: sim.restorePreamble.minResourceFee,
    });
    log(`restored archived entries: tx ${hash}`);
    return sendOnce(true, method, callArgs);
  }
  // Simulation fails here (before any fee is paid) if the call is not allowed.
  const prepared = await server.prepareTransaction(built);
  prepared.sign(keypair);
  const sent = await server.sendTransaction(prepared);
  if (sent.status !== "PENDING") throw new Error(`Network rejected ${method} (${sent.status}).`);
  const result = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (result.status === "SUCCESS") return sent.hash;
  if (result.status === "NOT_FOUND") throw new Error(`${method} still pending after 30 checks: ${sent.hash}`);
  throw new Error(`${method} failed on-chain: ${sent.hash}`);
}

type Outcome =
  | { kind: "drew"; hash: string; committed: boolean }
  | { kind: "committed"; hash: string }
  | { kind: "wait"; reason: string; retryInSeconds?: number }
  | { kind: "would-draw" }
  | { kind: "would-commit" };

/** Reads the contract, keeps a matching commitment in place, and draws when due. Throws on real failures. */
async function checkOnce(): Promise<Outcome> {
  const s = await getLotteryState();
  const now = Math.floor(Date.now() / 1000);

  if (s.paused) return { kind: "wait", reason: "paused" };
  if (s.depositorCount === 0 || s.totalPrincipal <= BigInt(0)) return { kind: "wait", reason: "no depositors" };

  if (settleOnly) {
    const due = s.nextDrawTime <= now;
    if (!due) return { kind: "wait", reason: `next draw in ${s.nextDrawTime - now}s`, retryInSeconds: s.nextDrawTime - now + 2 };
    const overdueAt = s.nextDrawTime + s.fallbackGrace;
    if (now < overdueAt) {
      return { kind: "wait", reason: `leaving the primary keeper ${overdueAt - now}s more`, retryInSeconds: overdueAt - now + 2 };
    }
    if (s.prizePot <= BigInt(0)) return { kind: "wait", reason: "prize pot is empty" };
    if (s.prizePot < minPrize) return { kind: "wait", reason: `pot ${formatUsdc(s.prizePot)} USDC is below --min-prize` };
    if (dryRun || !keypair) return { kind: "would-draw" };
    const hash = await send("draw", nativeToScVal(null));
    return { kind: "drew", hash, committed: false };
  }

  const stored = loadSecret();
  const matches = stored !== null && s.drawCommitment === stored.commitmentHex;
  const due = s.nextDrawTime <= now;
  const graceOver = now >= s.nextDrawTime + s.fallbackGrace;

  // Make sure the contract holds a commitment we can reveal. Do this early, before the draw is due.
  if (!matches && !(due && graceOver)) {
    if (dryRun || !keypair) return { kind: "would-commit" };
    const secretHex = randomBytes(32).toString("hex");
    const commitmentHex = sha256Hex(secretHex);
    saveSecret({ contractId: LOTTERY_CONTRACT_ID, secretHex, commitmentHex });
    const hash = await send("commit_draw", xdr.ScVal.scvBytes(Buffer.from(commitmentHex, "hex")));
    return { kind: "committed", hash };
  }

  if (!due) {
    return { kind: "wait", reason: `next draw in ${s.nextDrawTime - now}s`, retryInSeconds: s.nextDrawTime - now + 2 };
  }
  if (s.prizePot <= BigInt(0)) return { kind: "wait", reason: "prize pot is empty" };
  if (s.prizePot < minPrize) {
    return { kind: "wait", reason: `pot ${formatUsdc(s.prizePot)} USDC is below --min-prize` };
  }
  if (dryRun || !keypair) return { kind: "would-draw" };

  // Reveal when we hold the matching secret; otherwise (grace over) settle with the host PRNG only.
  const arg = matches && stored ? xdr.ScVal.scvBytes(Buffer.from(stored.secretHex, "hex")) : nativeToScVal(null);
  const hash = await send("draw", arg);
  return { kind: "drew", hash, committed: matches };
}

/** One check, with contract "not yet" errors treated as normal waiting rather than failures. */
async function tick(): Promise<{ outcome: Outcome | null; failed: boolean }> {
  try {
    const outcome = await checkOnce();
    if (outcome.kind === "committed") {
      log(`committed a draw secret: tx ${outcome.hash}`);
    } else if (outcome.kind === "would-commit") {
      log("dry run: a draw secret would be committed");
    } else if (outcome.kind === "drew") {
      const s = await getLotteryState();
      const last = s.recentWinners[0];
      log(
        `DREW round ${s.round} (${outcome.committed ? "committed secret" : "host PRNG fallback"}): tx ${outcome.hash}` +
          (last ? ` winner ${last.winner} prize ${formatUsdc(last.amount)} USDC` : ""),
      );
    } else if (outcome.kind === "would-draw") {
      log("dry run: a draw is due and would be sent");
    } else {
      log(`waiting: ${outcome.reason}`);
    }
    return { outcome, failed: false };
  } catch (e) {
    const raw = e instanceof Error ? e.message : String(e);
    // Contract errors 3-6, 11 and 14 mean "not now" (paused, not ready, no prize, no depositors, reveal pending).
    // Error 10 means our secret no longer matches: drop it so the next check commits a fresh one.
    const code = raw.match(/Error\(Contract, #(\d+)\)/);
    if (code && Number(code[1]) === 10) {
      try { writeFileSync(secretFile, "{}", { mode: 0o600 }); } catch { /* nothing stored */ }
    }
    if (code && [3, 4, 5, 6, 10, 11, 14].includes(Number(code[1]))) {
      log(`waiting: ${friendlyError(e)}`);
      return { outcome: { kind: "wait", reason: friendlyError(e) }, failed: false };
    }
    log(`ERROR: ${friendlyError(e)}`);
    return { outcome: null, failed: true };
  }
}

log(
  `keeper start: contract ${LOTTERY_CONTRACT_ID} on ${NETWORK.name}` +
    (keypair ? `, keeper ${keypair.publicKey()}` : "") +
    (dryRun ? ", dry run" : "") +
    (settleOnly ? ", settle-only (backup)" : "") +
    (watch ? `, polling up to every ${pollSeconds}s` : ""),
);

if (!watch) {
  const { failed } = await tick();
  process.exit(failed ? 1 : 0);
}

let stopping = false;
for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    stopping = true;
    log(`${sig} received, stopping`);
    process.exit(0);
  });
}
let failures = 0;
while (!stopping) {
  const { outcome, failed } = await tick();
  if (failed) {
    failures += 1;
    if (failures === 3) await notify(`3 failed checks in a row on ${LOTTERY_CONTRACT_ID}. See the service log.`);
  } else {
    if (failures >= 3) await notify("recovered: checks are succeeding again.");
    failures = 0;
  }
  // Sleep until the draw is due if we know when, otherwise the poll interval. Cap at the poll
  // interval so a paused or changed interval is noticed.
  const wait = outcome?.kind === "wait" && outcome.retryInSeconds ? Math.min(outcome.retryInSeconds, pollSeconds) : pollSeconds;
  await new Promise((r) => setTimeout(r, Math.max(1, wait) * 1000));
}
