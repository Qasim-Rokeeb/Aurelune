# Threat model

Scope: the Aurelune lottery contract (`contracts/lottery`), the draw keeper (`web/scripts/keeper.mts`),
the web app and its public API (`web/`), and the third parties they depend on. Written 2026-12-23 against
the testnet contract `CDTVT7IT…BRDE`. This is a design review by the authors, not an audit. Every claim
below is tagged with how it was established: **tested** (a unit or live test exists), **read** (from reading
the code, no test), or **assumed** (not verified).

Severity is rated for a **mainnet launch with real money**. On testnet most of these cost nothing.

## 1. What we protect

| Asset | Why it matters |
|---|---|
| User principal (USDC deposited) | The product promise is "no-loss". Losing or locking principal is the worst outcome. |
| Prize pot (interest above principal) | It must be paid out once per round, to a fairly chosen depositor. |
| Fairness of the draw | Odds are proportional to deposit. Anyone able to bias the draw can take prizes. |
| Availability | Deposits, withdrawals and draws should work when users need them. |
| Admin and keeper keys | They hold configuration powers (see section 4). |
| Users' signing decisions | A user who is tricked into signing the wrong transaction loses funds the contract cannot protect. |

## 2. Actors and trust

| Actor | Trusted to | Not trusted to |
|---|---|---|
| Depositor | Control their own wallet | Be honest. They may deposit and withdraw strategically. |
| Anyone (stranger) | Nothing | Call any public function, including `draw`, with any arguments. |
| Admin (`lottery-admin`) | Run the product honestly | Be uncompromised. We assume its key can be stolen. |
| Keeper host | Run the keeper script | Be uncompromised. It holds the admin key and the draw secret. |
| Blend pool and its governance | Hold and lend deposits, stay solvent | Not trusted by design, but **we depend on it fully**. |
| USDC issuer | Keep the token usable | Not freeze or claw back our balance. This is an assumption we cannot enforce. |
| Stellar validators | Order and include transactions | Not trusted with randomness. They can influence the host PRNG. |
| Web host and npm supply chain | Serve the code we wrote | Be uncompromised. |

## 3. Architecture and trust boundaries

```
 browser (Varial wallet) --signs--> Stellar RPC --> lottery contract --supply/withdraw--> Blend pool
        ^                                                  ^   ^
        | reads state (RPC, client-side)                   |   |  draw(secret) / commit_draw
 web app + /api/lottery (reads only)                       |   +-- keeper (admin key, secret file)
                                                           +------ anyone may call draw
```

Boundaries that matter: wallet to contract (the user signs), contract to Blend (cross-contract calls),
keeper to contract (admin key), and the web host to the user's browser (it decides what the user is asked to sign).

## 4. What the admin can and cannot do

Reviewed every public function (**read**; auth behavior **tested** without `mock_all_auths`).

The admin **cannot**: move, freeze or redirect user principal; withdraw from the pool; change the pool or
token (fixed in the constructor, there is no `set_pool`); block withdrawals (they work when paused); upgrade
the contract (there is no upgrade path); pay a prize larger than `prize_pot()`, which is computed on chain from the
pool's own numbers.

The admin **can**: pause deposits and draws; set the draw interval (any value, including 0); set the
deposit cap (any value); set the fallback grace period (any value, including a huge one); commit the draw
secret; propose a new admin. These are liveness and fairness powers, not custody powers, and they
drive findings T3 and T4.

Result: a stolen admin key cannot take money, but can stop draws, block new deposits, and, with a huge
grace period, make itself the only party who can settle draws.

## 5. Findings

Status: **Open** = not fixed, **Accepted** = a stated trade-off, **Mitigated** = fixed or reduced, with evidence.

| ID | Finding | Severity | Status |
|---|---|---|---|
| T1 | Just-in-time deposit takes the pot | High | Mitigated in v4 (residual: capital x time still counts) |
| T2 | Dust deposits fill all depositor slots | Medium | Partly mitigated in v4 (1 USDC minimum; the 300 cap remains) |
| T3 | Admin can freeze draws or deposits (no bounds) | Medium | Partly mitigated in v4 (interval and grace bounded; pause and cap remain) |
| T4 | Admin controls draw randomness if grace is raised | Medium | Mitigated in v4 (grace at most 1 day) |
| T5 | Total dependence on Blend solvency and liveness | High | Accepted, unmeasured |
| T6 | USDC issuer can freeze the contract's balance | Medium | Accepted (mainnet only) |
| T7 | Host PRNG is influenceable by validators | Medium | Mitigated in part (documented) |
| T8 | Admin key and draw secret sit on one workstation | Medium | Partly mitigated in v4 (separate keeper key; one host still holds key and secret) |
| T9 | No second keeper, so draws depend on one host | Low | Open |
| T10 | Web app is a phishing and tampering surface | High on mainnet | Open |
| T11 | Public API: rate limit and cache can be bypassed | Low | Partly mitigated |
| T12 | Supply chain (npm, cargo) not audited | Medium | Open |
| T13 | State archival can lock funds until restored | Low | Mitigated, restore untested |
| T14 | No upgrade path: bugs need a migration | Medium | Accepted |
| T15 | Rounding, overflow and reentrancy | Low | Mitigated |

### T1. Just-in-time deposit takes the pot (High, mitigated in v4)

**v4 status:** odds are now balance x seconds held since the last draw (`Position` stores an accumulator; `weight_at`). A deposit in the draw's own ledger has weight 0. **Tested:** `a_deposit_in_the_draw_ledger_has_zero_weight`, `a_late_whale_gets_only_its_time_share`, `time_weighted_odds_follow_balance_times_time_held`; mutation check (weight ignores time) fails 4 tests. **Residual:** a whale that holds capital for the whole window still gets odds proportional to capital x time. Capital is free for the attacker, which is inherent to no-loss lotteries. Only last-moment flash deposits are neutralized.

Original finding:

`draw` weights tickets by each depositor's **current** balance (**read**: the loop in `draw` sums
`Balance(d)` at settlement time). A deposit counts the instant it lands, and `withdraw` has no lock.
Draw times are public (`next_draw_time`).

Attack: shortly before a draw, deposit a very large amount, let `draw` run, then withdraw. With 100x the
existing principal, the attacker wins about 99% of rounds while risking nothing but fees. The honest
depositors who earned the interest lose their prize. This needs capital, not skill, and the capital is
returned.

Fix options, strongest first: (a) a deposit becomes eligible only for draws that start after it (store
`since_round`; weight = balance at the previous draw); (b) time-weight the tickets; (c) a withdrawal
cooldown. Option (a) is the smallest change. Needs a contract change and a redeploy; add a test that a
deposit made right before a draw does not change the winner odds.

### T2. Dust deposits fill all depositor slots (Medium, partly mitigated in v4)

**v4 status:** `MIN_DEPOSIT` is 1 USDC (error 15) and a partial withdraw may not leave less than 1 USDC (error 16). The attack now costs 300 USDC of recoverable capital plus account reserves; the 300-slot cap is still the exposure.

Original finding:

`deposit` only requires `amount > 0` (**read**, `InvalidAmount`) and the list is capped at 300 (`MAX_DEPOSITORS`).
An attacker who opens 300 funded Stellar accounts and deposits 1 stroop each fills the list, so every new
real depositor gets `TooManyDepositors`. Existing users can still withdraw, and dust accounts hold about zero
tickets, so the pot is not stolen. This is a denial of service on growth. Cost to the attacker: a few XLM
of reserve per account.

Fix: a minimum deposit (for example 1 USDC) and a minimum remaining balance on partial withdrawals
(or remove the depositor on dust). The minimum raises attack cost but does not remove it: the cap itself
is the exposure. A longer-term fix is to stop storing depositors in one vector (e.g. per-round ticket
accumulators) so no cap is needed.

### T3. Admin can freeze draws or deposits (Medium, partly mitigated in v4)

**v4 status:** draw interval is bounded to 60 s to 30 days and the constructor checks it; fallback grace to 60 s to 1 day (error 17). **Tested:** `admin_settings_are_bounded`, `constructor_rejects_an_out_of_range_interval`. Still open: the admin can pause and set the deposit cap to 0. Use a multisig admin (the handover procedure was rehearsed on testnet, see `ops/multisig-admin.md`; the live v4 admin is now the 2-of-3 multisig account, handed over 2026-12-24).

Original finding:

`set_draw_interval`, `set_deposit_cap`, `set_fallback_grace` and `set_paused` take any value (**read**). A
compromised or malicious admin can pause draws forever, set an interval of years, set the cap to 0 or 1
stroop to block deposits, or set the interval to 0 to allow a draw every ledger (splitting the pot into
dust prizes). Principal and withdrawals are untouched (**tested**: `pause_blocks_deposits_and_draws_but_not_withdrawals`).

Fix: hard bounds in the contract (for example interval between 1 hour and 30 days, grace at most 1 day), and
make the admin a Stellar multisig account (the two-step handover already supports that).

### T4. Admin controls the draw path when grace is raised (Medium, mitigated in v4)

**v4 status:** grace is capped at 1 day, so the fallback is always reachable within a day.

Original finding:

The committed-reveal path is only safe against the admin if the fallback is reachable. If the admin
sets `fallback_grace` huge, nobody else can settle (`RevealPending`), so only the admin decides when
to reveal, or whether to reveal at all. They cannot see the PRNG half in advance, but they can choose
the moment and withhold (documented in `RANDOMNESS.md`). **Assumed, not verified:** that simulating
`draw(Some(secret))` off chain cannot reveal the real PRNG half. Fix: cap the grace period (see T3).

### T5. Total dependence on Blend (High, accepted; behavior now tested against a mock)

**Tested (mock pool, 4 tests):** (1) with bad debt the pot is 0 and `draw` returns `NoPrize`, so principal is never paid out as a prize. (2) Losses are first come, first served: while the pooled position still covers the request, early withdrawers are paid in full and the last one to leave absorbs the whole loss (100 deposited, 80 received in the test). The contract does not share losses between users and does not stop a bank run. (3) A pool without cash reverts the withdraw and leaves our books unchanged; smaller withdrawals still work and the rest works once cash returns. (4) After a loss and recovery, only the amount above principal becomes prize. **Not tested:** real Blend liquidation, backstop and interest-rate behavior, and the exact rounding of a live pool. Decision: accepted; `SafetyNote.tsx` now says losses are not shared (pro-rata sharing is not planned).

The "no-loss" promise is exactly as strong as Blend. If the pool has bad debt, is exploited, has an
oracle failure, or is put into a restricted status by its admins, users may be unable to withdraw or may
receive less than they deposited. High utilization already delays withdrawals: the shared testnet pool
sits near 88 to 90% (**tested** live, shown in the app). Our books deduct the user's balance before the pool
call, so how an under-collateralized pool is shared among withdrawers is **not tested** and must be
before mainnet. Mitigations that exist: the deposit cap, the pool being fixed at deploy time, and honest
copy in `SafetyNote.tsx`.

Before mainnet: pick a pool by its audits, backstop size and admin controls; decide a cap tied to the pool's
liquidity; test withdrawal behavior with a mock pool that returns less than requested.

### T6. USDC issuer can freeze the contract's balance (Medium, accepted)

On mainnet, USDC is an issued asset; the issuer can freeze trustlines or claw back (**assumed**, depends on the
issuer's flags). If the contract's balance or the pool's is frozen, withdrawals fail. Nothing in our
code can prevent it. State it in the user-facing risk text.

### T7. Host PRNG is influenceable (Medium, partly mitigated)

The ticket is `sha256(secret || host_prng)` on the committed path and the raw host PRNG on the fallback
path. Validators can influence the PRNG seed (Soroban SDK docs). The committed path needs the secret holder and
a validator to collude (**read**, `RANDOMNESS.md`); the fallback needs only validator influence. Unit tests
cover correctness and the grace logic, not bias. Acceptable for small prizes only. No native VRF exists on Stellar.

### T8. Keys on one workstation (Medium, partly mitigated in v4)

**v4 status:** a separate `keeper` role is the only caller of `commit_draw`; the admin cannot commit (**tested:** `only_the_keeper_can_commit_and_the_admin_can_replace_it`, and verified live). The keeper process now holds only the keeper key (`lottery-keeper`). Still open: the keeper key and the draw secret share one host, and the admin key is still unencrypted in the CLI keystore.

Original finding:

The admin secret lives unencrypted in the Stellar CLI keystore and is placed in the keeper process
environment (`KEEPER_SK`) by the systemd unit, readable by any process of the same user. The draw secret
is in `~/.local/state/aurelune-keeper/draw-secret.json` (mode 0600). Anyone on the host gets the admin
powers in section 4, and a leaked draw secret before the reveal removes the secret half of the draw's entropy.

Fix: split roles. Add a `keeper` role that may only call `commit_draw`; keep the admin on a multisig
or hardware wallet. Rotate keys when the host changes. Never reuse the testnet keys.

### T9. Single keeper (Low, mitigated; needs a second host to be real)

**Status:** `keeper.mts --settle-only` is a backup keeper. It never commits or reveals; once a draw is overdue past the fallback grace it calls `draw(None)`. It needs no privileged key (any funded account). **Tested live:** with the primary stopped and grace 60 s, the backup waited out the grace and settled round 41 by itself (host-PRNG path); grace was then reset to 600 s and the primary restarted. Limits: the backup draws with host PRNG only (weaker randomness, see RANDOMNESS.md), and it only protects liveness if it runs on a different machine than the primary (`ops/keeper/aurelune-backup-keeper.service`). **Tested together:** with both running for about 4 minutes (rounds 62 to 64), the primary drew every round with its committed secret and the backup never sent a draw (it logged "leaving the primary keeper" with the full 600 s grace). Not tested: a host reboot. Both keepers also logged occasional transient `fetch failed` errors from this machine's network and recovered on the next check.

Original finding:

If the keeper is down, `draw(None)` still works after the grace period, but nothing in the project calls
it. Draws stop until someone does. Fix: run a second keeper elsewhere, or document a public "anyone can
settle" bot. The alert webhook exists (**tested**: failure alert and recovery message, using a fake RPC that failed its first requests then forwarded to the real one). **Reboot tested 2026-12-24:** after a real reboot the service came back by itself (lingering on, unit enabled), logged a fresh `keeper start` about 2 minutes after boot, and drew rounds 69 to 71 with committed secrets.

### T10. Web app as a phishing and tampering surface (High on mainnet, headers done, hosting open)

**Status:** security headers are set in `web/next.config.ts` and verified with curl and a browser load (prize pot loads from the RPC, wallet connects, no console errors): CSP (`default-src 'self'`, `connect-src` only the site and the RPC, `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`, `upgrade-insecure-requests` in production), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP and HSTS. **Known weakness:** `script-src` keeps `'unsafe-inline'` because nonces force dynamic rendering and clash with Cache Components, and Next injects inline bootstrap scripts; an XSS bug would not be blocked by CSP (none is known: React escapes all chain data and nothing renders raw HTML). The contract IDs are already shown in the footer and "Under the hood" with explorer links. Still open: hosting and domain hardening (2FA, registrar lock), dependency pinning (T12). For local production runs over http, set `CSP_NO_UPGRADE=1`.

Original finding:

The site decides what the user is asked to sign. The contract ID comes from `config.ts` or the
`NEXT_PUBLIC_LOTTERY_CONTRACT_ID` env var (**read**). If the site, its build, or its hosting is tampered with,
or a look-alike site is used, the user's wallet is asked to sign a transaction to an attacker's contract, and the
Varial popup shows only network, fee and memo with the details collapsed (**seen**, tested popup). Current gaps
(**read, and verified with curl**): no Content-Security-Policy, no `X-Frame-Options` or `frame-ancestors`,
no `Referrer-Policy`, no HSTS configured by us.

Fix: security headers (CSP with a strict script policy, `frame-ancestors 'none'`); show the contract ID and
a link to the explorer in the UI; pin and review dependencies; lock down the deploy pipeline and domain (2FA,
registrar lock); tell users to verify the contract ID. No user-supplied HTML is rendered (React escapes chain
data such as winner addresses).

### T11. Public API abuse (Low, mitigated for spoofing)

**Status:** the client id is now the Nth entry from the right of `x-forwarded-for` (N = `TRUSTED_PROXY_HOPS`, default 1), so a client can no longer pick its own bucket by writing to the header. **Tested** with a small script (spoofed left entry ignored; 1 hop, 2 hops, 0 hops and a missing header all behave). Set the variable to the number of proxies you really run, or the limit will group the wrong clients. **Tested behind a real proxy (2026-12-24):** a local reverse proxy that appends `x-forwarded-for` was put in front of the app. With a different spoofed address on each of 75 requests, 60 passed and 15 got 429, so spoofing no longer evades the limit. Control without a proxy: at the default of 1 hop, a client that talks to the app directly CAN still spoof (75 of 75 passed), which is why a deployment with no proxy must set `TRUSTED_PROXY_HOPS=0` (then 60 passed and 15 got 429 even with spoofed headers). The other gaps below remain.

**Measured on Vercel (2026-12-24):** the in-memory limiter does not work on serverless hosting. 200 requests from one address (20 at a time) all passed, with no 429 (3 returned 502 under that load). Locally the 61st request gets 429. Impact is limited to RPC load and cost because the data is public, but the 60-per-minute limit should not be relied on in production. Real fix: a platform-level limit (Vercel Firewall rate-limit rule) or a shared store.

Original finding:

`/api/lottery` now caches reads for 5 s and limits 60 requests per minute per client (**tested** locally: 429
after the limit). Gaps: the client id is taken from `x-forwarded-for`, which a client can set unless a trusted
proxy overwrites it, so the limit can be bypassed (**read**); `?user=` values make a new cache key each, so
a caller can force uncached RPC reads (bounded by `MAX_KEYS` eviction); the limiter and cache are
per instance on serverless hosting. Data is public, so impact is RPC load and cost only.

### T12. Supply chain (Medium, npm and Rust audited; Rust exceptions documented in `.cargo/audit.toml`)

**Rust (2026-12-23, `cargo audit` 0.23, 1689 advisories, 227 crates):** 2 vulnerabilities and 2 unmaintained warnings. `crypto-bigint` 0.5.5 (RUSTSEC-2026-0387, timing issues) and `curve25519-dalek` 4.1.3 (RUSTSEC-2026-0620, AVX-512 arithmetic bug) both arrive through `soroban-env-host`, which `soroban-sdk` pulls in for native tests; `cargo tree` shows neither is in the wasm contract's dependency tree. `chrono` (RUSTSEC-2026-0543) and `paste` (RUSTSEC-2024-0436) are unmaintained notices with no fix. So nothing flagged ships on chain; the risk is limited to the developer machine running tests. `soroban-sdk` 30.1.0 and `soroban-env-host` 30.0.1 are already the latest, and the fixed versions are blocked by the host's RustCrypto pins, so there is nothing to upgrade today. The four advisories are listed with reasons in `.cargo/audit.toml`, and `cargo audit` passes with them. Action: upgrade `soroban-sdk` when a release moves these and delete the matching ignores, and re-run `cargo audit` before each release. `cargo deny check` (cargo-deny 0.22.3, policy in `deny.toml`) passes advisories, bans, licenses and sources: permissive licenses only (the one LGPL option, `r-efi`, is dual-licensed and used under MIT), no unknown registries or git sources, and the same four reviewed advisory exceptions. Duplicate crate versions (syn, digest, dalek and others) are warnings that come from the Soroban host's tree.

**npm (2026-12-23):** `npm audit` found 4 issues (2 high, 2 moderate). The high one was `axios` 1.20.0 (prototype-polluted unsubscribe, GHSA-6746-99mh-37fc), pinned exactly by `@stellar/stellar-sdk` 17.5.0. The suggested `npm audit fix --force` would have downgraded the SDK to 15.0.0, so it was not used. Instead `package.json` `overrides` pin `axios` 1.23.0 and `semver` 7.8.6 under `@stellar/varial-sdk` (ReDoS, GHSA-rfgr-cjwv-66j6). Result: 0 vulnerabilities; lint, tsc, build and a live testnet deposit and withdraw through the web client pass. Remove the overrides once the SDKs ship fixed versions, and re-run `npm audit` before each release.

Original finding:

Rust: `soroban-sdk` 30.x. JS: `@stellar/stellar-sdk`, `@stellar/varial-sdk`, `next`, `react` and their
transitive trees (about 600 MB installed). Lockfiles are committed. `npm audit`, `cargo audit` and
`cargo deny` have **not** been run. A malicious update to the wallet or SDK package could change what users sign.
Fix: run the audits, pin exact versions, review wallet SDK changes, enable provenance checks.

### T13. State archival (Low, mitigated; restore untested)

Persistent entries expire after about 60 days without a bump. `draw` now extends the TTL of every balance
and the depositor list (**tested**: `draw_extends_balance_lifetimes_so_they_cannot_be_archived`), and every call
bumps the instance. If activity stops for 60+ days, entries could be archived and calls fail until they are
restored. Anyone can restore; the keeper does it automatically (**plumbing tested** on a live entry, **not**
tested on truly archived entries). Funds are not lost, only locked until restored.

### T14. No upgrade path (Medium, accepted)

By design (invariant 4) the admin cannot swap logic or the pool, which removes a whole class of rug risk. The
cost: a bug found after launch needs a new contract and every user must withdraw and redeposit. We did this on
testnet for v3, which is the migration playbook. Pre-launch audit matters more because of it.

### T15. Rounding, overflow, reentrancy (Low, mitigated)

Pot is floor-rounded with a 1,000-stroop buffer (**tested**: `rounding_never_lets_the_pot_eat_principal`).
Soroban forbids contract reentrancy and `withdraw` updates its books before the pool call (**read**). Money is
`i128` stroops; the ticket uses `u64` and returns an error if total principal exceeds `u64` (about 1.8
trillion USDC). The draw loop is bounded by the 300 cap (**measured**, about 24M instructions of a 400M limit).

## 6. What is already solid

- `withdraw` is never blocked by pause (**tested**), and is limited to the caller's own balance (**tested**, strict auth).
- `deposit` needs exactly the user's two signatures (call and USDC transfer), and the contract pre-authorizes the pool's
  pull itself. A mutation check shows the test fails if that pre-authorization is removed (**tested**).
- Every admin function rejects non-admins (**tested**); the admin handover is two-step (**tested**).
- `draw` pays only `prize_pot()`, needs no admin, and a wrong secret is rejected (**tested**).
- Contract wasm is 16.8 KB with 26 unit tests; the live testnet cycle (commit, reveal, draw, withdraw) has run many rounds.

## 7. Not covered here

Smart-contract audit by an external firm; formal verification; Blend's own code and economics; legal and
regulatory analysis of a savings lottery; privacy of on-chain activity (everything is public); mobile wallet
flows; physical and social-engineering attacks on the team.

## 8. Fix order before mainnet

1. ~~T1, T2, T3, T4, T8 contract fixes~~ Done in v4 (see PLAN.md). Remaining from them: multisig admin, and a host that does not hold both keeper key and draw secret.
3. ~~T10 security headers and visible contract ID~~ Done (hosting hardening remains).
4. T5 mock-pool test for under-collateralized withdrawals; choose a mainnet pool and a cap.
5. T12 dependency audits; T9 second keeper; T11 trusted proxy for the rate limit.
6. External audit, then a staged launch with a low cap.
