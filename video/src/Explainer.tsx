import React from "react";
import { Audio, Sequence, staticFile } from "remotion";
import { scenes, LEAD } from "./timeline";
import { Cta, Deposit, Draw, Hook, Opportunity, Problem, Solution, Withdraw } from "./scenes";

const MAP: Record<string, React.FC<{ s: (typeof scenes)[number] }>> = {
  hook: Hook,
  problem: Problem,
  solution: Solution,
  deposit: Deposit,
  draw: Draw,
  withdraw: Withdraw,
  opportunity: Opportunity,
  cta: Cta,
};

export const Explainer: React.FC = () => (
  <>
    {scenes.map((s) => {
      const Scene = MAP[s.id];
      return (
        <Sequence key={s.id} from={s.start} durationInFrames={s.dur}>
          <Scene s={s} />
          <Sequence from={LEAD}>
            <Audio src={staticFile(`vo/${s.id}.wav`)} />
          </Sequence>
        </Sequence>
      );
    })}
  </>
);
