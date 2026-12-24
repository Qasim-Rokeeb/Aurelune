// Single source of truth for network and contract settings.
// Every value can be overridden with a NEXT_PUBLIC_* env var (see .env.example).
import { Networks } from "@stellar/stellar-sdk";

export const APP_NAME = "Aurelune";
export const APP_TAGLINE = "Save USDC. Win the interest.";

export const NETWORK = {
  name: "testnet",
  passphrase: Networks.TESTNET,
  rpcUrl: process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org",
  explorer: "https://stellar.expert/explorer/testnet",
  blendFaucetUrl: "https://testnet.blend.capital/",
} as const;

export const LOTTERY_CONTRACT_ID =
  process.env.NEXT_PUBLIC_LOTTERY_CONTRACT_ID ??
  "CDPBOCUJ7YSE6Q7UVRWIQOK5YMYD7UUALKNXI4RER7K5EGBKUA4WCZDM";

export const USDC_CONTRACT_ID =
  process.env.NEXT_PUBLIC_USDC_CONTRACT_ID ??
  "CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU";

export const BLEND_POOL_ID =
  process.env.NEXT_PUBLIC_BLEND_POOL_ID ??
  "CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF";

/** USDC on Stellar uses 7 decimals (1 USDC = 10_000_000 stroops). */
export const USDC_DECIMALS = 7;

/** Smallest deposit, and smallest balance a partial withdrawal may leave (1 USDC). Mirrors MIN_DEPOSIT in the contract. */
export const MIN_DEPOSIT = BigInt(10_000_000);

/** How often the dashboard re-reads contract state, in ms. */
export const POLL_INTERVAL_MS = 10_000;

/** How many past draws to show. */
export const RECENT_WINNERS = 5;
