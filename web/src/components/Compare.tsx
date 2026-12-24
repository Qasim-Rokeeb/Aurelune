import { Check, Minus, X } from "lucide-react";
import { SectionHead } from "./SectionHead";

const ROWS = [
  { label: "You can lose your deposit to the draw", lottery: "Yes, the ticket is gone", bank: "No", us: "No" },
  { label: "Chance of a big win", lottery: "Tiny", bank: "None", us: "One winner per round" },
  { label: "Your money earns interest", lottery: "No", bank: "Yes, a little", us: "Yes, pooled into the prize" },
  { label: "Withdraw any time", lottery: "Not applicable", bank: "Usually", us: "Always, even when paused" },
] as const;

export function Compare() {
  return (
    <section aria-labelledby="compare" id="compare">
      <SectionHead
        id="compare"
        label="Why Aurelune"
        title="A lottery where nobody pays"
        intro="Prize-linked savings is an old idea. Putting it on a public chain makes the rules checkable by anyone."
      />
      <div className="mt-10 overflow-x-auto rounded-3xl border border-line bg-panel/70 shadow-glass">
        <table className="w-full min-w-[40rem] text-left text-[0.9375rem]">
          <thead className="border-b border-line">
            <tr>
              <th scope="col" className="label px-6 py-4 font-normal"><span className="sr-only">Feature</span></th>
              <th scope="col" className="label px-6 py-4 font-normal">Lottery ticket</th>
              <th scope="col" className="label px-6 py-4 font-normal">Savings account</th>
              <th scope="col" className="px-6 py-4 font-display text-xl text-gold">Aurelune</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="px-6 py-4 font-normal">{r.label}</th>
                <td className="px-6 py-4 text-muted"><Cell text={r.lottery} bad={r.lottery !== "Not applicable"} /></td>
                <td className="px-6 py-4 text-muted"><Cell text={r.bank} good={r.bank === "No"} bad={r.bank === "None"} /></td>
                <td className="px-6 py-4"><Cell text={r.us} good /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Cell({ text, good, bad }: { text: string; good?: boolean; bad?: boolean }) {
  const Icon = good ? Check : bad ? X : Minus;
  return (
    <span className="inline-flex items-center gap-2">
      <Icon className={good ? "size-4 text-mint" : bad ? "size-4 text-danger/80" : "size-4 text-muted"} aria-hidden />
      {text}
    </span>
  );
}
