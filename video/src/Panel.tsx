import React from "react";
import { C, display, mono, ui } from "./design";

/** The dark deposit "slab" from the app (.theme-slab), at video scale. 760 x 620. */
export const SLAB = { left: 300, top: 190, width: 760, height: 620 };

export const Slab: React.FC<{
  tab: "Deposit" | "Withdraw";
  amount: string;
  caret?: boolean;
  button: string;
  buttonHot?: boolean;
  maxHot?: boolean;
  status?: string;
  wallet: string;
}> = ({ tab, amount, caret, button, buttonHot, maxHot, status, wallet }) => (
  <div
    style={{
      position: "absolute",
      ...SLAB,
      background: C.slab,
      color: C.platinum,
      borderRadius: 28,
      boxShadow: "0 40px 90px rgba(0,0,0,0.35)",
      fontFamily: ui,
    }}
  >
    <div style={{ position: "absolute", left: 44, top: 44, width: 672, height: 64, display: "flex", background: C.slab2, borderRadius: 16, padding: 6, gap: 6 }}>
      {(["Deposit", "Withdraw"] as const).map((t) => (
        <div
          key={t}
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 12,
            fontSize: 30,
            fontWeight: 700,
            background: t === tab ? C.platinum : "transparent",
            color: t === tab ? C.slab : C.slabMuted,
          }}
        >
          {t}
        </div>
      ))}
    </div>
    <div style={{ position: "absolute", left: 44, top: 138, fontSize: 24, fontWeight: 700, letterSpacing: "0.14em", color: C.slabMuted }}>AMOUNT</div>
    <div
      style={{
        position: "absolute",
        left: 44,
        top: 176,
        width: 672,
        height: 96,
        borderRadius: 18,
        background: C.slab2,
        border: `2px solid ${amount || caret ? C.slabMint : C.slabLine}`,
        display: "flex",
        alignItems: "center",
        padding: "0 28px",
        justifyContent: "space-between",
      }}
    >
      <div style={{ fontFamily: mono, fontSize: 48, fontWeight: 700 }}>
        {amount}
        {caret && <span style={{ color: C.slabMint }}>|</span>}
        {!amount && !caret && <span style={{ color: C.slabMuted }}>0.00</span>}
      </div>
      <div
        style={{
          fontSize: 26,
          fontWeight: 900,
          padding: "8px 22px",
          borderRadius: 10,
          background: maxHot ? C.slabMint : "transparent",
          color: maxHot ? C.slab : C.slabMint,
          border: `2px solid ${C.slabMint}`,
        }}
      >
        MAX
      </div>
    </div>
    <div style={{ position: "absolute", left: 44, top: 292, fontSize: 28, color: C.slabMuted }}>{wallet}</div>
    <div
      style={{
        position: "absolute",
        left: 44,
        top: 356,
        width: 672,
        height: 100,
        borderRadius: 18,
        background: buttonHot ? C.slabMint : C.platinum,
        color: C.slab,
        fontSize: 40,
        fontWeight: 900,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {button}
    </div>
    {status && (
      <div style={{ position: "absolute", left: 44, top: 490, width: 672, fontSize: 34, fontWeight: 700, color: C.slabMint }}>{status}</div>
    )}
  </div>
);

/** A rebuilt, generic wallet confirmation popup (the real wallet is not recorded). 520 x 640. */
export const WALLET = { left: 1180, top: 170, width: 520, height: 640 };

export const WalletPopup: React.FC<{ op: string; amount: string; confirmHot?: boolean }> = ({ op, amount, confirmHot }) => {
  const row = (k: string, v: string, m?: boolean) => (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, padding: "16px 0", borderBottom: `1px solid ${C.line}` }}>
      <span style={{ color: C.muted }}>{k}</span>
      <span style={{ fontWeight: 700, fontFamily: m ? mono : ui }}>{v}</span>
    </div>
  );
  return (
    <div
      style={{
        position: "absolute",
        ...WALLET,
        background: C.platinum,
        color: C.ink,
        borderRadius: 28,
        boxShadow: "0 40px 90px rgba(0,0,0,0.4)",
        padding: 40,
        fontFamily: ui,
      }}
    >
      <div style={{ fontSize: 40, fontWeight: 900, letterSpacing: "-0.01em" }}>Confirm transaction</div>
      <div style={{ fontFamily: mono, fontSize: 22, color: C.muted, marginTop: 6 }}>aurelune-tau.vercel.app</div>
      <div style={{ marginTop: 28 }}>
        {row("Network", "Test SDF Network")}
        {row("Function", op, true)}
        {row("Amount", amount)}
        {row("Fee", "~0.01 XLM")}
      </div>
      <div style={{ position: "absolute", left: 40, right: 40, bottom: 40, display: "flex", gap: 20 }}>
        <div style={{ flex: 1, height: 76, borderRadius: 16, border: `2px solid ${C.ink}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30, fontWeight: 700 }}>
          Reject
        </div>
        <div
          style={{
            flex: 1,
            height: 76,
            borderRadius: 16,
            background: confirmHot ? C.mint : C.ink,
            color: C.platinum,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 30,
            fontWeight: 900,
          }}
        >
          Confirm
        </div>
      </div>
    </div>
  );
};

export const PositionCard: React.FC<{ saved: string; chance: string }> = ({ saved, chance }) => (
  <div
    style={{
      position: "absolute",
      ...WALLET,
      height: 400,
      background: C.panel,
      border: `2px solid ${C.line}`,
      borderRadius: 28,
      padding: 44,
      fontFamily: ui,
      color: C.ink,
    }}
  >
    <div style={{ fontSize: 28, fontWeight: 700, color: C.muted }}>You&apos;ve saved (USDC)</div>
    <div style={{ fontFamily: display, fontSize: 96, lineHeight: 1.1, marginTop: 8, whiteSpace: "nowrap" }}>{saved}</div>
    <div style={{ fontSize: 28, fontWeight: 700, color: C.muted, marginTop: 30 }}>Chance each round</div>
    <div style={{ fontSize: 38, fontWeight: 900, marginTop: 6 }}>{chance}</div>
  </div>
);
