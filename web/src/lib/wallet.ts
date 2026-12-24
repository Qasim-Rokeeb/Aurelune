// Varial wallet wrapper. Browser only. Varial methods return `{ error }` instead of
// throwing for wallet-side failures, so every call here checks it.
import {
  getAddress,
  getNetworkDetails,
  isAllowed,
  isConnected,
  requestAccess,
  signTransaction,
} from "@stellar/varial-sdk";
import { NETWORK } from "./config";

export class WalletError extends Error {}

/** True when the Varial extension is installed and reachable. */
export async function hasVarial(): Promise<boolean> {
  const r = await isConnected();
  return !r.error && r.isConnected;
}

/** Address of an already-authorized wallet, or null. Never opens a popup. */
export async function getAuthorizedAddress(): Promise<string | null> {
  if (!(await hasVarial())) return null;
  const allowed = await isAllowed();
  if (allowed.error || !allowed.isAllowed) return null;
  const a = await getAddress();
  return a.error || !a.address ? null : a.address;
}

/** Opens Varial's connect prompt. Call from a user gesture. */
export async function connectWallet(): Promise<string> {
  if (!(await hasVarial())) {
    throw new WalletError("Varial wallet not found. Install the Varial extension (varialwallet.com), then reload.");
  }
  const access = await requestAccess();
  if (access.error) throw new WalletError(access.error.message ?? "Wallet access was denied.");
  await assertTestnet();
  return access.address;
}

/** Throws if the wallet is on a different network than the app. */
export async function assertTestnet(): Promise<void> {
  const details = await getNetworkDetails();
  if (!details.error && details.networkPassphrase !== NETWORK.passphrase) {
    const current = details.network === "PUBLIC" ? "mainnet" : details.network.toLowerCase();
    throw new WalletError(`Switch Varial to ${NETWORK.name} (it's on ${current}).`);
  }
}

export async function signWithWallet(xdrToSign: string, address: string): Promise<string> {
  await assertTestnet();
  const r = await signTransaction(xdrToSign, {
    networkPassphrase: NETWORK.passphrase,
    address,
  });
  if (r.error) throw new WalletError(r.error.message ?? "Signing was cancelled.");
  return r.signedTxXdr;
}
