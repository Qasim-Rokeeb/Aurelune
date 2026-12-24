/** Shared section heading: tracked label, serif title, optional intro. */
export function SectionHead({ id, label, title, intro }: { id: string; label: string; title: string; intro?: string }) {
  return (
    <header className="max-w-2xl">
      <p className="label mb-3">{label}</p>
      <h2 id={id} className="text-[clamp(2rem,4vw,3rem)] leading-[1.05] tracking-[-0.02em]">{title}</h2>
      {intro && <p className="mt-4 text-muted">{intro}</p>}
    </header>
  );
}
