"use client";
import { useCallback, useEffect, useState } from "react";
import { friendlyError } from "@/lib/errors";
import { connectWallet, getAuthorizedAddress, signWithWallet } from "@/lib/wallet";

export function useWallet() {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore a previously authorized wallet silently (no popup).
  useEffect(() => {
    let cancelled = false;
    getAuthorizedAddress()
      .then((a) => !cancelled && setAddress(a))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      setAddress(await connectWallet());
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => setAddress(null), []);

  const sign = useCallback(
    (xdrToSign: string) => {
      if (!address) throw new Error("Connect a wallet first.");
      return signWithWallet(xdrToSign, address);
    },
    [address],
  );

  return { address, connecting, error, connect, disconnect, sign };
}
