// The narration, one entry per scene, in pitch order: hook, problem, solution, how it works (3 steps), opportunity, call to action.
// Edit the words here, then run `npm run voice` to regenerate the audio and the timings.
// Brand copy is taken from the app (web/src/lib/config.ts and the hero).
export interface Line {
  id: string;
  /** Spoken (and captioned) text. */
  text: string;
  /** Chapter label shown top-right (empty for the closing card). */
  tag: string;
}

export const LINES: Line[] = [
  { id: "hook", tag: "HOOK", text: "What if a lottery didn't cost you anything?" },
  {
    id: "problem",
    tag: "PROBLEM",
    text: "Lotteries take your money, and most people lose. Savings accounts are safe, but the interest is small, and nobody gets excited.",
  },
  {
    id: "solution",
    tag: "SOLUTION",
    text: "Aurelune gives you both. You deposit USDC, it earns interest on Blend, and that interest is the prize.",
  },
  {
    id: "deposit",
    tag: "HOW IT WORKS · 1 OF 3",
    text: "Deposit any amount from one dollar. Your wallet signs, and your money starts earning.",
  },
  {
    id: "draw",
    tag: "HOW IT WORKS · 2 OF 3",
    text: "Every round, all the interest goes to one saver, picked by how much, and how long, they've been in.",
  },
  {
    id: "withdraw",
    tag: "HOW IT WORKS · 3 OF 3",
    text: "And your deposit is never spent on prizes. Take it back whenever you like.",
  },
  {
    id: "opportunity",
    tag: "OPPORTUNITY",
    text: "Prize-linked savings is an old idea. Aurelune brings it to Stellar, open and on-chain. It's a testnet demo today, and honest that it depends on the Blend pool.",
  },
  { id: "cta", tag: "", text: "Aurelune. Save USDC. Win the interest." },
];
