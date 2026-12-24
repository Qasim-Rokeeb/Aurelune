# Randomness and draw trust design

Status: implemented and deployed on testnet (contract in `AGENTS.md`); run by the keeper every round since 2026-12-23.

## Problem

`draw` used to take one number from the Soroban host PRNG, and only the admin could call it.
The SDK docs for `env.prng()` say the seed is public once a ledger is nominated, is under validator
influence, and "should only be used in applications where the risk of validator influence is
acceptable". For a demo that is fine. For real prizes it is not, and a single admin controlling
draw timing is a second weak point.

## What exists on Stellar (researched 2026-12-23)

- No native VRF. The host PRNG is the only built-in source.
- Nebula VRF: a commit-reveal and BLS verifier contract with listed mainnet and testnet IDs (not
  verified on-chain by us). Concerns: one-person team, no audit mentioned, entropy comes from a hosted
  "core API", operator count and trust model undocumented, no documented behavior when the operator
  does not reveal, and its funding page shows no delivered milestones.
- VRF-Soroban (drand based): a funding proposal only, nothing launched that we could find.

Decision: do not depend on any of these today. Build commit-reveal in the contract and keep the
design open to swapping the secret for an oracle output later.

## Design

1. **Commit.** The keeper (a separate role from the admin since v4) calls `commit_draw(commitment)` with `sha256(secret)`, any time before the
   draw. The secret is 32 random bytes kept off chain.
2. **Reveal and settle.** Once the draw interval has passed, `draw(Some(secret))` checks
   `sha256(secret) == commitment`, then picks the winning ticket as
   `sha256(secret || host_prng_u64)` reduced modulo total principal. Neither the secret holder nor
   the host PRNG alone fixes the result.
3. **Fallback.** If the secret is not revealed within `fallback_grace` seconds (default 600) after the
   draw becomes due, anyone can call `draw(None)`. That uses the host PRNG alone, exactly as before.
   A lost secret or an absent admin therefore cannot freeze draws.
4. **Anyone can call `draw`.** It has no admin auth. Only the secret holder can use the committed path;
   everyone can use the fallback path after the grace period. `draw` still pays only `prize_pot()` to a
   depositor, so a stranger calling it can do no harm. Keepers become interchangeable.
5. Each commitment is single use and is cleared by a draw. `RoundResult.committed` records which path
   decided each round, so the history is auditable.

## What this does and does not buy

- Bias on the committed path needs the secret holder **and** a validator (to influence the PRNG
  half) acting together. Before, either one alone was enough in principle.
- The secret holder cannot grind: the PRNG half is unknown when the secret is committed, and the
  transaction-set hash includes the settling transaction itself.
- The secret holder can **withhold** a reveal. That sends the round to the host-PRNG fallback, so the
  holder gets a choice between "committed result" and "fallback result" but cannot see either in
  advance. The choice has no information advantage, but it is not zero power, so we state it.
- The fallback path still has the original validator-influence limit. This design narrows the risk; it
  does not make the lottery safe for large prizes. For that, plug in an audited randomness oracle.

## Other trust changes shipped with it

- **Two-step admin transfer** (`propose_admin`, `accept_admin`): the admin can be a Stellar multisig
  account, and a typo cannot hand control to a dead address.
- **Deposit cap** (`set_deposit_cap`, default unlimited): bounds exposure to Blend. A deposit that would
  push total principal over the cap fails with `DepositCapReached`.
- **`set_fallback_grace`** (admin): tune the withholding window.

## Not in this phase

- Audit, Blend pool choice, the depositor-scale redesign, and mainnet legal review are tracked in
  `PLAN.md` (Milestone 8).
- Keeper changes (generate and store secrets, commit, reveal) and web changes come in Phase 2, after the
  testnet redeploy.
