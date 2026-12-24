import { ExternalLink } from "lucide-react";
import { APP_NAME, BLEND_POOL_ID, LOTTERY_CONTRACT_ID, NETWORK } from "@/lib/config";
import { shortAddress } from "@/lib/format";

export function Footer() {
  const links = [
    { label: "Lottery contract", id: LOTTERY_CONTRACT_ID },
    { label: "Blend pool", id: BLEND_POOL_ID },
  ];
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-5 py-10 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-[72px]">
        <p>
          {APP_NAME}: a no-loss savings lottery on Stellar. Built on{" "}
          <a href="https://blend.capital" target="_blank" rel="noreferrer" className="link-rule text-ink">Blend</a>.
        </p>
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {links.map((l) => (
            <li key={l.id}>
              <a
                href={`${NETWORK.explorer}/contract/${l.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-ink"
              >
                {l.label} <span className="font-mono">{shortAddress(l.id)}</span>
                <ExternalLink className="size-3" aria-hidden />
              </a>
            </li>
          ))}
          <li>
            <a href="/api/lottery" className="inline-flex items-center gap-1.5 font-mono hover:text-ink">/api/lottery</a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
