<div align="center">

<img src="docs/logo-on-white.svg" alt="Aurelune" height="84">

# A lottery with no ticket to lose.

**Aurelune is a no-loss savings lottery on Stellar.** You deposit USDC, a Soroban contract lends it out on [Blend](https://blend.capital), and the interest is paid to one saver each round. Your deposit is never spent on prizes, and you can take it back at any time.

[**Try the live demo**](https://aurelune-tau.vercel.app) · [**Watch the video**](#demo) · [How it works](#how-it-works) · [Run it locally](#run-it-locally) · [What's real, and what isn't yet](#whats-real-and-what-isnt-yet)

![Soroban](https://img.shields.io/badge/Soroban-SDK%2030-111?logo=stellar&logoColor=white)
![Network](https://img.shields.io/badge/network-Stellar%20testnet-eec643?labelColor=111)
![Tests](https://img.shields.io/badge/contract%20tests-40%20passing-0b5d3b)
![Status](https://img.shields.io/badge/status-testnet%20demo-9b1c1c)
![License](https://img.shields.io/badge/license-MIT-111)

<img src="docs/screenshot.png" alt="The Aurelune app: deposit panel, live prize pot and the latest winners" width="860">

</div>

> **Testnet demo.** No real money. "No-loss" depends on the Blend pool (see [What's real, and what isn't yet](#whats-real-and-what-isnt-yet)). Don't reuse any key from this repo anywhere real.

## Demo

<div align="center">

<video src="docs/demo.mp4" poster="docs/demo-poster.png" controls muted playsinline width="860">
  Your viewer can't play the video here. <a href="https://youtu.be/mjps2UkMvPY">Watch it on YouTube</a>.
</video>

</div>

A 56-second pitch: hook, problem, solution, how it works, opportunity. Also on [YouTube](https://youtu.be/mjps2UkMvPY). The narration is AI-generated, and the wallet popup is a rebuilt illustration, not a recording of a real wallet. The video is built from code in [`video/`](video).

## The problem

Lotteries take your money, and most people lose it. Savings accounts keep it safe, but the interest is small and nobody gets excited about it. Prize-linked savings (premium bonds, [PoolTogether](https://pooltogether.com)) combine the two. Aurelune brings that idea to Stellar as an open Soroban contract.

## The solution

Aurelune pools everyone's USDC and lends it on Blend. The interest the pool earns (the position value minus everyone's principal) is the **prize pot**. Once a round is due, anyone can call `draw`. It withdraws **only the pot** and pays it to one depositor, chosen with probability proportional to their balance times how long they have held it since the last draw. Principal is never touched.

## Features

- **Deposit from 1 USDC.** Withdraw any time, including when the lottery is paused.
- **Prize = interest only.** `draw` can only withdraw `prize_pot()`. This is an invariant with tests.
- **Time-weighted odds.** Balance × seconds held since the last draw, so a big last-second deposit can't snipe the pot. `win_chance_bps(user)` shows your odds.
- **Verifiable randomness.** A keeper commits a secret before the round and reveals it at the draw, mixed with the host PRNG. If the keeper disappears, anyone can draw after a grace period. See [RANDOMNESS.md](RANDOMNESS.md).
- **2-of-3 multisig admin.** The live contract's admin is a multisig account, and the admin cannot commit draws, redirect funds or change the pool.
- **Honest UI.** The app says plainly that "no-loss" depends on Blend and that this is a testnet demo.
- **Agent-readable.** A read-only JSON API at `/api/lottery` and a machine-readable summary at [`/llms.txt`](web/public/llms.txt).

## How it works

```mermaid
flowchart LR
    U[Savers] -- "deposit USDC" --> C[Aurelune contract<br/>Soroban]
    C -- "supply" --> B[Blend pool<br/>TestnetV2]
    B -- "interest accrues" --> C
    K[Keeper<br/>commit then reveal] -- "commit_draw / draw" --> C
    C -- "pay only the pot" --> W((One winner<br/>each round))
    C -- "withdraw any time" --> U
```

1. **Deposit.** The contract takes your USDC and supplies it to the Blend pool for bTokens. Your balance and the total principal are recorded.
2. **Earn.** The pool's interest raises the value of the contract's position. `prize_pot() = position value − total principal`.
3. **Draw.** When a round is due, `draw` withdraws exactly the pot from Blend and pays it to one depositor, picked by balance × time held.
4. **Withdraw.** `withdraw` returns your principal from Blend, and it is never blocked.

### Design decisions and trade-offs

| Decision | Why | Trade-off |
|---|---|---|
| Blend pool fixed in the constructor (no `set_pool`) | An admin must not be able to redirect funds | Switching pools means a new contract |
| Time-weighted odds | Stops last-second deposits from sniping the pot | Slightly harder to explain, so the UI has an odds calculator |
| Commit-reveal plus a PRNG fallback | A keeper alone could grind results, and a PRNG alone is weak | Narrower risk, but not enough for large prizes |
| First come, first served if the pool ever loses money | Simple, and no accounting games | Late withdrawers could absorb a loss (stated in the UI) |
| Cap of 300 depositors | `draw` loops over depositors and must fit Soroban's limits (about 24M of 400M instructions, measured) | Not a mass-market design |

The full threat model (15 findings, with status) is in [THREAT_MODEL.md](THREAT_MODEL.md).

## Deployed on Stellar testnet

| Thing | Value |
|---|---|
| Lottery contract (v4) | [`CDPBOCUJ7YSE6Q7UVRWIQOK5YMYD7UUALKNXI4RER7K5EGBKUA4WCZDM`](https://stellar.expert/explorer/testnet/contract/CDPBOCUJ7YSE6Q7UVRWIQOK5YMYD7UUALKNXI4RER7K5EGBKUA4WCZDM) |
| Blend pool `TestnetV2` | `CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF` |
| USDC (Blend test token, 7 decimals) | `CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU` |
| Admin | 2-of-3 multisig account (runbook: [ops/multisig-admin.md](ops/multisig-admin.md)) |
| RPC | `https://soroban-testnet.stellar.org` |
| Web app | <https://aurelune-tau.vercel.app> |

## Run it locally

You need Rust, the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) (30 or newer) and Node 20 or newer.

```bash
# 1. Contract: 40 unit tests
export CARGO_BUILD_JOBS=1            # keeps memory use low
cargo test

# 2. Web app
cd web && npm install
npm run dev -- -p 3100               # http://localhost:3100

# 3. Read the live state (no wallet needed)
curl localhost:3100/api/lottery
```

Build the contract with `stellar contract build` (not `cargo build`). To try the real flow you need the Varial wallet (the renamed Freighter) on testnet, with test USDC from the Blend faucet. Faucet steps, the keeper (`npx tsx scripts/keeper.mts --dry-run`) and the live testnet check (`scripts/e2e-testnet.mts`) are in [AGENTS.md](AGENTS.md).

## What's real, and what isn't yet

| Real | Not (yet) |
|---|---|
| A deployed Soroban contract moving real testnet USDC through a real Blend pool | Mainnet. This project stays on testnet |
| 40 unit tests, including strict-auth tests and under-collateralization tests against a mock pool | An external audit |
| A scheduled keeper (systemd) running commit-reveal draws, with a backup settle-only keeper | The keeper runs on one laptop, so a second host is needed for real redundancy |
| A 2-of-3 multisig admin, tested with real submits | Randomness strong enough for large prizes |
| Dependency audits (`npm audit`: 0; `cargo deny` passes) | Four Rust advisories, all in the native test host (not the contract wasm) and documented in `deny.toml` |
| Security headers, input validation, a rate-limited API | The in-memory rate limit does nothing on serverless hosting (T11) |
| Prizes are tiny (testnet yield is fractions of a cent per hour) | Real-money prizes |

## Repo map

| Path | What it is |
|---|---|
| [`contracts/lottery/`](contracts/lottery) | The Soroban contract (`lib.rs`), the Blend interface (`blend.rs`) and 40 tests (`test.rs`) |
| [`web/`](web) | Next.js 16 app (App Router, Tailwind 4): dashboard, wallet, API, keeper and e2e scripts |
| [`ops/`](ops) | The keeper's systemd units and the multisig admin runbook |
| [`video/`](video) | The Remotion pitch video and its AI voiceover (see [video/README.md](video/README.md)) |
| [`PLAN.md`](PLAN.md) | Research, decisions, verified addresses and milestone log |
| [`THREAT_MODEL.md`](THREAT_MODEL.md) | Assets, actors, what the admin can and cannot do, findings T1 to T15 |
| [`RANDOMNESS.md`](RANDOMNESS.md) | How draws are randomized and who is trusted |
| [`AGENTS.md`](AGENTS.md) | Commands, invariants and a checklist for contributors and AI agents |

## Built with

[Soroban](https://soroban.stellar.org) (`soroban-sdk` 30) · [Blend](https://blend.capital) · [Next.js](https://nextjs.org) 16 · Tailwind 4 · [`@stellar/stellar-sdk`](https://github.com/stellar/js-stellar-sdk) · Varial wallet · [Remotion](https://www.remotion.dev) (the video)

Idea source: the no-loss prize savings pattern of PoolTogether, and hackathon winners such as Lucky Savings (Kaia) and WeLikeSports (Solana). `PLAN.md` has the research.

## License

[MIT](LICENSE) © 2026 Qasim Rokeeb.
