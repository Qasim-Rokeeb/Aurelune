import { USDC_DECIMALS } from "./config";

const SCALE = BigInt(10) ** BigInt(USDC_DECIMALS);

/** 12_345_678n -> "1.2345678" (always 7 decimals unless `decimals` is given). */
export function formatUsdc(value: bigint, decimals: number = USDC_DECIMALS): string {
  const negative = value < BigInt(0);
  const abs = negative ? -value : value;
  const whole = abs / SCALE;
  const frac = (abs % SCALE).toString().padStart(USDC_DECIMALS, "0").slice(0, decimals);
  const wholeStr = whole.toLocaleString("en-US");
  return `${negative ? "-" : ""}${wholeStr}${decimals > 0 ? "." + frac : ""}`;
}

/** "12.5" -> 125_000_000n. Returns null for empty, malformed, zero or over-precise input. */
export function parseUsdc(input: string): bigint | null {
  const trimmed = input.trim();
  if (!/^\d*\.?\d*$/.test(trimmed) || trimmed === "" || trimmed === ".") return null;
  const [whole = "0", frac = ""] = trimmed.split(".");
  if (frac.length > USDC_DECIMALS) return null;
  const value = BigInt(whole || "0") * SCALE + BigInt(frac.padEnd(USDC_DECIMALS, "0") || "0");
  return value > BigInt(0) ? value : null;
}

export function shortAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 5)}…${address.slice(-4)}` : address;
}

/** Seconds -> "2d 4h", "3h 12m", "4m 05s", "12s". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m.toString().padStart(2, "0")}m`;
  if (m > 0) return `${m}m ${sec.toString().padStart(2, "0")}s`;
  return `${sec}s`;
}

/** Share of the pool as a percentage string, e.g. "12.34%". */
export function formatShare(part: bigint, total: bigint): string {
  if (total <= BigInt(0) || part <= BigInt(0)) return "0%";
  const bps = Number((part * BigInt(10000)) / total); // basis points
  return `${(bps / 100).toFixed(bps < 100 ? 2 : 1)}%`;
}
