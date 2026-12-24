// Read-only JSON view of the lottery, for agents, scripts and monitoring (no wallet needed).
//   GET /api/lottery                 -> global state
//   GET /api/lottery?user=G...       -> global state plus that account's position
// All amounts are strings in USDC stroops (7 decimals) because JSON has no bigint.
import { LOTTERY_CONTRACT_ID, NETWORK, USDC_CONTRACT_ID, USDC_DECIMALS } from "@/lib/config";
import { friendlyError } from "@/lib/errors";
import { clientId, memo, rateLimit } from "@/lib/api-guard";
import { getLotteryState } from "@/lib/lottery";

export async function GET(request: Request) {
  const wait = rateLimit(clientId(request));
  if (wait > 0) {
    return Response.json(
      { error: "Too many requests. Slow down and retry shortly." },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  }
  const user = new URL(request.url).searchParams.get("user") ?? undefined;
  if (user && !/^G[A-Z2-7]{55}$/.test(user)) {
    return Response.json({ error: "`user` must be a Stellar G... account address." }, { status: 400 });
  }
  try {
    // Shared for 5 s so many callers cost one set of RPC reads.
    const s = await memo(`state:${user ?? ""}`, 5_000, () => getLotteryState(user));
    return Response.json(
      {
        network: NETWORK.name,
        contractId: LOTTERY_CONTRACT_ID,
        usdcContractId: USDC_CONTRACT_ID,
        usdcDecimals: USDC_DECIMALS,
        totalPrincipal: s.totalPrincipal.toString(),
        prizePot: s.prizePot.toString(),
        nextDrawTime: s.nextDrawTime,
        round: s.round,
        paused: s.paused,
        depositorCount: s.depositorCount,
        depositCap: s.depositCap === null ? null : s.depositCap.toString(),
        drawCommitted: s.drawCommitted,
        fallbackGraceSeconds: s.fallbackGrace,
        poolUtilizationBps: s.poolUtilizationBps,
        recentWinners: s.recentWinners.map((w) => ({ ...w, amount: w.amount.toString() })),
        user: s.user && {
          address: s.user.address,
          deposited: s.user.deposited.toString(),
          walletUsdc: s.user.walletUsdc.toString(),
          chanceBps: s.user.chanceBps,
        },
        fetchedAt: s.fetchedAt,
      },
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=5, stale-while-revalidate=10" } },
    );
  } catch (e) {
    return Response.json({ error: friendlyError(e) }, { status: 502 });
  }
}
