# Stellar No-Loss Savings Lottery (working title)

Idea sourced from winning projects at other-chain hackathons: Lucky Savings (Kaia Wave Stablecoin Summer Hackathon, DoraHacks) and WeLikeSports (Solana Frontier). Both fund prizes from interest on pooled stablecoins instead of from user principal.

## How it works
1. Users deposit USDC into our Soroban contract. The contract is the only depositor into a Blend lending pool.
2. The contract tracks `total_principal`. Prize pot = `bTokens * bRate - total_principal`.
3. Each round an admin/keeper calls `draw()`. It withdraws only the prize pot from Blend and pays one winner, chosen with weight proportional to deposit.
4. Users can withdraw principal at any time; the contract pulls it from Blend.

## Blend facts (from docs.blend.capital)
- `submit()` on a pool takes a list of requests. Type 0 = `Supply`, 1 = `Withdraw`. We use plain `Supply` (no borrowing), not `SupplyCollateral`.
- Supply returns non-transferable bTokens. `underlying = bTokens * bRate`; `bRate` grows as interest accrues.
- `submit` authorizes the token transfer in the same transaction; `submit_with_allowance` needs a prior approval.
- `Supply` is rejected when pool status is above Frozen. Check pool status before choosing a pool.
- blend-sdk-js helpers: `PoolUser.getSupply`, `Reserve.toAssetFromBToken`.

## Blend testnet addresses
Source: blend-capital/blend-utils `testnet.contracts.json` (main branch, fetched 2026-12-23). Not yet checked on-chain.
- Pool `TestnetV2`: `CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`
- USDC: `CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU`
- Pool factory V2: `CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6`
- Backstop V2: `CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA`
- Mock oracle: `CAZOKR2Y5E2OSWSIBRVZMJ47RUTQPIGVWSAQ2UISGAVC46XKPGDG5PKI`

### Verified on testnet (2026-12-23, via blend-sdk-js against soroban-testnet.stellar.org, ledger 6400406)
- Pool `TestnetV2` loads; name "TestnetV2"; `status` = 0 (active, so `Supply` is allowed). Backstop and oracle match the addresses above.
- USDC is reserve #4 in the pool, enabled. Token: symbol `USDC`, 7 decimals, classic asset issued by `GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56`, which is also the pool admin. So it is Blend's own test USDC, not Circle's.
- USDC reserve utilisation about 88% (bSupply 2,569,078 vs dSupply 2,222,420 in raw units, 7 decimals), `bRate` about 1.0824. High utilisation means withdrawals can be limited by free liquidity. Test this in the contract tests.
- Pool has 4 reserves: XLM, wETH, wBTC, USDC.

### Test USDC faucet (found in blend-ui source, not yet exercised)
- The Blend testnet UI at https://testnet.blend.capital/ shows a faucet banner when a connected account lacks a trustline for the pool's tokens.
- In `blend-ui/src/contexts/wallet.tsx` the faucet is `GET <faucetUrl>/getAssets?userId=<G-address>`, which returns an unsigned transaction envelope (base64 XDR). The user signs and submits it. The default `faucetUrl` is hard-coded in that file.
- A code comment says the faucet only accepts requests from testnet.blend.capital, so a direct call from our own app or the CLI may be refused. The simplest path is to use the Blend testnet UI to claim tokens for the dev wallet.
- A third-party note says the faucet has not always delivered USDC. Amounts are unknown (an older 2023 write-up said 1,000 USDC).
- Fallback if it fails: deploy our own test token and pool.

### Faucet test result (2026-12-23)
- Called `getAssets` directly (no browser, no Origin header) with a fresh Friendbot-funded throwaway account. It returned a valid unsigned tx (issuer-sourced, 8 ops: trustline + payment for each of USDC, BLND, wETH, wBTC).
- Signing with the account key and submitting to Horizon worked on the second try. The first try failed with `tx_bad_seq` (stale sequence on the shared issuer account). Retry with a fresh request.
- Received: 1,000 USDC, 5,000 BLND, 0.5 wETH, 0.05 wBTC. Friendbot gave 10,000 XLM.
- So a dev or demo wallet can get test USDC from a script: Friendbot, then faucet `getAssets`, sign, submit, retrying on `tx_bad_seq`. 1,000 USDC per request is enough for demo deposits.
- The throwaway key was never saved outside the scratch session.

### Still open
- Nothing blocking on test funds. Next is contract work (milestone 2).
- Reserve is shared, so other testnet users can change utilisation and rates at any time.

## Unverified (must confirm before building)
- Mainnet pool and USDC addresses. Take them from Blend's mainnet-deployments page only.
- Current USDC supply APY. Third-party trackers showed about 2.9% to 5.9% (late 2026); it varies with utilisation.
- Whether the main pool (Fixed V2) is still "on ice".

## Contract (Rust, Soroban)
`deposit`, `withdraw`, `prize_pot` (read-only), `draw`, `set_pool` (admin), `pause` (admin).
- Randomness: Soroban PRNG is acceptable for a demo, not for large prizes. Document the limit; commit-reveal is a stretch goal.
- Rounding: Blend rounds bToken conversions down. Keep a small buffer and never pay more than `prize_pot - buffer`.

## Frontend (Next.js + Freighter)
Deposit/withdraw, live prize pot, next-draw countdown, past winners, "your odds".

## Risks to show in the UI
- "No-loss" is not absolute: bad debt or a freeze in the Blend pool puts principal at risk. Say "principal is not spent on prizes", not "guaranteed".
- Withdrawals depend on spare liquidity in the pool.
- Yield is variable, so prizes can be small.

## Milestones
1. Install Rust and Stellar CLI. Confirm a Blend testnet pool, its status and the USDC address.
2. Contract with unit tests against a mock pool.
3. Testnet integration with the real Blend pool.
4. Frontend and demo flow.
5. Write-up; mainnet decision after review.

## Open decisions
- Project name.
- Testnet-only first demo (assumed yes).

## Status (2026-12-23)
- Milestone 1 done: Rust 1.100.1 and Stellar CLI 30.1.0 installed; Blend testnet pool and USDC verified; faucet tested.
- Milestone 2 done: contract in `contracts/lottery` (`deposit`, `withdraw`, `draw`, `prize_pot`, `set_paused`, `set_draw_interval`, views). 11 unit tests pass against a mock Blend pool. `stellar contract build` produces a 13 KB WASM.
- Design changes from the plan: the Blend pool is fixed in the constructor (no `set_pool`, so an admin can't redirect funds); withdrawals stay open while paused; depositors are capped at 200 so `draw` stays within resource limits.
- Not yet proven: the nested `transfer` authorization in `deposit` (`authorize_as_current_contract`) is only exercised under `mock_all_auths` in unit tests. Real auth rules are checked in milestone 3 on testnet.
- Build tip: this machine has about 7 GB RAM; use `CARGO_BUILD_JOBS=1` and `CARGO_PROFILE_DEV_DEBUG=0` or builds may be killed.

## Milestone 3: testnet deployment (2026-12-23)
- Contract: `CAVZBA73TOHSWO4IKB3OL427NAJPJATELV3BULDZAHHWJRFRFSSWB52X` (CLI alias `no-loss-lottery`), admin identity `lottery-admin`, draw interval 60 s, pool `TestnetV2`, USDC as above.
- Test identities `lottery-admin` and `lottery-alice` are testnet-only and stored by the Stellar CLI under `~/.config/stellar/identity/`.
- Verified on the real Blend pool:
  - `deposit` of 100 USDC succeeded, so the nested `authorize_as_current_contract` transfer authorization is correct (100 USDC became 92.38 bTokens).
  - Right after deposit `prize_pot` was 0; after about 3 minutes it was 172 stroops (buffer of 1,000 already subtracted).
  - `draw` paid 310 stroops (0.000031 USDC) to the winner and left `total_principal` unchanged.
  - `withdraw` of the full 100 USDC succeeded; Alice ended with 1,000.0000310 USDC (principal plus prize).
- Observed: yield on 100 USDC is very small over minutes, so demo prizes will be tiny unless the deposit is large or we wait longer. For a demo, seed a bigger deposit (the faucet gives 1,000 USDC per account) and let it accrue for a while.
- Next: milestone 4, the Next.js + Freighter frontend.

## Milestone 4: frontend (2026-12-23)
- `web/`: Next.js 16 + Tailwind 4 + Freighter. Sections: prize pot, next-draw countdown, deposit/withdraw panel, your position and odds, how it works, recent winners, risks, footer with contract links.
- Agent support: root `AGENTS.md` (+ `CLAUDE.md` import, `web/AGENTS.md` pointer), `web/public/llms.txt`, read-only JSON at `/api/lottery`, `data-testid` on key elements, `web/scripts/e2e-testnet.mts`.
- Verified: lint, `tsc` and `next build` pass; page checked at 1360 px and 390 px (no console errors, no horizontal scroll); live data matches the contract; `e2e-testnet.mts` did a real deposit and withdraw through the web client code and showed the friendly over-withdraw error.
- Not verified: the Freighter popup flow (needs a browser with the extension). Connect, sign and the post-transaction refresh are untested by a human. (Resolved in Milestone 6, with Varial.)
- Next: try it in a browser with Freighter on testnet; decide the project name (`APP_NAME` in `web/src/lib/config.ts`); consider a keeper to call `draw` on a schedule, and a larger seeded deposit so demo prizes are visible.

## Milestone 5: design system (in progress)
- `DESIGN_BRIEF.md` written from Jouvenot, Hole Money and Premotio. Done: globals/tokens/fonts, floating-pill Header, Hero (lint, tsc and browser checks pass at 1360px and 390px). Remaining: ActionPanel, PositionCard, HowItWorks, Winners, SafetyNote, Footer restyle. Name chosen: Aurelune (chosen: Aurelune; Lumen Draw was the working title).

## Milestone 6: Varial wallet and landing page (2026-12-23)
- Wallet: Freighter was renamed Varial. `@stellar/freighter-api` replaced by `@stellar/varial-sdk` 7.0.0 (same API, drop-in). User-facing text, `AGENTS.md` and `README.md` updated.
- Landing page: new sections Odds (calculator), Why Aurelune (comparison), Under the hood (money flow, guarantees, contract links), Get started, FAQ. Palette changed to deep teal + ivory + coral (token values only; `DESIGN_BRIEF.md` section 5 updated). Name chosen: Aurelune.
- Varial popup test, run in a real browser with the extension on testnet (wallet `GD2V2E4M…2YO6`, funded by Friendbot, USDC trustline added through Varial, 100 test USDC sent from `lottery-alice`):
  - Connect while Varial was on Main Net: app refused with a "switch to testnet" message. Connect on Test Net: approval popup worked, address shown.
  - Reload: app reconnected silently (no popup) and showed the wallet balance.
  - Deposit 10 USDC and withdraw 10 USDC (Max): both signed in the Varial popup (Test Net, origin localhost) and confirmed. The contract showed 10 USDC and 100% odds after the deposit, and 0 after the withdraw; the wallet ended at 100 USDC.
  - Cancelling the popup returned the page to "Connect wallet" with "You cancelled the request in your wallet."
- Found and fixed: (1) after a confirmed transaction the position and balance stayed stale for about 10 s, so `ActionPanel` now refreshes again 4 s later (a 1 USDC deposit confirmed the update arrives within a few seconds); (2) the wrong-network message said "PUBLIC", now "mainnet".
- Re-test under the scoreboard theme (2026-12-23, desktop 1360 px, keeper drawing every minute): deposit 10 USDC and withdraw 10 USDC both worked through the Varial popup. The onyx slab, success line with explorer link, position card (1.1% odds) and refreshed balances all rendered correctly. The FIRST withdraw attempt failed on-chain ("The transaction failed on-chain."); a simulation of the same call a moment later succeeded, and the retry succeeded. Cause not proven: the likely suspect is the keeper's `draw` changing shared Blend pool state between the app's simulation and inclusion (pool utilisation was about 89.5%). Open item: the UI could re-simulate and retry once on an on-chain failure, or add a resource-fee margin.
- Not verified: mobile browsers or the Varial mobile app; sidebar (popup) mode of the extension (the test used its tab mode); the rest of the connected-state UI (error states, paused deposits, the faucet hint after a deposit).
- Cleanup left: the test wallet is unlocked and `localhost` is in its connected apps. Testnet only.
- Next: a keeper to call `draw` on a schedule; a larger seeded deposit so a draw pays a visible prize; a decision on mainnet (needs an audit, better randomness, and a real Blend pool).

## Milestone 7: draw keeper (2026-12-23)
- `web/scripts/keeper.mts`: reads the contract and sends `draw` only when it can succeed (not paused, interval elapsed, at least one depositor, pot > 0, optional `--min-prize`). Idle checks send nothing and cost no fees. Modes: one-shot (default), `--watch` (sleeps until the next draw is due, capped by `--poll`, default 30 s), `--dry-run` (no key needed). The admin key comes from `KEEPER_SK` in the environment, never argv, and is never logged. Contract errors 3 to 6 (paused, not ready, no prize, no depositors) are treated as "wait", not failures.
- Tested live: dry run with no depositors waited; after `lottery-alice` deposited 5 USDC the keeper drew round 2 (winner alice, prize 0.0000261 USDC, tx `53b24ec0…8819`); an immediate second check waited ("next draw in 39s"); alice then withdrew her 5 USDC.
- Scheduled: `ops/keeper/aurelune-keeper.service` installed as a systemd user service (`aurelune-keeper`, enabled and running). It fetches the `lottery-admin` key from the Stellar CLI keystore at start-up, so no secret is copied into a file. It restarts after failures with a 30 s delay.
- Limits: user services stop at logout unless `loginctl enable-linger` is run; the unit hard-codes the node path under nvm (edit it after a node upgrade); a single keeper means no redundancy; testnet only. `draw` still relies on the host PRNG (see Known limits), so this is not safe for large prizes.
- Update: the service sent draws on its own after a 5 USDC deposit from alice (rounds 3 and 4, 0.0000015 and 0.0000024 USDC, tx `882aa4f9…c638`, `df818d6b…f90ac`); alice then withdrew. Linger is enabled, so it survives logout.
- Not tested: running through a reboot or an actual logout.

## Milestone 8: theme revision and mainnet readiness (2026-12-23)
- Theme: palette moved to midnight indigo, cream and lime-gold; fonts to Fraunces, Inter Tight and JetBrains Mono (see `DESIGN_BRIEF.md`, "Theme revision 2"). Lint, tsc, build and 11 contract tests pass; fonts load; no horizontal scroll or console errors at 390 px.

### Mainnet readiness
Verdict: ready as a testnet demo; not ready for real money. What works and what blocks, in priority order.

**Works today (testnet)**
- Contract: deposit, draw and withdraw cycles verified on chain; 11 unit tests.
- Web: Varial connect, deposit, withdraw and cancel verified with the real extension popup.
- Automation: the keeper has drawn on its own; linger is on.

**Blockers before a mainnet beta**
1. **No audit.** The contract holds user funds and has had no independent review. The unit tests use `mock_all_auths` and cannot catch auth mistakes (the nested `transfer` pre-authorization in `deposit` is the sensitive spot). Needs an external audit and a Blend fork or mainnet-simulation test suite.
2. **Weak randomness.** The winner comes from the Soroban host PRNG, which a validator or a well-timed caller could influence. Acceptable for tiny prizes only. Fix: commit-reveal, or an oracle/VRF, before prizes are worth attacking.
3. **Admin and keeper trust.** One admin key can pause deposits and is the only caller of `draw`; the keeper key lives in a local keystore on one machine. Principal cannot be taken (withdraw is never blocked, the pool is immutable), but the admin controls draw timing. Needs a multisig or managed key, a redundant keeper, and alerting on keeper failure.
4. **Blend dependency.** "No-loss" holds only while the pool is solvent. High utilization can delay withdrawals, and a pool loss would cut principal. The safety note says so; mainnet also needs a chosen pool, a limit on exposure, and monitoring of pool health.
5. **Scale limit.** `MAX_DEPOSITORS` is 200 so `draw` fits the resource limits. A larger user base needs a different draw design (for example a Merkle or tickets-by-range scheme).

**Smaller gaps**
- Wallet coverage: only the Varial browser extension in tab mode was tested; not the mobile app, sidebar mode, or other Stellar wallets.
- Untested UI states: paused deposits, more error states, the faucet hint after a deposit.
- Keeper: not tested across a reboot or logout; the unit hard-codes the nvm node path.
- Contract upgradeability and migration plan not decided.
- Legal and regulatory review of a prize-linked savings product not started.
- Real USDC (Circle) replaces the Blend test token on mainnet; config, trustline and decimals need re-verification.

**Suggested order:** (1) randomness design, (2) admin multisig and keeper redundancy plus alerts, (3) fork tests against Blend, (4) audit, (5) legal review, (6) capped mainnet beta with a deposit limit.

### Phase 1 of the blocker work: contract changes (2026-12-23, not yet deployed)
- Research: Stellar has no native VRF. Nebula VRF has listed contract IDs but a one-person team, no audit mentioned, a hosted entropy source and no documented failure handling; VRF-Soroban is a proposal. Decision and reasoning in `RANDOMNESS.md`.
- Contract (`contracts/lottery/src/lib.rs`):
  - `commit_draw(commitment)` (admin) and `draw(Option<secret>)` (anyone). With a secret that matches the commitment the winning ticket is `sha256(secret || host PRNG)`; with `None` it uses the host PRNG alone after `fallback_grace` (default 600 s) so a lost secret cannot freeze draws. `RoundResult.committed` records which path decided each round.
  - Two-step admin handover (`propose_admin`, `accept_admin`), so the admin can be a multisig account.
  - `set_deposit_cap` (blocks new deposits only, never withdrawals) and `set_fallback_grace`.
  - New errors 10 to 13, mirrored in `web/src/lib/errors.ts`.
- Verification: 19 unit tests pass (8 new: commit auth, reveal, wrong secret, grace period, permissionless draw, pot-only payout, cap, admin handover); `stellar contract build` succeeds (wasm 16.9 KB). `clippy` is not installed here, so it was not run.
- (Superseded by Phase 2 below: the contract has now been redeployed and the keeper and web client updated.)
- Next (Phase 2): redeploy to testnet and update the contract ID everywhere (`config.ts`, `.env.example`, `AGENTS.md`, this file); keeper generates and stores a 0600 secret file, commits, then reveals at draw time and alerts on failure; `lottery.ts` and `/api/lottery` show cap, commitment status and Blend pool utilization; full testnet cycle including the fallback path. Phase 3: measure the real depositor limit and write audit-prep notes.

### Phase 2 of the blocker work: redeploy, keeper, web (2026-12-23)
- Deployed the new contract: `CDIFI2PN2VDK36GJFHNEW27TDKQONXZGLMQ43BULLGMZK5IJWLQNXJN2` (alias `no-loss-lottery-v2`, admin `lottery-admin`, interval 60 s, fallback grace 600 s, no deposit cap). The old contract `CAVZBA73…B52X` is retired (it had no deposits). Updated the ID in `config.ts`, `.env.example`, `llms.txt`, `AGENTS.md` and this file.
- Keeper (`web/scripts/keeper.mts`): when there are depositors and no matching commitment it generates a 32-byte secret, writes it to a 0600 file (`~/.local/state/aurelune-keeper/draw-secret.json`, override with `KEEPER_SECRET_FILE`) BEFORE sending `commit_draw`, then sends `draw(Some(secret))` when due. If the on-chain commitment does not match the file it commits a fresh secret; if the grace period has already passed it settles with `draw(None)`. Error 10 (bad reveal) drops the stored secret. Optional `KEEPER_ALERT_WEBHOOK` gets a POST after 3 failures in a row and on recovery (the alert path is implemented but was NOT exercised).
- Web: `getLotteryState` and `/api/lottery` now report `depositCap`, `drawCommitted`, `fallbackGraceSeconds` and `poolUtilizationBps` (Blend borrowed / supplied; 87.9% at the time, matching the ~88% noted earlier). The page has a "Live safety limits" panel (`data-testid` `pool-utilization`, `deposit-cap`, `draw-secret`) and the guarantee copy describes the committed secret. Error codes 10 to 13 are mapped.
- Verified live on testnet:
  - Committed path: keeper commit (tx `b567782c…72b5`), then keeper reveal and draw: round 1, `committed: true`, prize 0.001049 USDC, commitment cleared.
  - Fallback path: with grace set to 5 s and an unrevealed commitment, a draw by `lottery-alice` (not the admin) before the grace period failed with error 11, and succeeded after it: round 2, `committed: false`. This also shows `draw` needs no admin auth. Grace was then restored to 600 s.
  - The systemd service ran full cycles by itself: rounds 3 and 4, each commit then reveal then draw, prizes about 0.0005 USDC.
  - tsc, lint and `npm run build` pass; the page shows the live values with no console errors and no horizontal scroll at 390 px.
- (Superseded by the 2026-12-23 section below: v2 retired and emptied.) Test state then: `lottery-alice` had 890 USDC deposited in the contract (so the keeper keeps drawing about once a minute to her); withdraw with `stellar contract invoke --id no-loss-lottery-v2 --source lottery-alice --network testnet -- withdraw --user lottery-alice --amount 8900000000`.
- Notes: the deposit needs a few hundred USDC to clear the 1,000-stroop prize buffer in minutes; with 10 USDC the pot stayed at 0 for over a minute. Contract error 10 means `BadReveal` in the lottery but "insufficient balance" in the USDC token, so read the failing contract before interpreting a `#10`.
- Still open (Phase 3 and beyond): measure the real depositor limit of `draw` and decide between raising `MAX_DEPOSITORS` and a range-based redesign; audit-prep notes (threat model, auth tests without `mock_all_auths`); choose the mainnet Blend pool; run through a reboot; exercise the alert webhook.

### Phase 3a: depositor limit measurement (2026-12-23)
Question: is `MAX_DEPOSITORS = 200` safe for `draw`, which reads the depositor list and then each depositor's balance until it finds the winner?
- Method: an ignored unit test (`cargo test measure_draw_resources -- --ignored --nocapture`) runs `draw` with 1 to 200 depositors, forcing the worst case (the last depositor holds almost all the stake, so the loop walks the whole list), plus the resources of a real testnet `draw` transaction (decoded with `stellar xdr decode`), plus the testnet network settings (`stellar network settings --network testnet`).
- Marginal cost per extra depositor (mock pool): about 52,600 CPU instructions, about 8 KB of memory, one extra read-only ledger entry. At 200 depositors the mock run used 11.0M instructions, 1.65 MB memory, 209 entries touched.
- Fixed cost of a real `draw` (one depositor, Blend pool): about 4.9M instructions and 15 footprint entries (9 read-only, 6 read-write), 1.9 KB written.
- Testnet per-transaction limits: 400M instructions, 41.9 MB memory, 200 disk-read entries, 200 write entries, 400 footprint entries, 64 KB per ledger entry, 132 KB transaction size.
- Estimate at 200 depositors on the real pool: about 15M instructions (under 4% of the limit) and about 215 footprint entries (54% of 400). The binding limit is the footprint, at roughly 385 depositors; CPU would allow thousands and the 64 KB depositor-list entry about 1,600. So 200 is safe, and about 300 would keep roughly 20% headroom. Raising it needs a contract change and redeploy, so it is bundled with the fix below.
- Caveats: the per-depositor figures come from the mock pool and one real transaction, not from a testnet run with hundreds of real depositors; the limits are testnet's today and can change by network vote; the 200 disk-read limit matters if many balance entries are archived.
- Finding (not yet fixed): balance entries get their TTL extended only when that user deposits or withdraws (to about 60 days). An idle depositor's entry can be archived after that, and a `draw` that touches it would then fail until the entry is restored (the RPC returns a restore preamble; the keeper does not handle it). Fix options for the next contract revision: extend TTLs of the balances `draw` reads, and have the keeper restore the footprint when simulation asks for it. Also raise `MAX_DEPOSITORS` to 300 then.

### Hero redesign (2026-12-23)
- New hook, draw-dial visual, CTAs, trust row and scroll-reveal; details in `DESIGN_BRIEF.md` ("Hero revision"). Verified at 1360 px and 390 px: no console errors (a hydration mismatch from unrounded SVG coordinates was found and fixed), no horizontal scroll, all test ids present, scroll reveal fires for all 8 sections; tsc, lint and build pass.
- Kombai: signed in, one taste run (3 variants, free plan, brief written for hackathon judges and investors, fresh look and layout) and 3 hero designs built on the canvas "Aurelune hero" (A: Passbook, light and ultramarine, sharp corners; B: Scoreboard, saffron and onyx, Abril Fatface; C: Pot bowl, blush and violet, Fraunces, a ceramic bowl for the pot). Screenshots checked and fixed (pot overflow in A, duplicate stats in B, orbit collisions in C, which sways instead of rotating). Not built into the app yet: the live hero in `PrizeHero.tsx` is still the indigo and lime draw dial; the Kombai designs use sample data from the brief and small scripts that tick the pot and countdown.
- Not checked: reduced-motion mode in a real browser, other browsers than Chromium, the sections' copy was not rewritten beyond the hero and the "Under the hood" guarantees.

### Scoreboard retheme (2026-12-23)
- Built Kombai variant B ("Scoreboard") into the app and applied it to the whole site (saffron, onyx, platinum; Abril Fatface and Chivo). The previous indigo, lime and draw-dial hero is gone. Deposit panel is an onyx chamfered slab via `.theme-slab`; the hero ticker shows real recent winners; stats moved into three tiles; section reveal kept.
- Verified at 1360 px and 390 px: no console errors, no horizontal scroll, pot figure fits its container at both widths, all test ids present (`connect-wallet` only exists while disconnected), every section readable in the new palette (full-page pass); tsc, lint and build pass.
- Not checked: color contrast with a tool (muted text on the saffron panel is about 4.8:1 by calculation), reduced-motion in a real browser, other browsers, the wallet popup flow under the new theme (the panel's logic is unchanged).
- The Kombai canvas still holds variants A and C if the look should change again.

## Backend follow-ups (2026-12-23)

Work through the "what is left" list. Status per item:

- **Archived balances blocking `draw` (done on testnet).** `draw` now visits every depositor and extends each balance's lifetime (and the depositor list's), so active entries cannot be archived while draws keep happening. Unit test `draw_extends_balance_lifetimes_so_they_cannot_be_archived` advances the ledger 40 days and checks that the winner and non-winner are both refreshed to 60 days. If draws ever stop for 60+ days, the keeper now restores archived entries (`web/scripts/restore.mts`, wired into `keeper.mts`): it simulates, sees `restorePreamble`, sends RestoreFootprint, then re-sends the call. Verified: the restore transaction plumbing on testnet against a live (not archived) entry. NOT verified: a real restore of really archived entries, because that needs about 60 days of idle time.
- **Depositor cap 200 to 300 (done).** Mock-pool measurement at 300 depositors: about 23.8M instructions (limit 400M), 309 read entries plus about 15 fixed (limit 400). The footprint limit still binds near 385.
- **Strict-auth tests (done).** 7 new tests without `mock_all_auths`: deposit needs the user's signature; deposit works with exactly the two signatures a wallet produces (call plus the USDC transfer), which also proves the contract's `authorize_as_current_contract` covers the pool's nested pull (mutation check: removing it makes the test fail with `Auth, InvalidAction`); a missing token-transfer signature fails; nobody can withdraw another user's deposit; every admin function rejects a non-admin; only the proposed admin can accept. Total 26 passing.
- **New contract (testnet).** `CDTVT7ITFQKCCII37SWZDTUZSOSPCSVEKVFBQVISKKWW4BFMW4LLBRDE` (alias `no-loss-lottery-v3`, admin `lottery-admin`, interval 60 s, grace 600 s). The contract has no upgrade path by design, so this is a new deployment. Old `CDIFI2PN…JN2` (v2) was emptied first (alice's 890 USDC withdrawn) and is retired. Config, `.env.example`, `llms.txt` and `AGENTS.md` updated. The keeper was restarted and ran commit, reveal, draw cycles on v3 (rounds 1 to 4 on the real Blend pool, winner alice, `committed` true).
- **Withdraw failing on-chain (mitigated, cause unproven).** `submitLotteryAction` now pads the simulated resources (+25% instructions and bytes, +30% resource fee; unused fee is refunded) and reports the on-chain result code. A retry is not possible in the app because each attempt needs a wallet approval. Live deposit and withdraw through the new code succeeded; the original failure could not be reproduced, so the fix is a safety margin, not a confirmed root-cause fix.
- **Alert webhook (partly verified).** The failure alert was tested against a local listener: 3 failed checks produced one POST with the expected text. The "recovered" message was not tested.
- **Public API (done).** `/api/lottery` shares one RPC read per 5 s per user key (in-flight calls are coalesced), sends `s-maxage=5` cache headers, and rate-limits to 60 requests per minute per client IP (429 with Retry-After; verified). In serverless hosting the limiter and cache are per instance, so treat them as best effort.
- **Still open:** keeper survival across a real reboot (linger is enabled, a reboot was not tried); a mainnet Blend pool; a threat model and external audit; hardware or multisig admin plus a key rotation plan; randomness for large prizes; legal review. The "recovered" webhook message and a real archived-entry restore remain unverified.

## Threat model and cleanup (2026-12-23)

- `THREAT_MODEL.md` written: assets, actors, an admin powers review, 15 findings. Two High findings are open and need a contract change plus redeploy: T1 (a large deposit just before a draw wins the pot, then withdraws; fix: new deposits count from the next round) and T2 (no minimum deposit, so 300 dust accounts can fill every depositor slot). Also open: unbounded admin settings (T3, T4), one keeper and one workstation holding both keys (T8, T9), no security headers on the web app (T10), no dependency audits run (T12).
- Removed: unused create-next-app SVGs in `web/public`, generated `contracts/lottery/test_snapshots` (now gitignored), my Playwright logs, snapshots and screenshots in `.playwright-mcp` (the Varial `.crx` was kept), and the boilerplate `web/README.md` (replaced by a short pointer). Kept: `target/` (2.4 GB) and `web/.next` build caches, which are ignored and slow to rebuild on this machine.

## v4 contract fixes (2026-12-23)

Contract `CDPBOCUJ7YSE6Q7UVRWIQOK5YMYD7UUALKNXI4RER7K5EGBKUA4WCZDM` (alias `no-loss-lottery-v4`), keeper `lottery-keeper`. v3 was emptied and retired.

- **T1 time-weighted odds.** Odds = balance x seconds held since the last draw, stored in the existing `Balance(user)` entry (a separate entry would break the 400-entry footprint at 300 depositors). A deposit in the draw ledger has weight 0; zero total weight returns error 14 and the keeper waits.
- **T2** minimum deposit 1 USDC (15); a partial withdraw may not leave dust (16).
- **T3/T4** draw interval 60 s to 30 days, fallback grace 60 s to 1 day (17).
- **T8** keeper role: only the keeper can `commit_draw`; admin can `set_keeper`. The systemd unit uses the keeper key.
- Tests: 36 pass, 1 ignored (resource measurement). Mutation checks: removing `authorize_as_current_contract` fails the strict deposit test; making weights ignore time fails 4 tests.
- Measured at 300 depositors (mock pool): about 24.9M instructions, 309 read entries, 5 write entries.
- Live: the keeper drew rounds on v4 with the committed secret; error codes 15, 16, 17 confirmed by simulation; admin-signed `commit_draw` rejected and keeper-signed accepted on a real submit; web e2e deposit and withdraw of 5 USDC; Varial popup deposit and withdraw of 10 USDC through the UI (the 0.5 USDC input is blocked with the minimum message).
- Not verified: mobile layout after the logo and copy changes, real archived-entry restore, an under-collateralized Blend pool (T5), keeper reboot survival.

## T5 under-collateralization tests (2026-12-23)

Four mock-pool tests added (40 pass): bad debt leaves no prize and `draw` returns `NoPrize`; losses are first come, first served (last withdrawer got 80 of 100); a pool without cash reverts the withdraw and keeps books intact; recovery after a loss only prizes the amount above principal. Decision: keep first come, first served and say so in `SafetyNote.tsx` (done); pro-rata sharing is not planned.

## T10 security headers (2026-12-23)

Added to `web/next.config.ts`: CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP, HSTS. Verified on a production build: headers present on pages and API, prize pot loads, wallet connected, no console errors. `script-src` still needs `'unsafe-inline'` (see THREAT_MODEL.md T10). Local production runs over http need `CSP_NO_UPGRADE=1`.

## Second keeper (2026-12-23)

`keeper.mts --settle-only` added (backup mode, no privileged key) plus `ops/keeper/aurelune-backup-keeper.service`. Live test on v4: primary stopped, grace set to 60 s, backup (`lottery-settler`) settled round 41 after the grace; grace restored to 600 s, primary restarted. Needs a second physical host to add real redundancy; the backup service is not installed on this machine.

## Copy and T11 (2026-12-23)

Randomness wording fixed in `SafetyNote.tsx`, `Faq.tsx` and `UnderTheHood.tsx` (keeper commit-reveal, anyone can settle, time-weighted odds, 300 savers). T11: rate-limit client id now taken from the right of `x-forwarded-for` with `TRUSTED_PROXY_HOPS` (default 1).
Keeper webhook: both the failure alert (after 3 failed checks) and the "recovered" message are now tested with a fake https RPC and a local listener.

## T12 Rust audit (2026-12-23)

`cargo audit`: 2 vulnerabilities (crypto-bigint, curve25519-dalek) and 2 unmaintained warnings (chrono, paste), all via `soroban-env-host` (test host only). None are in the wasm contract's dependency tree. Re-run before each release.

## Keepers together and audit exceptions (2026-12-23)

Primary and backup keepers ran together for rounds 62 to 64: the primary drew with its committed secret each round, the backup never drew. `.cargo/audit.toml` lists the four reviewed Rust advisories (test host only, not in the wasm, not fixable until `soroban-sdk` moves); `cargo audit` passes.

## Scope decision (2026-12-24)

The project stays on testnet. Mainnet pool and cap selection, the external audit, the legal review and hardware-wallet keys are out of scope for now. THREAT_MODEL.md still lists them as prerequisites if that changes.

## Multisig admin rehearsal (2026-12-24)

Rehearsed a 2-of-3 admin on a throwaway contract (`no-loss-lottery-rehearsal`); steps and results in `ops/multisig-admin.md`. One key is rejected, two keys work, and the old admin loses its power. The live v4 contract still has `lottery-admin` as admin.

## Reboot test (2026-12-24)

Host rebooted. `aurelune-keeper` restarted on its own (Linger=yes, unit enabled), committed and drew rounds 69 to 71 with committed secrets. Passed.

## Git and live admin handover (2026-12-24)

`git init` with a first commit (66 files; keys, env files, `target/` and `node_modules/` excluded; `.env.example` kept). Live v4 admin handed to the 2-of-3 multisig `msig-account`; verified on the live contract (see `ops/multisig-admin.md`). The keeper is unaffected and kept drawing.
Rehearsal cleanup (2026-12-24): rehearsal contract unpaused (empty, ID kept in `ops/multisig-admin.md`), its CLI alias removed. The `msig-*` keys stay: they now control the live v4 admin.

## Remaining checks (2026-12-24)

390 px: deposit form, odds calculator and FAQ (including the changed answers) fit, no horizontal scroll (the comparison table scrolls inside its own container). Not tested: wallet connected at 390 px (the Varial wallet was locked after the reboot). `TRUSTED_PROXY_HOPS` tested behind a local reverse proxy and in the no-proxy control (see THREAT_MODEL.md T11). `cargo deny` still compiling.

## cargo deny (2026-12-24)

`deny.toml` added; `cargo deny check` passes (advisories with the four reviewed exceptions, bans, licenses, sources).

## Vercel deployment (2026-12-24)

Deployed `web/` with the Vercel CLI to project `aurelune` (team qasim-rokeeb's projects, Hobby). Because it was the project's first deployment, Vercel made it a PRODUCTION deployment (the request was a preview): public alias https://aurelune-tau.vercel.app (also aurelune-qasim-rokeebs-projects.vercel.app); the per-deployment URL is behind Vercel login. Checked on the public alias: pot loads from the RPC, no console errors, no sideways scroll at 390 px, security headers present, /api/lottery matches the chain (v4, 880 USDC principal). No env vars were set (defaults are the testnet IDs); TRUSTED_PROXY_HOPS defaults to 1, which fits Vercel. The keeper still runs only on the local machine.
