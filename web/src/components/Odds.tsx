import { OddsCalculator } from "./OddsCalculator";
import { SectionHead } from "./SectionHead";

export function Odds() {
  return (
    <section aria-labelledby="odds" id="odds">
      <SectionHead
        id="odds"
        label="The odds"
        title="Your share is your chance"
        intro="Each round the contract picks one depositor at random, weighted by how much they have saved. Try it with your own numbers."
      />
      <div className="mt-10"><OddsCalculator /></div>
    </section>
  );
}
