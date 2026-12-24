"use client";
import { useCallback, useEffect, useState } from "react";
import { POLL_INTERVAL_MS } from "@/lib/config";
import { friendlyError } from "@/lib/errors";
import { getLotteryState, type LotteryState } from "@/lib/lottery";

/** Polls the contract. Pass the connected address to include that user's position. */
export function useLottery(address: string | null) {
  const [state, setState] = useState<LotteryState | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Bumping this re-runs the effect, which fetches immediately (used after a deposit/withdraw).
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const next = await getLotteryState(address ?? undefined);
        if (cancelled) return;
        setState(next);
        setError(null);
      } catch (e) {
        if (!cancelled) setError(friendlyError(e));
      }
    };
    void load();
    const id = setInterval(() => void load(), POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [address, tick]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  return { state, error, refresh };
}
