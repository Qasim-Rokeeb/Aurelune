import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { C, FPS, SAFE_X, clamp, display, easeOut, mono, tween, ui } from "./design";
import { Callout, Captions, ChapterTag, Cursor, Fade, Logo, Page, Pill } from "./ui";
import { PositionCard, Slab, WalletPopup } from "./Panel";
import { LEAD, type SceneTiming } from "./timeline";

const Shell: React.FC<{ s: SceneTiming; children: React.ReactNode; dim?: number }> = ({ s, children, dim }) => (
  <Fade dur={s.dur}>
    <Page dim={dim}>{children}</Page>
    <ChapterTag text={s.tag} />
    <Captions s={s} />
  </Fade>
);

/** Scales everything inside (the slab, cursor and popup move together) between keyframes. */
const Zoom: React.FC<{ keys: [number, number][]; children: React.ReactNode }> = ({ keys, children }) => {
  const f = useCurrentFrame();
  const sc = interpolate(f, keys.map((k) => k[0]), keys.map((k) => k[1]), { ...clamp, easing: easeOut });
  return <div style={{ position: "absolute", inset: 0, transform: `scale(${sc})`, transformOrigin: "50% 50%" }}>{children}</div>;
};

/** Frame (within the scene) at which a phrase of the narration starts, estimated from its position in the text. */
const at = (s: SceneTiming, phrase: string): number => {
  const i = s.text.indexOf(phrase);
  if (i < 0) throw new Error(`phrase not in narration: ${phrase}`);
  return LEAD + Math.round((i / s.text.length) * s.vo);
};

const fadeIn = (f: number, at: number, len = 10) => interpolate(f, [at, at + len], [0, 1], { ...clamp, easing: easeOut });

/* ---------------------------------------------------------------- hook */
export const Hook: React.FC<{ s: SceneTiming }> = ({ s }) => {
  const f = useCurrentFrame();
  const line = (text: string, at: number) => {
    const y = tween(f, at, at + 18, 120, 0);
    return (
      <div style={{ overflow: "hidden", height: 200 }}>
        <div style={{ transform: `translateY(${y}%)`, fontFamily: display, fontSize: 150, lineHeight: 1.25 }}>{text}</div>
      </div>
    );
  };
  return (
    <Shell s={s}>
      <div style={{ position: "absolute", left: SAFE_X, top: 80, opacity: fadeIn(f, 0) }}>
        <Logo width={360} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 230, display: "flex", justifyContent: "center", opacity: fadeIn(f, 4) }}>
        <Pill>Your deposit is never spent on prizes</Pill>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 320, textAlign: "center" }}>
        {line("A lottery with", 10)}
        {line("no ticket to lose.", 18)}
      </div>
    </Shell>
  );
};

/* -------------------------------------------------------------- problem */
export const Problem: React.FC<{ s: SceneTiming }> = ({ s }) => {
  const f = useCurrentFrame();
  const t1 = at(s, "Lotteries");
  const t2 = at(s, "Savings accounts");
  const card = (x: number, at0: number, dark: boolean, label: string, big: string, bigColor: string, sub: string) => {
    const o = fadeIn(f, at0, 12);
    return (
      <div
        style={{
          position: "absolute",
          left: x,
          top: 200,
          width: 780,
          height: 520,
          borderRadius: 28,
          padding: 52,
          background: dark ? C.slab : C.panel,
          color: dark ? C.platinum : C.ink,
          border: `2px solid ${C.line}`,
          opacity: o,
          transform: `translateY(${(1 - o) * 34}px)`,
          boxShadow: dark ? "0 40px 90px rgba(0,0,0,0.35)" : undefined,
        }}
      >
        <div style={{ fontSize: 28, letterSpacing: "0.14em", fontWeight: 700, color: dark ? C.slabMuted : C.muted }}>{label}</div>
        <div style={{ fontFamily: display, fontSize: 170, lineHeight: 1.2, marginTop: 40, color: bigColor }}>{big}</div>
        <div style={{ fontSize: 42, fontWeight: 700, marginTop: 20, color: dark ? C.slabMuted : C.muted, lineHeight: 1.25 }}>{sub}</div>
      </div>
    );
  };
  return (
    <Shell s={s}>
      {card(SAFE_X, t1, true, "A LOTTERY TICKET", "−10.00", "#ff8a80", "You pay up front. Most tickets win nothing.")}
      {card(1020, t2, false, "A SAVINGS ACCOUNT", "Safe", C.mint, "But the interest is small, and nobody gets excited.")}
    </Shell>
  );
};

/* ------------------------------------------------------------- solution */
export const Solution: React.FC<{ s: SceneTiming }> = ({ s }) => {
  const f = useCurrentFrame();
  const value = interpolate(f, [0, 130], [0.000112, 0.0001167], { ...clamp, easing: easeOut });
  const reveals = [at(s, "You deposit"), at(s, "it earns"), at(s, "and that interest")];
  const nodes = [
    { title: "Your deposits", sub: "USDC, always withdrawable" },
    { title: "Blend lending pool", sub: "earns interest" },
    { title: "The interest", sub: "is the prize" },
  ];
  return (
    <Shell s={s}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 90, display: "flex", justifyContent: "center", opacity: fadeIn(f, 2) }}>
        <Pill dark>
          <span style={{ width: 16, height: 16, borderRadius: 99, background: C.slabMint, opacity: 0.55 + 0.45 * Math.sin(f / 5) }} />
          LIVE DRAW
        </Pill>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 170, textAlign: "center", opacity: fadeIn(f, 6) }}>
        <div style={{ fontFamily: display, fontSize: 210, lineHeight: 1.1 }}>{value.toFixed(7)}</div>
        <div style={{ fontSize: 36, fontWeight: 700, color: C.muted }}>USDC prize pot, paid to one saver each round</div>
      </div>
      {nodes.map((n, i) => {
        const o = fadeIn(f, reveals[i], 12);
        const x = SAFE_X + i * 600;
        return (
          <React.Fragment key={n.title}>
            <div
              style={{
                position: "absolute",
                left: x,
                top: 560,
                width: 480,
                height: 200,
                borderRadius: 24,
                background: i === 2 ? C.ink : C.panel,
                color: i === 2 ? C.platinum : C.ink,
                border: `2px solid ${C.line}`,
                padding: "34px 36px",
                opacity: o,
                transform: `translateY(${(1 - o) * 30}px)`,
              }}
            >
              <div style={{ fontSize: 42, fontWeight: 900 }}>{n.title}</div>
              <div style={{ fontSize: 32, marginTop: 10, color: i === 2 ? C.slabMint : C.muted, fontWeight: 700 }}>{n.sub}</div>
            </div>
            {i < 2 && (
              <div style={{ position: "absolute", left: x + 490, top: 630, width: 100, fontSize: 70, fontWeight: 900, textAlign: "center", opacity: fadeIn(f, reveals[i + 1] - 4, 8) }}>
                →
              </div>
            )}
          </React.Fragment>
        );
      })}
    </Shell>
  );
};

/* ------------------------------------------------------ deposit / withdraw */
const startCursor = { x: 1500, y: 230 };

export const Deposit: React.FC<{ s: SceneTiming }> = ({ s }) => {
  const f = useCurrentFrame();
  const typed = f >= 46 ? "10" : f >= 40 ? "1" : "";
  const popup = f >= 70 && f < 112;
  const done = f >= 118;
  return (
    <Shell s={s}>
      <Zoom keys={[[0, 1], [26, 1], [44, 1.07], [66, 1.07], [84, 1]]}>
        <Slab
          tab="Deposit"
          amount={typed}
          caret={f >= 34 && f < 64 && Math.floor(f / 8) % 2 === 0}
          button="Deposit"
          buttonHot={f >= 64}
          wallet="In wallet: 1,000.00 USDC"
          status={done ? "Deposited 10.00 USDC." : undefined}
        />
        {popup && (
          <div style={{ opacity: fadeIn(f, 70, 8) * interpolate(f, [106, 112], [1, 0], clamp) }}>
            <WalletPopup op="deposit" amount="10.00 USDC" confirmHot={f >= 108} />
          </div>
        )}
        {done && (
          <div style={{ opacity: fadeIn(f, 118, 12) }}>
            <PositionCard saved="10.00" chance="grows with time held" />
          </div>
        )}
        <Cursor
          clicks={[34, 64, 108]}
          pts={[
            { f: 8, ...startCursor },
            { f: 30, x: 640, y: 420 },
            { f: 56, x: 640, y: 420 },
            { f: 62, x: 690, y: 600 },
            { f: 76, x: 690, y: 600 },
            { f: 104, x: 1555, y: 735 },
            { f: 130, x: 1555, y: 735 },
            { f: 150, x: 1560, y: 640 },
          ]}
        />
      </Zoom>
      <Callout text="From 1 USDC" at={28} until={66} x={300} y={98} />
      <Callout text="Your wallet signs" at={74} until={112} x={1180} y={98} />
    </Shell>
  );
};

export const Withdraw: React.FC<{ s: SceneTiming }> = ({ s }) => {
  const f = useCurrentFrame();
  const popup = f >= 62 && f < 100;
  const done = f >= 104;
  return (
    <Shell s={s}>
      <Zoom keys={[[0, 1], [20, 1], [34, 1.06], [56, 1.06], [72, 1]]}>
        <Slab
          tab="Withdraw"
          amount={f >= 30 ? "10.00" : ""}
          maxHot={f >= 30 && f < 40}
          button="Withdraw"
          buttonHot={f >= 56}
          wallet="Deposited: 10.00 USDC"
          status={done ? "Withdrew 10.00 USDC." : undefined}
        />
        {popup && (
          <div style={{ opacity: fadeIn(f, 62, 8) * interpolate(f, [94, 100], [1, 0], clamp) }}>
            <WalletPopup op="withdraw" amount="10.00 USDC" confirmHot={f >= 96} />
          </div>
        )}
        <Cursor
          clicks={[30, 56, 96]}
          pts={[
            { f: 6, ...startCursor },
            { f: 26, x: 956, y: 420 },
            { f: 44, x: 956, y: 420 },
            { f: 54, x: 690, y: 600 },
            { f: 66, x: 690, y: 600 },
            { f: 92, x: 1555, y: 735 },
            { f: 120, x: 1555, y: 735 },
            { f: 140, x: 1560, y: 640 },
          ]}
        />
      </Zoom>
      <Callout text="Never spent on prizes" at={106} until={s.dur - 4} x={1180} y={300} />
    </Shell>
  );
};

/* ---------------------------------------------------------------- draw */
export const Draw: React.FC<{ s: SceneTiming }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const left = Math.max(0, 3 - Math.floor(Math.max(0, f - 8) / 20));
  const winnerAt = Math.max(70, at(s, "all the interest"));
  const winner = f >= winnerAt;
  const pop = spring({ frame: f - winnerAt, fps, config: { damping: 14, stiffness: 120 } });
  const odds = fadeIn(f, at(s, "picked by"), 14);
  return (
    <Shell s={s}>
      <div
        style={{
          position: "absolute",
          left: SAFE_X,
          top: 150,
          width: 820,
          height: 600,
          borderRadius: 28,
          background: C.slab,
          color: C.platinum,
          padding: 52,
          boxShadow: "0 40px 90px rgba(0,0,0,0.35)",
        }}
      >
        <div style={{ fontSize: 28, letterSpacing: "0.14em", fontWeight: 700, color: C.slabMuted }}>ROUND 123</div>
        {!winner ? (
          <>
            <div style={{ fontSize: 34, fontWeight: 700, marginTop: 70, color: C.slabMuted }}>Draw in</div>
            <div style={{ fontFamily: mono, fontSize: 190, fontWeight: 700, lineHeight: 1.1 }}>00:0{left}</div>
          </>
        ) : (
          <div style={{ opacity: pop, transform: `scale(${0.92 + 0.08 * pop})`, transformOrigin: "left top" }}>
            <div style={{ fontSize: 34, fontWeight: 700, marginTop: 56, color: C.slabMint }}>Winner</div>
            <div style={{ fontFamily: mono, fontSize: 70, fontWeight: 700, marginTop: 10 }}>GADZI…WZLA</div>
            <div style={{ fontSize: 34, fontWeight: 700, marginTop: 44, color: C.slabMuted }}>Won all the interest</div>
            <div style={{ fontFamily: display, fontSize: 100, lineHeight: 1.1, color: C.slabMint }}>0.0005835</div>
            <div style={{ fontSize: 32, fontWeight: 700, color: C.slabMuted }}>USDC</div>
          </div>
        )}
      </div>
      <div
        style={{
          position: "absolute",
          left: 1020,
          top: 150,
          width: 780,
          height: 600,
          borderRadius: 28,
          background: C.panel,
          border: `2px solid ${C.line}`,
          padding: 52,
          opacity: odds,
          transform: `translateX(${(1 - odds) * 40}px)`,
        }}
      >
        <div style={{ fontSize: 28, letterSpacing: "0.14em", fontWeight: 700, color: C.muted }}>YOUR ODDS</div>
        <div style={{ fontSize: 38, fontWeight: 700, marginTop: 40 }}>You deposit 100 USDC</div>
        <div style={{ fontSize: 38, fontWeight: 700, marginTop: 8 }}>Everyone else 900 USDC</div>
        <div style={{ fontFamily: display, fontSize: 150, lineHeight: 1.15, marginTop: 30 }}>10.0%</div>
        <div style={{ fontSize: 36, fontWeight: 900 }}>About 1 in 10</div>
        <div style={{ marginTop: 28 }}>
          <Pill dark size={30}>
            odds = deposit × time held
          </Pill>
        </div>
      </div>
    </Shell>
  );
};

/* ---------------------------------------------------------- opportunity */
export const Opportunity: React.FC<{ s: SceneTiming }> = ({ s }) => {
  const f = useCurrentFrame();
  const chips = [
    { t: "Built on Blend", at: at(s, "Aurelune brings") },
    { t: "Open Soroban contract", at: at(s, "open and on-chain") },
    { t: "Withdraw any time", at: at(s, "open and on-chain") + 14 },
  ];
  const testnetAt = at(s, "It's a testnet demo");
  const o = fadeIn(f, testnetAt, 14);
  return (
    <Shell s={s}>
      <div style={{ position: "absolute", left: SAFE_X, right: SAFE_X, top: 150, fontFamily: display, fontSize: 112, lineHeight: 1.15, opacity: fadeIn(f, 6, 14) }}>
        Prize-linked savings, on Stellar.
      </div>
      <div style={{ position: "absolute", left: SAFE_X, top: 430, display: "flex", gap: 20 }}>
        {chips.map((c) => (
          <div key={c.t} style={{ opacity: fadeIn(f, c.at, 10), transform: `translateY(${(1 - fadeIn(f, c.at, 10)) * 16}px)` }}>
            <Pill size={34}>{c.t}</Pill>
          </div>
        ))}
      </div>
      <div
        style={{
          position: "absolute",
          left: SAFE_X,
          top: 570,
          width: 1680,
          borderRadius: 28,
          background: C.platinum,
          padding: "34px 48px",
          display: "flex",
          alignItems: "center",
          gap: 36,
          opacity: o,
          transform: `translateY(${(1 - o) * 24}px)`,
          boxShadow: "0 30px 70px rgba(0,0,0,0.3)",
        }}
      >
        <div
          style={{
            fontSize: 34,
            fontWeight: 900,
            letterSpacing: "0.14em",
            padding: "10px 28px",
            borderRadius: 999,
            background: C.ink,
            color: C.platinum,
            transform: `scale(${1 + 0.04 * Math.sin(f / 6)})`,
          }}
        >
          TESTNET
        </div>
        <div style={{ fontSize: 40, fontWeight: 700 }}>“No-loss” depends on the Blend pool. This is a demo.</div>
      </div>
    </Shell>
  );
};

/* ----------------------------------------------------------------- cta */
export const Cta: React.FC<{ s: SceneTiming }> = ({ s }) => {
  const f = useCurrentFrame();
  return (
    <Shell s={s}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 100, display: "flex", justifyContent: "center", opacity: fadeIn(f, 0) }}>
        <Logo width={640} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 330, textAlign: "center", fontFamily: display, fontSize: 120, opacity: fadeIn(f, 10), lineHeight: 1.1 }}>
        Save USDC.
        <br />
        Win the interest.
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 660, display: "flex", flexDirection: "column", alignItems: "center", gap: 22, opacity: fadeIn(f, 30) }}>
        <div style={{ background: C.ink, color: C.platinum, fontSize: 44, fontWeight: 900, padding: "22px 56px", borderRadius: 18, fontFamily: ui }}>Start saving →</div>
        <div style={{ fontFamily: mono, fontSize: 34, fontWeight: 700 }}>aurelune-tau.vercel.app</div>
      </div>
    </Shell>
  );
};

export { FPS };
