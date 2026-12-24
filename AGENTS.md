# AGENTS.md

Guide for AI coding agents (and humans) working in this repo. Read this first.
`CLAUDE.md` imports this file. `web/AGENTS.md` adds Next.js-specific rules; read it before touching `web/`.

## What this is

**Aurelune**: a no-loss savings lottery on Stellar (testnet). Users deposit USDC into a Soroban contract.
The contract supplies all deposits to a Blend lending pool. The interest earned (position value minus total
principal) is the prize pot. Anyone can call `draw` once it is due (the keeper does it on a schedule); it withdraws only the pot and pays it to one depositor,
chosen with probability proportional to their balance times how long it has been held since the last draw. Principal is never used for prizes and can be withdrawn at any time.

Idea source: winners of other-chain hackathons (Lucky Savings on Kaia, WeLikeSports on Solana). See `PLAN.md` for research, decisions and status.

## Repo map

```
contracts/lottery/        Soroban contract (Rust, soroban-sdk 30)
  src/lib.rs              Contract: deposit, withdraw, draw, prize_pot, admin + views
  src/blend.rs            Minimal Blend pool interface. Struct layouts MUST match Blend exactly (see comment)
  src/test.rs             40 unit tests (incl. strict-auth tests without mock_all_auths) against a MockPool that mimics Blend bToken accounting
web/                      Next.js 16 app (App Router, Tailwind 4, TypeScript)
  src/lib/config.ts       ALL network/contract IDs and constants (env-overridable). Change IDs here, nowhere else
  src/lib/lottery.ts      Contract client: getLotteryState (reads via simulate) + submitLotteryAction (writes)
  src/lib/wallet.ts       Varial wallet wrapper (@stellar/varial-sdk, formerly freighter-api) (browser only)
  src/lib/format.ts       USDC <-> string helpers (7 decimals, bigint only)
  src/lib/errors.ts       Maps contract error codes and wallet/RPC errors to user-facing sentences
  src/hooks/              useWallet, useLottery (polling), useNow (1s clock)
  src/components/         Presentational sections; Dashboard.tsx is the client root
  src/app/api/lottery/    Read-only JSON API for agents/monitoring
  public/brand/           Logo files: logo-mark(.-light).svg, logo(.-light).svg (mark + wordmark; wordmark is outlined Abril Fatface, no font needed). src/app/icon.svg is the favicon. Mark = "gate": an A-shaped arch with a dot (the prize) under it
  public/llms.txt         Machine-readable summary of the app and its API
  scripts/e2e-testnet.mts Live testnet check of the web contract client (no wallet UI needed)
  scripts/keeper.mts      Commits a draw secret (0600 file), reveals it and calls `draw` when due (KEEPER_SK must be the keeper's key, `stellar keys secret lottery-keeper`, not the admin's). One-shot, --watch, --dry-run, --settle-only (backup); optional KEEPER_ALERT_WEBHOOK
ops/keeper/               systemd user units: the keeper (reads the lottery-keeper key from the Stellar CLI keystore) and a settle-only backup keeper (`keeper.mts --settle-only`, run on a second host, any funded key)
RANDOMNESS.md             Draw randomness and trust design (commit-reveal, fallback, keeper role, admin handover)
THREAT_MODEL.md           Assets, actors, what the admin can/cannot do, 15 findings (T1 to T15) with status and fix order (the project stays on testnet; see PLAN.md)
PLAN.md                   Research, design decisions, verified addresses, milestone log
```

## Deployed (Stellar testnet)

| Thing | Value |
|---|---|
| Lottery contract | `CDPBOCUJ7YSE6Q7UVRWIQOK5YMYD7UUALKNXI4RER7K5EGBKUA4WCZDM` (CLI alias `no-loss-lottery-v4`; retired and emptied: v3 `CDTVT7IT…BRDE`, v2 `CDIFI2PN…JN2`, v1 `CAVZBA73…B52X`) |
| Blend pool `TestnetV2` | `CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF` |
| USDC (Blend test token, 7 decimals) | `CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU` |
| RPC | `https://soroban-testnet.stellar.org` |

The live contract's admin is the 2-of-3 multisig account `msig-account` (`GBDGSAOR…MJYE`; runbook `ops/multisig-admin.md`; admin calls need two of `msig-key1/2/3`, so `lottery-admin` can no longer act as admin). Identities `lottery-admin`, `lottery-keeper`, `lottery-settler`, `msig-*` and test user `lottery-alice` live in the Stellar CLI keystore (`~/.config/stellar/identity/`). Testnet only; never reuse these keys anywhere real.

## Commands

```bash
# Contract (run from repo root). This machine has ~7 GB RAM: keep builds single-threaded.
export CARGO_BUILD_JOBS=1 CARGO_PROFILE_DEV_DEBUG=0 CARGO_PROFILE_TEST_DEBUG=0
cargo test                                   # 40 unit tests
stellar contract build                       # NOT `cargo build`; soroban-sdk requires stellar-cli >= 30
stellar contract invoke --id no-loss-lottery-v4 --source lottery-admin --network testnet --send=no -- prize_pot

# Web (run from web/)
npm run dev -- -p 3100                       # first compile is slow (~10 s)
npm run lint && npx tsc --noEmit             # must both pass
npm run build
curl localhost:3100/api/lottery              # JSON state, no wallet needed
SK=$(stellar keys secret lottery-alice) npx tsx scripts/e2e-testnet.mts   # real deposit+withdraw via the web client code
npx tsx scripts/keeper.mts --dry-run                                         # what would the keeper do now? (no key needed)
systemctl --user status aurelune-keeper                                       # the scheduled keeper; logs: journalctl --user -u aurelune-keeper -f
```

Get test funds: `stellar keys generate NAME --network testnet --fund` (XLM), then USDC from the Blend faucet:
`GET https://ewqw4hx7oa.execute-api.us-east-1.amazonaws.com/getAssets?userId=G...` returns an unsigned tx; sign and submit it.
It sometimes fails with `tx_bad_seq`; request a fresh one and retry.

## Invariants (do not break)

1. **Principal is sacred.** `draw` may only withdraw `prize_pot()`; `withdraw` is never blocked (also when paused).
2. All money amounts are `bigint` USDC stroops (1 USDC = 10_000_000). Never use floats for balances; only format at the edge (`format.ts`).
3. `contracts/lottery/src/blend.rs` structs mirror Blend's on-chain types. If a field is wrong, calls fail at decode time. Check `blend-capital/blend-contracts-v2` before editing.
4. The Blend pool is fixed in the constructor on purpose (an admin must not be able to redirect funds). Don't add `set_pool`.
5. Contract error codes (1 to 17) live in `Error` in `lib.rs` and are mirrored in `web/src/lib/errors.ts`. Change both together.
6. After changing the contract, redeploy and update the ID in `config.ts`, `.env.example`, this file and `PLAN.md`.
7. `deposit` pre-authorizes the nested `transfer` with `authorize_as_current_contract`. Unit tests use `mock_all_auths` and cannot catch auth mistakes; verify on testnet.

## Frontend conventions

- Next.js 16 with Cache Components on. Read `web/AGENTS.md` and `node_modules/next/dist/docs/` before changing routing/caching. Don't use `export const dynamic`.
- Wallet and chain reads are client-side. Anything using `Date.now()` or randomness during render must run in an effect (see `useNow`) to keep prerendering stable.
- Design tokens are CSS variables in `globals.css`, mapped to Tailwind colors (`bg-gold`, `text-muted`, `border-line`). Don't hard-code hex values in components.
- Fonts: Abril Fatface (display and the pot figure), Chivo (UI), JetBrains Mono (addresses). Palette: saffron field, onyx type, platinum ticker strip (the "scoreboard" look chosen from the Kombai variants; token names are still `gold*`, now onyx). The deposit panel is a dark "slab": `.theme-slab` re-declares the tokens so everything inside adapts. Text on an accent fill uses `text-on-accent`, never a hex.
- Every interactive or data element has a `data-testid` (e.g. `prize-pot`, `amount-input`, `submit-button`, `status`). Keep them when refactoring; tests and agents rely on them.
- Copy is plain English. The app must stay honest that "no-loss" depends on Blend (see `SafetyNote.tsx`).
- The app name/tagline are in `config.ts` (`APP_NAME`); the name is a working title.

## Known limits

- Randomness: `draw(secret)` mixes a keeper-committed secret with the host PRNG; `draw(None)` (host PRNG only) opens after a grace period. Narrower risk than before, still not for large prizes. Design and limits are in `RANDOMNESS.md`.
- `draw` is callable by anyone (it only ever pays `prize_pot()`); `commit_draw` is keeper-only; `set_deposit_cap`, `set_fallback_grace`, `set_draw_interval`, `set_paused`, `set_keeper`, `propose_admin` are admin-only.
- Odds are time-weighted: balance x seconds held since the last draw (`win_chance_bps(user)` shows it). Minimum deposit 1 USDC; a partial withdraw must leave at least 1 USDC. Draw interval 60 s to 30 days, fallback grace 60 s to 1 day. `commit_draw` is keeper-only (`keeper()`, admin `set_keeper`); the admin cannot commit.
- Max 300 depositors (`MAX_DEPOSITORS`). Measured (PLAN.md, Phase 3): `draw` costs about 24M instructions plus a fixed ~5M at 300 depositors (limit 400M) and about 325 footprint entries (limit 400). `draw` extends every balance's lifetime, so active depositors cannot be archived; if draws stop for 60+ days, entries can still be archived and the keeper restores them before drawing.
- Testnet yield on small deposits is tiny (fractions of a cent per hour). The UI says so.
- Wallet: Varial (the renamed Freighter). `@stellar/varial-sdk` is a drop-in for the old `@stellar/freighter-api`.
- Blend's shared testnet pool utilisation (~88%) can limit withdrawals; other testnet users can change rates.

## Verification checklist before saying "done"

1. `cargo test` passes; if the contract changed, `stellar contract build` succeeds and a testnet deposit, draw and withdraw cycle works.
2. `npm run lint`, `npx tsc --noEmit` and `npm run build` pass in `web/`.
3. Load the page in a browser at desktop (1360 px) and mobile (390 px) widths: no console errors, no horizontal scroll, prize pot shows real data.
4. `curl localhost:3100/api/lottery` returns JSON with matching numbers.
5. Update `PLAN.md` status if a milestone moved.
