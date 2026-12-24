# Aurelune web app

Next.js 16 (App Router, Tailwind 4) frontend and read-only API for the Aurelune lottery.
Commands, invariants and the verification checklist are in [../AGENTS.md](../AGENTS.md). Next.js-specific
rules for agents are in [AGENTS.md](AGENTS.md).

```bash
npm run dev -- -p 3100
npm run lint && npx tsc --noEmit && npm run build
```
