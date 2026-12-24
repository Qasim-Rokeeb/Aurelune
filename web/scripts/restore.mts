// Restores archived ledger entries so a contract call can run. Soroban archives persistent
// entries whose lifetime ran out; simulation then returns a `restorePreamble` and the call cannot
// succeed until a RestoreFootprint transaction brings the entries back.
import { BASE_FEE, Keypair, Operation, SorobanDataBuilder, TransactionBuilder, rpc } from "@stellar/stellar-sdk";

export interface RestoreArgs {
  server: rpc.Server;
  keypair: Keypair;
  networkPassphrase: string;
  /** Footprint to restore, with the fee the simulation asked for. */
  data: SorobanDataBuilder;
  minResourceFee: string;
}

/** Submits RestoreFootprint for `data` and waits for it. Returns the transaction hash. */
export async function restoreFootprint(a: RestoreArgs): Promise<string> {
  const account = await a.server.getAccount(a.keypair.publicKey());
  const fee = (BigInt(BASE_FEE) + (BigInt(a.minResourceFee) * BigInt(13)) / BigInt(10)).toString();
  const tx = new TransactionBuilder(account, { fee, networkPassphrase: a.networkPassphrase })
    .setSorobanData(a.data.build())
    .addOperation(Operation.restoreFootprint({}))
    .setTimeout(60)
    .build();
  tx.sign(a.keypair);
  const sent = await a.server.sendTransaction(tx);
  if (sent.status !== "PENDING") throw new Error(`Network rejected the restore (${sent.status}).`);
  const result = await a.server.pollTransaction(sent.hash, { attempts: 30 });
  if (result.status !== "SUCCESS") throw new Error(`Restore did not succeed (${result.status}): ${sent.hash}`);
  return sent.hash;
}
